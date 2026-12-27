# HKC collector — shadow collection (v0.1.0)

This is an isolated first operational step. It uses the existing authorized
`sources.json` and the existing Playwright discovery/calendar-export method.
It writes only to a new local data directory; **it cannot publish to GitHub,
write to Neon, cancel events, or send emails**. It does not change the existing
launchd job, session state, calendar feed, or website.

## Why this exists

The supplied Dec 24–26, 2026 collector logs report successful Facebook page
authentication and HTTP 200 responses which do not contain VCALENDAR. Beginning
with the Dec 24 09:01 run, the exported combined feed dropped from 44 to 38
VEVENTs, all from the public Houston Gaymers ICS source. Subsequent runs
reported missing calendar responses, zero discovered links, and some page
errors. This demonstrates the failure mode, not its root cause: login/session
expiry, export endpoint behavior, permissions, or discovery changes still need
a live Mac Mini test. Never treat an HTTP 200 as calendar success.

The new command:
- Uses a sequential Facebook browser session and at most two public ICS
  downloads in parallel by default (configurable one to three).
- Checks login/challenge indicators on page and export; does not retry auth,
  access blocks or non-calendar responses. A confirmed auth/access failure
  persists a pause until an operator resolves the issue and explicitly retests.
  Public ICS collection still runs during the pause.
- Retries transient network/timeout/429/5xx failures up to three attempts
  with exponential backoff. A source timeout, export count cap and run lock
  protect the host. The browser/context are closed in finally blocks.
- Validates and retains public UID, RECURRENCE-ID, timezone/published
  DTSTART and DTEND, RRULE/RDATE/EXDATE, sequence, status and public event
  metadata. It accepts public CLASS events from Facebook; absent CLASS for
  Facebook is held for review. It strips attendee fields, alarms, original
  organizer contact and unrelated calendar data; URLs exclude credentials
  and non-Facebook query strings. No raw HTML, cookies or tokens are logged.
- Keeps separate timestamped sanitized observations and per-source JSON results.
  Never replaces the previous good source pointer on failed, partial, empty,
  or unexpectedly reduced results. A greater-than-50% record drop triggers
  quarantine pending review. `observed` does not mean authoritative coverage:
  bounded Facebook scrolling cannot prove that all events have been discovered.
- Provides an operator-readable run summary, including source ID, status,
  discovery count, successful/failed exports, record count, duration and
  sanitized error/alert codes. It intentionally has no cancellation logic.

## Run on the Mac Mini

Use the same user that runs the old HKC LaunchAgent, at a time when the existing
collector is not running. The old schedule in the supplied plist is 03:00,
09:00, 15:00, 21:00 Houston time. Do not run both Facebook collectors concurrently.
Do not change launchd until the shadow run and source coverage are verified.

Install code in a separate directory from the existing project. The new tool
uses Python 3.10+ and the same existing virtual environment (requests and
Playwright Chromium). No new dependency is required if the old venv works.
If it doesn't, create a separate venv and install from collector/requirements.txt;
do not update the running legacy environment as a side effect.

From the Mac Mini terminal:

```bash
LEGACY="$HOME/Projects/houston-kink-cal"
SHADOW="$HOME/Projects/hkc-collector-shadow"
DATA="$HOME/Library/Application Support/HKC-collector"
mkdir -m 700 -p "$DATA"

# Clone the dedicated collector feature branch to a NEW directory.
git clone --depth 1 --branch feature/collector-shadow \
  https://github.com/daddybearrok/houstonkinkcal.git "$SHADOW"

# Verify the code version and list the six configured sources without URLs.
"$LEGACY/.venv/bin/python3" "$SHADOW/collector/hkc_collect.py" --version
"$LEGACY/.venv/bin/python3" "$SHADOW/collector/hkc_collect.py" list-sources \
  --sources "$LEGACY/sources.json"

# First diagnostic run: existing state is READ ONLY, and no publication occurs.
"$LEGACY/.venv/bin/python3" "$SHADOW/collector/hkc_collect.py" run \
  --sources "$LEGACY/sources.json" \
  --state "$LEGACY/fb_state.json" \
  --data-dir "$DATA"

# Share ONLY this sanitized summary with the project operator.
cat "$DATA/latest-summary.json"
```

If the folder already exists, do not delete or overwrite it; review its
checkout and use a fresh directory if needed. If the runtime directory already
exists with broad permissions, choose a new private directory. Do not use
`sudo`. Never share the state file, logs containing raw browser pages, or
generated ICS payloads. The summary contains public organization names and no
source URLs or event descriptions. Exit 0 = all selected sources observed;
2 = one or more sources need review; 1 = runtime/configuration failure;
130 = interrupted.

### Diagnose and reauthenticate

`export_not_calendar` means a response was not valid ICS; it is not necessarily
an expired login. Inspect Facebook normally on the Mac Mini first. Do not
attempt to circumvent a login, CAPTCHA, checkpoint, permission or traffic block.
If a fresh session is appropriate, capture it into the shadow directory only:

```bash
"$LEGACY/.venv/bin/python3" "$SHADOW/collector/hkc_collect.py" reauth \
  --state "$DATA/fb_state.json"

"$LEGACY/.venv/bin/python3" "$SHADOW/collector/hkc_collect.py" run \
  --sources "$LEGACY/sources.json" \
  --state "$DATA/fb_state.json" \
  --data-dir "$DATA" --resume-facebook
```

The headed browser is user-attended. Log in and complete required verification
yourself, then press Enter in the terminal. It validates the session page and
required session cookie names before atomically writing a private file, never
saving an obviously logged-out state. The collection test is still required:
successful login does not prove Facebook export works. Resolve explicit access
blocks before requesting a retest; never bypass them.

Use `--source-id ID` from list-sources to probe only one source, or `--kind ics`
to test just public ICS independently. The new session file remains local,
and the legacy state is unchanged until a separate reviewed migration.

## What remains

This is not the full worker implementation. The shadow run has no database
write access, server-level schedule, source authority claims, automatic
retention/pruning, remote job processing, email, dashboard, absence
reconciliation, or public feed publishing. Hold any unverified source payload;
do not consume it as authoritative. Next: verify the actual Mac Mini results,
then connect scoped source config and a durable synchronization/outbox to Neon,
add scheduled four-hour/per-source due times, 90-day sanitized payload retention,
alerts and the seven-day reconciliation. Keep the legacy feed working until
a separate cutover approval.

Offline tests: `python3 -m unittest discover -s collector -v`.
