"""HKC shadow collection: authorized public sources, local results only.

Reuses the legacy Playwright discovery + Facebook calendar-export method.
Does not publish, cancel, connect to Neon, or send raw diagnostics.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta
import fcntl
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import sys
import tempfile
import time
from urllib.parse import parse_qs, urljoin, urlsplit
from uuid import uuid4

VERSION = "0.1.0"
LIMIT = 5_000_000
MAX_EXPORTS = 100
KINDS = {"facebook_events", "fb_single_event", "ics"}
FB_HOSTS = {"www.facebook.com", "facebook.com", "m.facebook.com"}
ALERT_CODES = {"auth_required", "access_blocked", "empty_feed", "empty_discovery",
               "unexpected_drop", "export_not_calendar"}
RETRY_CODES = {"network_error", "timeout", "http_429", "http_5xx"}
EVENT_FIELDS = {"UID", "SUMMARY", "DESCRIPTION", "LOCATION", "URL", "DTSTART",
                "DTEND", "DURATION", "RRULE", "RDATE", "EXDATE", "RECURRENCE-ID",
                "DTSTAMP", "CREATED", "LAST-MODIFIED", "SEQUENCE", "STATUS",
                "CLASS", "TRANSP", "CATEGORIES"}
TZ_FIELDS = {"TZID", "LAST-MODIFIED", "DTSTART", "TZOFFSETFROM", "TZOFFSETTO",
             "TZNAME", "RRULE", "RDATE"}


class CollectionError(Exception):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


@dataclass(frozen=True)
class Source:
    key: str
    name: str
    kind: str
    url: str


@dataclass
class Result:
    source: Source
    status: str
    code: str
    records: int = 0
    discovery: int = 0
    exports_ok: int = 0
    exports_failed: int = 0
    exports_skipped: int = 0
    error_counts: dict[str, int] = field(default_factory=dict)
    calendar: bytes | None = None
    duration_seconds: float = 0.0

    def summary(self):
        return {"source_id": self.source.key, "organization": self.source.name,
                "kind": self.source.kind, "status": self.status, "code": self.code,
                "records": self.records, "discovered": self.discovery,
                "exports_ok": self.exports_ok, "exports_failed": self.exports_failed,
                "exports_skipped": self.exports_skipped, "errors": self.error_counts,
                "duration_seconds": round(self.duration_seconds, 2),
                "alert": self.code in ALERT_CODES or self.status == "quarantined"}


def now():
    return datetime.now(timezone.utc)


def url_valid(url, facebook=False):
    try:
        p = urlsplit(url)
        return (p.scheme == "https" and bool(p.hostname) and p.username is None
                and p.password is None and p.port in (None, 443)
                and (not facebook or p.hostname in FB_HOSTS))
    except ValueError:
        return False


def load_sources(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise CollectionError("invalid_config")
    sources = []
    keys = set()
    for org in data:
        if not isinstance(org, dict):
            raise CollectionError("invalid_config")
        name = org.get("name", "")
        if not isinstance(name, str) or not name.strip() or any(ch in name for ch in "\r\n"):
            raise CollectionError("invalid_config")
        entries = org.get("event_sources", [])
        if not isinstance(entries, list):
            raise CollectionError("invalid_config")
        for entry in entries:
            if not isinstance(entry, dict):
                raise CollectionError("invalid_config")
            kind, url = entry.get("type"), entry.get("url")
            if kind not in KINDS or not isinstance(url, str) or not url_valid(url, kind != "ics"):
                raise CollectionError("invalid_config")
            # No URLs or query strings in filenames or logs.
            key = hashlib.sha256(f"{name}\0{kind}\0{url}".encode()).hexdigest()[:20]
            if key in keys:
                raise CollectionError("duplicate_source")
            keys.add(key)
            sources.append(Source(key, name.strip(), kind, url))
    if not sources:
        raise CollectionError("no_sources")
    return sources


def facebook_event_id(url):
    """Accept only actual Facebook event URLs; preserve recurring instance ids."""
    if not url_valid(url, facebook=True):
        return None
    p = urlsplit(url)
    query = parse_qs(p.query)
    m = re.fullmatch(r"/events/(\d+)/?", p.path)
    if m:
        parent = m[1]
        eid = query.get("event_time_id", [parent])[0]
        return (parent, eid) if eid.isdigit() else None
    if p.path.rstrip("/") == "/events/ical/export":
        eid = query.get("eid", [""])[0]
        return (eid, eid) if eid.isdigit() else None
    return None


def discover_ids(hrefs):
    grouped = {}
    for href in hrefs:
        if not isinstance(href, str):
            continue
        safe = facebook_event_id(urljoin("https://www.facebook.com/", href))
        if safe:
            grouped.setdefault(safe[0], set()).add(safe[1])
    result = []
    for parent, ids in sorted(grouped.items()):
        for eid in sorted(ids - {parent} if ids - {parent} else ids):
            result.append(eid)
    # A bounded listing is inherently non-authoritative.
    return list(dict.fromkeys(result))


def line_name(line):
    return re.split(r"[;:]", line, maxsplit=1)[0].upper()


def line_value(line):
    quoted = False
    for i, ch in enumerate(line):
        if ch == '"':
            quoted = not quoted
        elif ch == ":" and not quoted:
            return line[i+1:]
    raise CollectionError("invalid_calendar")


def escape_text(text):
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def escape_cn(text):
    return text.replace("^", "^^").replace('"', "^'").replace("\n", "^n")


def fold(line):
    # RFC 5545 octet-based folding (including UTF-8 boundaries).
    chunks, part, size = [], "", 0
    for char in line:
        n = len(char.encode("utf-8"))
        if size + n > 75:
            chunks.append(part)
            part, size = " ", 1
        part += char
        size += n
    chunks.append(part)
    return "\r\n".join(chunks)


def sanitize_calendar(raw, host, *, require_public=False):
    """Keep validated public event/schedule fields only; discard nested alarms,
    attendees and unrelated calendar metadata. No transformation of date bases.
    Fail closed on malformed/private/ambiguous Facebook exports.
    """
    if len(raw) > LIMIT:
        raise CollectionError("payload_too_large")
    try:
        text = raw.decode("utf-8-sig", errors="strict")
    except UnicodeError:
        raise CollectionError("invalid_calendar") from None
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"\n[ \t]", "", text)
    lines = [line for line in text.split("\n") if line]
    if not lines or lines[0].upper() != "BEGIN:VCALENDAR":
        raise CollectionError("export_not_calendar")
    if lines[-1].upper() != "END:VCALENDAR":
        raise CollectionError("invalid_calendar")
    stack, ev, tz, events, timezones = [], [], [], {}, {}
    for line in lines:
        if any(ord(c) < 32 and c != "\t" for c in line):
            raise CollectionError("invalid_calendar")
        prop = line_name(line)
        value = line_value(line)
        if prop == "BEGIN":
            component = value.upper()
            stack.append(component)
            if stack == ["VCALENDAR", "VEVENT"]:
                ev = []
            if stack == ["VCALENDAR", "VTIMEZONE"]:
                tz = ["BEGIN:VTIMEZONE"]
            elif len(stack) == 3 and stack[1] == "VTIMEZONE" and component in {"STANDARD", "DAYLIGHT"}:
                tz.append("BEGIN:" + component)
        elif prop == "END":
            component = value.upper()
            if not stack or stack[-1] != component:
                raise CollectionError("invalid_calendar")
            if stack == ["VCALENDAR", "VEVENT"]:
                singles = {}
                for field in ("UID", "SUMMARY", "DTSTART", "DTEND", "DURATION",
                              "CLASS", "RECURRENCE-ID", "STATUS", "RRULE"):
                    found = [l for l in ev if line_name(l) == field]
                    if len(found) > 1:
                        raise CollectionError("invalid_calendar")
                    if found:
                        singles[field] = line_value(found[0])
                if not all(singles.get(x, "").strip() for x in ("UID", "SUMMARY", "DTSTART")):
                    raise CollectionError("invalid_calendar")
                # Existing public Facebook ICS exports explicitly use CLASS:PUBLIC.
                cls = singles.get("CLASS", "").upper()
                if cls and cls != "PUBLIC" or require_public and cls != "PUBLIC":
                    raise CollectionError("non_public_event")
                if "DTEND" in singles and "DURATION" in singles:
                    raise CollectionError("invalid_calendar")
                for field in ("DTSTART", "DTEND", "RECURRENCE-ID"):
                    if field not in singles:
                        continue
                    value = singles[field]
                    if not re.fullmatch(r"\d{8}(?:T\d{6}Z?)?", value):
                        raise CollectionError("invalid_calendar")
                    try:
                        datetime.strptime(value.removesuffix("Z"), "%Y%m%dT%H%M%S" if "T" in value else "%Y%m%d")
                    except ValueError:
                        raise CollectionError("invalid_calendar") from None
                rid = next((l for l in ev if line_name(l) == "RECURRENCE-ID"), "")
                key = (singles["UID"], rid)
                block = ["BEGIN:VEVENT", f'ORGANIZER;CN="{escape_cn(host)}":mailto:noreply@houstonkinkcal.local',
                         "X-HKC-HOST:" + escape_text(host), *ev, "END:VEVENT"]
                if key in events and events[key] != block:
                    raise CollectionError("conflicting_event")
                events[key] = block
            elif stack == ["VCALENDAR", "VTIMEZONE"]:
                tz.append("END:VTIMEZONE")
                ids = [line_value(l) for l in tz if line_name(l) == "TZID"]
                if len(ids) != 1 or ids[0] in timezones and timezones[ids[0]] != tz:
                    raise CollectionError("invalid_timezone")
                timezones[ids[0]] = tz
            elif len(stack) == 3 and stack[1] == "VTIMEZONE" and component in {"STANDARD", "DAYLIGHT"}:
                tz.append("END:" + component)
            stack.pop()
        elif stack == ["VCALENDAR", "VEVENT"] and prop in EVENT_FIELDS:
            if prop == "URL":
                if not url_valid(value):
                    continue
                # Preserve source event URL but not credentials or tracking query.
                u = urlsplit(value)
                if u.hostname in FB_HOSTS:
                    ids = facebook_event_id(value)
                    if not ids:
                        continue
                    parent, eid = ids
                    value = f"https://www.facebook.com/events/{parent}/" + (f"?event_time_id={eid}" if eid != parent else "")
                else:
                    value = f"https://{u.hostname}{u.path}"
                line = "URL:" + value
            ev.append(line)
        elif (stack == ["VCALENDAR", "VTIMEZONE"] or
              len(stack) == 3 and stack[1] == "VTIMEZONE" and stack[2] in {"STANDARD", "DAYLIGHT"}) and prop in TZ_FIELDS:
            tz.append(line)
    if stack:
        raise CollectionError("invalid_calendar")
    if not events:
        raise CollectionError("empty_feed")
    return events, timezones


def merge_blocks(parts):
    events, zones = {}, {}
    for evs, tzs in parts:
        for key, block in evs.items():
            if key in events and events[key] != block:
                raise CollectionError("conflicting_event")
            events[key] = block
        for key, block in tzs.items():
            if key in zones and zones[key] != block:
                raise CollectionError("invalid_timezone")
            zones[key] = block
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HKC//Shadow collection//EN", "CALSCALE:GREGORIAN"]
    for b in [*zones.values(), *events.values()]:
        lines.extend(b)
    lines.append("END:VCALENDAR")
    return ("\r\n".join(fold(l) for l in lines) + "\r\n").encode(), len(events)


def public_host(url):
    """Operator-approved HTTPS sources only, prohibit private/local addresses."""
    try:
        hostname = urlsplit(url).hostname
        addresses = socket.getaddrinfo(hostname, 443, type=socket.SOCK_STREAM)
        if not addresses or not all(ipaddress.ip_address(a[4][0]).is_global for a in addresses):
            raise CollectionError("unsafe_destination")
    except (OSError, ValueError):
        raise CollectionError("network_error") from None


def response_code(status, url, sample, facebook):
    if facebook:
        location = urlsplit(url)
        path = location.path.lower()
        # Treat visible auth/challenge redirects or form markers as a stop.
        low = sample[:65536].lower()
        is_calendar = sample.lstrip(b"\xef\xbb\xbf \t\r\n").startswith(b"BEGIN:VCALENDAR")
        if ("/checkpoint" in path or "/login" in path or
            not is_calendar and (b'name="pass"' in low or b'name="email"' in low)):
            return "auth_required"
        if not is_calendar and (b"captcha" in low and b"<html" in low or b"automated traffic" in low):
            return "access_blocked"
    if status == 429:
        return "http_429"
    if 500 <= status < 600:
        return "http_5xx"
    if status in (401, 403):
        return "auth_required" if facebook and status == 401 else "access_blocked"
    if status != 200:
        return "http_error"
    # Login/ordinary HTML 200 is NOT a success; do not blindly retry.
    if not sample.lstrip(b"\xef\xbb\xbf \t\r\n").startswith(b"BEGIN:VCALENDAR"):
        return "export_not_calendar"
    return None


def request_bytes(url, *, facebook=False, cookies=(), deadline=None):
    import requests  # existing Mac venv; lazy import for offline tests
    origin = urlsplit(url).hostname
    with requests.Session() as session:
        session.trust_env = False
        if facebook:
            for c in cookies:
                domain = c.get("domain", "").lstrip(".")
                if domain == "facebook.com" or domain.endswith(".facebook.com"):
                    session.cookies.set(c["name"], c["value"], domain=c["domain"],
                                        path=c.get("path", "/"), secure=True)
        for _ in range(4):
            if deadline and time.monotonic() >= deadline:
                raise CollectionError("timeout")
            if not url_valid(url, facebook) or (not facebook and urlsplit(url).hostname != origin):
                raise CollectionError("unsafe_redirect")
            if not facebook:
                public_host(url)
            try:
                with session.get(url, headers={"Accept": "text/calendar,*/*",
                                                "User-Agent": "Mozilla/5.0"},
                                 timeout=(8, 15), allow_redirects=False, stream=True) as r:
                    if r.is_redirect:
                        target = urljoin(url, r.headers.get("Location", ""))
                        if facebook and ("/login" in urlsplit(target).path or "/checkpoint" in urlsplit(target).path):
                            raise CollectionError("auth_required")
                        url = target
                        continue
                    # Read bounded bytes with a total deadline as well as socket timeout.
                    chunks, size = [], 0
                    for chunk in r.iter_content(chunk_size=65536):
                        if deadline and time.monotonic() >= deadline:
                            raise CollectionError("timeout")
                        size += len(chunk)
                        if size > LIMIT:
                            raise CollectionError("payload_too_large")
                        chunks.append(chunk)
                    data = b"".join(chunks)
                    error = response_code(r.status_code, url, data, facebook)
                    if error:
                        raise CollectionError(error)
                    return data
            except requests.exceptions.Timeout:
                raise CollectionError("timeout") from None
            except requests.exceptions.RequestException:
                raise CollectionError("network_error") from None
    raise CollectionError("too_many_redirects")


def retry_call(fn, *, deadline, pause=time.sleep):
    for attempt in range(3):
        if time.monotonic() >= deadline:
            raise CollectionError("timeout")
        try:
            return fn()
        except CollectionError as e:
            if e.code not in RETRY_CODES or attempt == 2:
                raise
            delay = 2 ** attempt
            if time.monotonic() + delay >= deadline:
                raise CollectionError("timeout") from None
            pause(delay)


def require_page_session(page):
    url = page.url or ""
    if not url_valid(url, True):
        raise CollectionError("unexpected_page")
    path = urlsplit(url).path.lower()
    if "/login" in path or "/checkpoint" in path or page.locator('input[name="email"],input[name="pass"]').count():
        raise CollectionError("auth_required")
    if page.locator('iframe[src*="captcha"],input[name*="captcha"]').count():
        raise CollectionError("access_blocked")


class Facebook:
    """One sequential context. Sessions remain in local storage-state file."""
    def __init__(self, state, headed=False):
        self.state, self.headed = Path(state), headed

    @contextmanager
    def open(self):
        if not self.state.is_file():
            raise CollectionError("auth_required")
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=not self.headed, timeout=30_000)
            try:
                ctx = browser.new_context(storage_state=str(self.state))
                try:
                    page = ctx.new_page()
                    page.set_default_timeout(15_000)
                    page.goto("https://www.facebook.com/me", wait_until="domcontentloaded", timeout=30_000)
                    require_page_session(page)
                    # An authenticated page is necessary, not evidence the
                    # calendar export endpoint is returning valid calendar data.
                    cookies = ctx.cookies(["https://www.facebook.com/"])
                    if not {"c_user", "xs"}.issubset({c["name"] for c in cookies}):
                        raise CollectionError("auth_required")
                    yield page, ctx
                finally:
                    ctx.close()
            finally:
                browser.close()

    def links(self, page, source, deadline):
        if source.kind == "fb_single_event":
            ids = facebook_event_id(source.url)
            if not ids:
                raise CollectionError("invalid_event_url")
            return [ids[1]]
        page.goto(source.url, wait_until="domcontentloaded", timeout=30_000)
        require_page_session(page)
        page.wait_for_timeout(2000)
        for _ in range(8):
            if time.monotonic() >= deadline:
                raise CollectionError("timeout")
            page.mouse.wheel(0, 4000)
            page.wait_for_timeout(1200)
            require_page_session(page)
        hrefs = page.eval_on_selector_all('a[href*="/events/"]', "els => els.map(e => e.getAttribute('href'))")
        return discover_ids(hrefs)

    def export(self, ctx, eid, deadline):
        if not eid.isdigit():
            raise CollectionError("invalid_event_url")
        return request_bytes(f"https://www.facebook.com/events/ical/export/?eid={eid}",
                             facebook=True, cookies=ctx.cookies(["https://www.facebook.com/"]),
                             deadline=deadline)


def public_source(source, *, fetch=request_bytes, seconds=120):
    started = time.monotonic()
    try:
        deadline = started + seconds
        raw = retry_call(lambda: fetch(source.url, deadline=deadline), deadline=deadline)
        payload, count = merge_blocks([sanitize_calendar(raw, source.name)])
        result = Result(source, "observed", "ok", records=count, exports_ok=1, calendar=payload)
    except CollectionError as e:
        result = Result(source, "quarantined" if e.code in {"empty_feed", "export_not_calendar", "non_public_event", "invalid_calendar"} else "failed", e.code)
    except Exception:
        result = Result(source, "failed", "adapter_error")
    result.duration_seconds = time.monotonic() - started
    return result


def facebook_source(source, adapter, page, ctx, seconds=180):
    started = time.monotonic()
    deadline = started + seconds
    parts, failed, codes = [], 0, []
    ids = []
    try:
        ids = adapter.links(page, source, deadline)
        if not ids:
            return Result(source, "quarantined", "empty_discovery", duration_seconds=time.monotonic()-started)
        capped = len(ids) > MAX_EXPORTS
        for eid in ids[:MAX_EXPORTS]:
            try:
                if time.monotonic() >= deadline:
                    raise CollectionError("timeout")
                raw = retry_call(lambda: adapter.export(ctx, eid, deadline), deadline=deadline)
                parts.append(sanitize_calendar(raw, source.name, require_public=True))
            except CollectionError as e:
                failed += 1
                codes.append(e.code)
                if e.code in {"auth_required", "access_blocked", "timeout"}:
                    break
            except Exception:
                failed += 1
                codes.append("adapter_error")
        payload, count = merge_blocks(parts) if parts else (None, 0)
        skipped = len(ids) - len(parts) - failed
        if not parts:
            result = Result(source, "quarantined" if codes and codes[0] in {"export_not_calendar", "non_public_event", "empty_feed", "invalid_calendar"} else "failed",
                            codes[0] if codes else "no_valid_exports")
        else:
            result = Result(source, "partial" if failed or skipped or capped else "observed", codes[0] if codes else "export_limit" if capped else "ok",
                            records=count, calendar=payload)
        # Auth/block must be surfaced even if an earlier export had another error.
        if "auth_required" in codes:
            result.code = "auth_required"
        elif "access_blocked" in codes:
            result.code = "access_blocked"
        result.discovery, result.exports_ok, result.exports_failed = len(ids), len(parts), failed
        result.exports_skipped = skipped
        result.error_counts = dict(Counter(codes))
    except CollectionError as e:
        result = Result(source, "failed", e.code, discovery=len(ids), exports_skipped=len(ids))
    except Exception as e:
        result = Result(source, "failed", "timeout" if type(e).__name__ == "TimeoutError" else "adapter_error")
    result.duration_seconds = time.monotonic() - started
    return result


def atomic_file(path, content):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-")
    try:
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, "wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def json_bytes(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False) + "\n").encode()


@contextmanager
def run_lock(directory):
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    if directory.is_symlink() or directory.stat().st_mode & 0o077:
        raise CollectionError("unsafe_runtime_directory")
    with (directory / "run.lock").open("a", encoding="utf-8") as lock:
        os.chmod(lock.name, 0o600)
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise CollectionError("already_running") from None
        yield


def store_result(root, run_id, result):
    """Snapshots are independent; retain previous good observation on any
    incomplete/empty/auth-failed outcome or unexpectedly large count drop.
    Shadow storage is not an authoritative source snapshot or publication.
    """
    source_dir = root / "sources" / result.source.key
    if source_dir.is_symlink():
        raise CollectionError("unsafe_runtime_directory")
    latest = source_dir / "last_good.json"
    previous = json.loads(latest.read_text()) if latest.exists() else None
    if result.calendar is not None:
        payload_file = root / "runs" / run_id / (result.source.key + ".ics")
        atomic_file(payload_file, result.calendar)
    if result.status == "observed" and previous and result.records * 2 < previous["records"]:
        result.status, result.code = "quarantined", "unexpected_drop"
    if result.status == "observed" and result.calendar is not None:
        # Pointer updated only after the validated immutable payload is durable.
        # Never remove prior observations or use absence to cancel.
        atomic_file(latest, json_bytes({"run_id": run_id, "records": result.records,
                                       "sha256": hashlib.sha256(result.calendar).hexdigest()}))
    atomic_file(root / "runs" / run_id / (result.source.key + ".json"), json_bytes(result.summary()))
    return result


def collect(sources, root, state, *, headed=False, ics_workers=2, resume_facebook=False, fb_factory=Facebook, ics_adapter=public_source):
    started = now()
    run_id = started.strftime("%Y%m%dT%H%M%SZ") + "-" + uuid4().hex[:8]
    outcomes = []
    with run_lock(root):
        # ICS always runs independently, even if Facebook is not available.
        public = [s for s in sources if s.kind == "ics"]
        facebook = [s for s in sources if s.kind != "ics"]
        with ThreadPoolExecutor(max_workers=ics_workers) as pool:
            for result in pool.map(ics_adapter, public):
                outcomes.append(store_result(root, run_id, result))
        if facebook:
            pause_file = root / "facebook-pause.json"
            if pause_file.exists() and not resume_facebook:
                reason = json.loads(pause_file.read_text()).get("reason", "auth_required")
                for source in facebook:
                    outcomes.append(store_result(root, run_id, Result(source, "skipped", reason)))
                facebook = []
        if facebook:
            pause = None
            adapter = fb_factory(state, headed)
            handled = set()
            try:
                with adapter.open() as (page, ctx):
                    for source in facebook:
                        if pause:
                            result = Result(source, "skipped", pause)
                        else:
                            result = facebook_source(source, adapter, page, ctx)
                            if result.code in {"auth_required", "access_blocked"}:
                                pause = result.code
                                atomic_file(pause_file, json_bytes({"reason":pause,"at":now().isoformat()}))
                        outcomes.append(store_result(root, run_id, result))
                        handled.add(source.key)
            except CollectionError as e:
                pause = e.code
            except Exception as e:
                pause = "timeout" if type(e).__name__ == "TimeoutError" else "browser_error"
            if pause in {"auth_required", "access_blocked"}:
                atomic_file(pause_file, json_bytes({"reason":pause,"at":now().isoformat()}))
            elif resume_facebook and pause_file.exists() and any(
                    r.source.kind != "ics" and r.status == "observed" for r in outcomes):
                pause_file.unlink()
            for source in facebook:
                if source.key not in handled:
                    outcomes.append(store_result(root, run_id, Result(source, "skipped", pause or "browser_error")))
        summary = {"version": VERSION, "run_id": run_id, "started_at": started.isoformat(),
                   "finished_at": now().isoformat(), "mode": "shadow-no-publication",
                   "sources": [r.summary() for r in outcomes],
                   "status": "ok" if all(r.status == "observed" for r in outcomes) else "review_required",
                   "alerts": sorted({r.code for r in outcomes if r.code in ALERT_CODES or r.status == "quarantined"})}
        atomic_file(root / "runs" / run_id / "summary.json", json_bytes(summary))
        atomic_file(root / "latest-summary.json", json_bytes(summary))
        return summary


def reauthenticate(state):
    from playwright.sync_api import sync_playwright
    state = Path(state)
    state.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if state.parent.is_symlink() or state.parent.stat().st_mode & 0o077:
        raise CollectionError("unsafe_runtime_directory")
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False, timeout=30_000)
        try:
            ctx = browser.new_context()
            try:
                page = ctx.new_page()
                page.goto("https://www.facebook.com/login", wait_until="domcontentloaded", timeout=30_000)
                input("Log in normally, complete any required verification yourself, then press Enter here: ")
                page.goto("https://www.facebook.com/me", wait_until="domcontentloaded", timeout=30_000)
                require_page_session(page)
                cookies = ctx.cookies(["https://www.facebook.com/"])
                if not {"c_user", "xs"}.issubset({c["name"] for c in cookies}):
                    raise CollectionError("auth_required")
                atomic_file(state, json_bytes(ctx.storage_state()))
            finally:
                ctx.close()
        finally:
            browser.close()
    print("Session saved locally. Run the shadow collector to validate actual export responses.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", action="version", version=VERSION)
    sub = parser.add_subparsers(dest="command", required=True)
    run = sub.add_parser("run")
    run.add_argument("--sources", required=True, type=Path)
    run.add_argument("--state", required=True, type=Path)
    run.add_argument("--data-dir", required=True, type=Path)
    run.add_argument("--source-id")
    run.add_argument("--kind", choices=sorted(KINDS))
    run.add_argument("--headed", action="store_true")
    run.add_argument("--resume-facebook", action="store_true", help="Retest once after manually resolving an auth/access issue")
    run.add_argument("--ics-workers", type=int, choices=range(1, 4), default=2)
    lst = sub.add_parser("list-sources")
    lst.add_argument("--sources", required=True, type=Path)
    auth = sub.add_parser("reauth")
    auth.add_argument("--state", required=True, type=Path)
    args = parser.parse_args(argv)
    try:
        if args.command == "reauth":
            reauthenticate(args.state)
            return 0
        sources = load_sources(args.sources)
        if args.command == "list-sources":
            print(json_bytes([{"source_id": s.key, "organization": s.name, "kind": s.kind} for s in sources]).decode(), end="")
            return 0
        sources = [s for s in sources if (not args.source_id or s.key == args.source_id) and (not args.kind or s.kind == args.kind)]
        if not sources:
            raise CollectionError("no_matching_sources")
        summary = collect(sources, args.data_dir, args.state, headed=args.headed, ics_workers=args.ics_workers, resume_facebook=args.resume_facebook)
        print(json_bytes(summary).decode(), end="")
        return 0 if summary["status"] == "ok" else 2
    except CollectionError as e:
        print(json.dumps({"error": e.code}), file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print('{"error":"interrupted"}', file=sys.stderr)
        return 130
    except Exception:
        # Do not leak request URLs, storage-state paths, stack contents or tokens.
        print('{"error":"runtime_or_config_error"}', file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
