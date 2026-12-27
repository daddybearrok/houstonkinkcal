import json
import tempfile
import time
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

from hkc_collect import (CollectionError, Result, Source, collect, discover_ids,
                         facebook_source, load_sources, merge_blocks, public_source,
                         response_code, retry_call, sanitize_calendar, store_result, run_lock)

ICS_SOURCE = Source("ics-source", "Example ICS", "ics", "https://example.org/public.ics")
FB_SOURCE = Source("fb-source", "Example FB", "facebook_events", "https://www.facebook.com/example/events")
FB_SECOND = Source("fb-second", "Second FB", "fb_single_event", "https://www.facebook.com/events/123456/")


def ics(*uids, public=True):
    events = []
    for uid in uids:
        events.append(f"""BEGIN:VEVENT
UID:{uid}
DTSTART;TZID=America/Chicago:20261104T190000
DTEND;TZID=America/Chicago:20261104T210000
RRULE:FREQ=WEEKLY;COUNT=3
EXDATE;TZID=America/Chicago:20261111T190000
SUMMARY:Example event
DESCRIPTION:Public announcement
ATTENDEE;CN=Test attendee:mailto:private@example.org
ORGANIZER:mailto:someone@example.org
CLASS:{'PUBLIC' if public else 'PRIVATE'}
BEGIN:VALARM
ACTION:EMAIL
ATTENDEE:mailto:other-private@example.org
TRIGGER:-PT10M
END:VALARM
END:VEVENT
""")
    return ("BEGIN:VCALENDAR\nVERSION:2.0\n" + "".join(events) + "END:VCALENDAR\n").encode()


class FakeFacebook:
    def __init__(self, state=None, headed=False, codes=None):
        self.codes = list(codes or [])
        self.open_calls = 0
        self.links_calls = []
        self.exports = []
        self.closed = False

    @contextmanager
    def open(self):
        self.open_calls += 1
        try:
            yield object(), object()
        finally:
            self.closed = True

    def links(self, page, source, deadline):
        self.links_calls.append(source.key)
        return ["1", "2"]

    def export(self, ctx, eid, deadline):
        self.exports.append(eid)
        code = self.codes.pop(0) if self.codes else None
        if code:
            raise CollectionError(code)
        return ics(eid)


