# TrustCloud operational checks

Run only on an isolated development machine with Node 24, Python Playwright, Chromium and ffmpeg. Build trustcloud-development first. The local account harness requires a disposable PostgreSQL cluster on 127.0.0.1 port 55437 with a local qa role able to create databases. Never use a shared or production instance. Each run creates a fresh randomly named database. Dispose of the fixture cluster when finished. Run one browser job at a time on port 3456.

```sh
npm run build
export TRUSTCLOUD_DISPOSABLE_POSTGRES=yes
BILLING_ONLY=yes python -B tests/local-auth.py
CAMERA_ONLY=yes python -B tests/local-auth.py
QUEUE_ONLY=yes python -B tests/local-auth.py
FRIENDS_ONLY=yes python -B tests/local-auth.py
CALLS_ONLY=yes python -B tests/local-auth.py
PLANS_ONLY=yes python -B tests/local-auth.py
python -B tests/local-auth.py
python -B tests/recognition-browser.py
QA_PG_BIN=/path/to/postgresql/bin python -B tests/local-restore.py
```

- Billing signs fixture requests and loads the application handler with PostgreSQL transactions and local subscription responses. Check price and period separately against the Stripe sandbox. The harness does not collect payments or deliver real provider events.
- Camera mode selects a browser-generated input. Compare all recorded segment hashes with authenticated downloads through two offline windows and an ended track. A hash comparison cannot detect frames the recorder never produced. Physical tests need an independent timestamped test chart.
- Calls use fake devices. Without a local media route the expected user-facing warning is insufficient for a passing broadcast. Relay mode requires a dedicated local test TURN instance configured for localhost only on port 34871, a temporary fixture user and the matching LOCAL_RTC_TEST_PASSWORD supplied privately. Never supply a service credential. Do not expose a loopback test relay publicly.
- The full run replaces provider transport with synthetic fixtures. A passing run neither spends nor validates a paid API key.
- Restore creates an independent temporary socket-only PostgreSQL cluster, performs a clean shutdown, copies it to a new directory and checks exact bytes after restart. Run as an unprivileged user with a trusted PostgreSQL toolchain. This verifies recovery of the test fixture only.

## Beta 37 queue and private backup coverage

Run `python -B tests/queue_tabs.py` at the repository root with dependencies installed. The test transpiles the actual spool implementation and runs two tabs on a local intercepted origin. Check conflicting timestamps, a stale completion after replacement, isolation and repeated removal. Then on a disposable cluster only, run `TEST_CLIPS=yes python -B tests/recognition-browser.py`. This includes the pre-ID format, wrong receipt, interrupted acknowledgement and a forced IndexedDB failure using a test pattern. The emergency copy is in memory only. Confirm its downloaded ZIP has matching bytes and the account has no extra cloud entry. Run `python -B tests/founder-browser.py` to check the separate synthetic namespace.

For the independent R2 prototype see [private staging setup](MEDIA-PILOT.md). Its local tests are separate from the main application suite. No bucket is required for offline regression tests.