class CollectorTests(unittest.TestCase):
    def test_200_html_is_not_calendar_and_login_detected(self):
        self.assertEqual(response_code(200, "https://www.facebook.com/events/ical/export/", b"<html>Something changed</html>", True), "export_not_calendar")
        self.assertEqual(response_code(200, "https://www.facebook.com/events/ical/export/", b'<html><input name="pass"></html>', True), "auth_required")
        self.assertEqual(response_code(200, "https://www.facebook.com/checkpoint/", b"<html>verify</html>", True), "auth_required")
        self.assertEqual(response_code(200, "https://www.facebook.com/events/ical/export/", b"<html>captcha</html>", True), "access_blocked")
        self.assertIsNone(response_code(200, "https://www.facebook.com/events/ical/export/", ics("1"), True))

    def test_valid_sanitized_ics_keeps_schedule_and_removes_attendees(self):
        payload, n = merge_blocks([sanitize_calendar(ics("1"), "Example FB", require_public=True)])
        self.assertEqual(n, 1)
        for value in (b"UID:1", b"TZID=America/Chicago:20261104T190000", b"RRULE:", b"EXDATE;TZID=America/Chicago:", b"X-HKC-HOST:Example FB"):
            self.assertIn(value, payload)
        for value in (b"ATTENDEE", b"VALARM", b"private@example", b"someone@example"):
            self.assertNotIn(value, payload)
        self.assertIn(b"\r\n", payload)

    def test_empty_invalid_nonpublic_and_bad_dates_rejected(self):
        for raw, code in [(b"BEGIN:VCALENDAR\nEND:VCALENDAR\n", "empty_feed"),
                          (b"<html>hello</html>", "export_not_calendar"),
                          (ics("1", public=False), "non_public_event"),
                          (ics("1").replace(b"20261104", b"20261304"), "invalid_calendar"),
                          (ics("1").replace(b"CLASS:PUBLIC\n", b""), "non_public_event")]:
            with self.subTest(code=code), self.assertRaisesRegex(CollectionError, code):
                sanitize_calendar(raw, "Example FB", require_public=True)

    def test_instance_de_duplication_and_host_allowlist(self):
        self.assertEqual(discover_ids(["/events/123/", "/events/123/?event_time_id=456",
                                      "https://www.facebook.com/events/123/?event_time_id=456",
                                      "https://attacker.example/events/999/", "/events/789/"]), ["456", "789"])

    def test_transient_retry_limit_and_no_retry_on_html_or_auth(self):
        for code, count in [("http_5xx", 3), ("auth_required", 1), ("export_not_calendar", 1)]:
            attempts = []
            def fail():
                attempts.append(1)
                raise CollectionError(code)
            with self.assertRaisesRegex(CollectionError, code):
                retry_call(fail, deadline=time.monotonic()+10, pause=lambda _: None)
            self.assertEqual(len(attempts), count)

    def test_partial_export_has_valid_observations_but_no_complete_claim(self):
        fake = FakeFacebook(codes=[None, "export_not_calendar"])
        r = facebook_source(FB_SOURCE, fake, None, None)
        self.assertEqual((r.status, r.code, r.records, r.exports_failed),
                         ("partial", "export_not_calendar", 1, 1))

    def test_quarantine_keeps_previous_source_pointer(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            store_result(root, "one", Result(ICS_SOURCE, "observed", "ok", records=10, calendar=ics("1")))
            pointer = root/"sources"/ICS_SOURCE.key/"last_good.json"
            old = pointer.read_bytes()
            store_result(root, "two", Result(ICS_SOURCE, "quarantined", "empty_feed"))
            self.assertEqual(pointer.read_bytes(), old)
            r = store_result(root, "three", Result(ICS_SOURCE, "observed", "ok", records=3, calendar=ics("2")))
            self.assertEqual((r.status, r.code), ("quarantined", "unexpected_drop"))
            self.assertEqual(pointer.read_bytes(), old)
            self.assertTrue((root/"runs"/"three"/(ICS_SOURCE.key+".ics")).exists())

    def test_facebook_auth_pause_and_ics_continues_even_next_run(self):
        def public(s):
            return public_source(s, fetch=lambda *a, **kw: ics("public", "public2"))
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            fake = FakeFacebook(codes=["auth_required"])
            first = collect([ICS_SOURCE, FB_SOURCE, FB_SECOND], root, root/"local-state.json",
                            fb_factory=lambda *a: fake, ics_adapter=public)
            self.assertEqual([s["status"] for s in first["sources"]], ["observed", "failed", "skipped"])
            self.assertEqual(first["alerts"], ["auth_required"])
            self.assertTrue(fake.closed)
            self.assertEqual(fake.links_calls, [FB_SOURCE.key])
            self.assertNotIn("https://", (root/"latest-summary.json").read_text())
            never = FakeFacebook()
            second = collect([ICS_SOURCE, FB_SOURCE, FB_SECOND], root, root/"local-state.json",
                             fb_factory=lambda *a: never, ics_adapter=public)
            self.assertEqual(never.open_calls, 0)
            self.assertEqual([s["status"] for s in second["sources"]], ["observed", "skipped", "skipped"])
            fixed = FakeFacebook()
            third = collect([ICS_SOURCE, FB_SOURCE], root, root/"local-state.json",
                            fb_factory=lambda *a: fixed, ics_adapter=public, resume_facebook=True)
            self.assertEqual(third["status"], "ok")
            self.assertFalse((root/"facebook-pause.json").exists())

    def test_single_source_and_bad_config(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/"sources.json"
            p.write_text(json.dumps([{"name": "Synthetic", "event_sources": [{"type": "ics", "url": "https://example.org/feed"}]}]))
            sources = load_sources(p)
            self.assertEqual(len(sources), 1)
            p.write_text(json.dumps([{"name": "Synthetic", "event_sources": [{"type": "ics", "url": "http://example.org/feed"}]}]))
            with self.assertRaisesRegex(CollectionError, "invalid_config"):
                load_sources(p)

    def test_run_lock_refuses_overlap(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            with run_lock(root), self.assertRaisesRegex(CollectionError, "already_running"):
                with run_lock(root):
                    pass


if __name__ == "__main__":
    unittest.main()
