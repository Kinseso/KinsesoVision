# TrustCloud operational checks

Run only on an isolated development machine with Node 24, Python Playwright, Chromium and ffmpeg. Build trustcloud-development first. The local account harness requires a disposable PostgreSQL cluster on 127.0.0.1 port 55437 with a local qa role able to create databases. Never use a shared or production instance. Each run creates a fresh randomly named database. Dispose of the fixture cluster when finished. Run one browser job at a time on port 3456.

```sh
npm run build
export TRUSTCLOUD_DISPOSABLE_POSTGRES=yes
BILLING_ONLY=yes python -B tests/local-auth.py
SUBSCRIPTION_ONLY=yes python -B tests/local-auth.py
CAMERA_ONLY=yes python -B tests/local-auth.py
RETENTION_ONLY=yes python -B tests/local-auth.py
ALERTS_ONLY=yes python -B tests/local-auth.py
RECOVERY_ONLY=yes python -B tests/local-auth.py
QUEUE_ONLY=yes python -B tests/local-auth.py
FRIENDS_ONLY=yes python -B tests/local-auth.py
CALLS_ONLY=yes python -B tests/local-auth.py
PLANS_ONLY=yes python -B tests/local-auth.py
python -B tests/local-auth.py
python -B tests/recognition-browser.py
QA_PG_BIN=/path/to/postgresql/bin python -B tests/local-restore.py
```

- Billing signs fixture requests and loads the application handler with PostgreSQL transactions and local subscription responses. Check price and period separately against the Stripe sandbox. The harness does not collect payments or deliver real provider events.
- Subscription mode uses local checkout and portal responses, signed subscription events and a real recording in the disposable Vault. Check both downgrades, past due, expiry, recovery and cancellation. The original clip must retain its bytes and expiry. On loss of access during upload setup, transfer or confirmation, recording must stop and the local copy must remain downloadable. After restoring access, choose **Retry uploads** and verify that the clip appears once. This run does not contact Stripe or prove invoice collection.
- Camera mode selects a browser-generated input. Compare all recorded segment hashes with authenticated downloads through two offline windows and an ended track. A hash comparison cannot detect frames the recorder never produced. Physical tests need an independent timestamped test chart.
- Calls use fake devices. Without a local media route the expected user-facing warning is insufficient for a passing broadcast. Relay mode requires a dedicated local test TURN instance configured for localhost only on port 34871, a temporary fixture user and the matching LOCAL_RTC_TEST_PASSWORD supplied privately. Never supply a service credential. Do not expose a loopback test relay publicly.
- The full run replaces provider transport with synthetic fixtures. A passing run neither spends nor validates a paid API key.
- Restore creates an independent temporary socket-only PostgreSQL cluster, performs a clean shutdown, copies it to a new directory and checks exact bytes after restart. Run as an unprivileged user with a trusted PostgreSQL toolchain. This verifies recovery of the test fixture only.

## Beta 37 queue and private backup coverage

Run `python -B tests/queue_tabs.py` at the repository root with dependencies installed. The test transpiles the actual spool implementation and runs two tabs on a local intercepted origin. Check conflicting timestamps, a stale completion after replacement, isolation and repeated removal. Then on a disposable cluster only, run `TEST_CLIPS=yes python -B tests/recognition-browser.py`. This includes the pre-ID format, wrong receipt, interrupted acknowledgement and a forced IndexedDB failure using a test pattern. The emergency copy is in memory only. Confirm its downloaded ZIP has matching bytes and the account has no extra cloud entry. Run `python -B tests/founder-browser.py` to check the separate synthetic namespace.

For the independent R2 prototype see [private staging setup](MEDIA-PILOT.md). Its local tests are separate from the main application suite. No bucket is required for offline regression tests.

## Beta 38 checks

### Social Hub • Test 21B

Use the [protected development release](https://kinseso-vision-63fl1opqe-kingsley-iziegbe-agbeso-s-projects.vercel.app/trust/creators?view=live). Keep Vercel SSO enabled. Use three disposable app accounts on separate devices, two on different networks. Never share passwords or session tokens. A Vercel preview permission does not sign a user into the app.

1. Configure a scoped Preview TURN credential only after cost approval as described in [media setup](MEDIA-PILOT.md). First test a fixture without a relay. Check Require a relay for this device and start a private broadcast. Expect a warning and no device capture or peer connection. The setting is optional and resets on page departure. It affects Social Hub only.
2. With the relay available, select that control on all three devices before starting or watching. Invite the other two from the host account. Expect two relayed paths at the host, one at each viewer and no direct paths. Unknown means there is insufficient browser telemetry. Do not assume privacy verification when it appears. Compare the selected pair in browser statistics locally. Do not record network addresses, offers, credentials or device IDs in a report.
3. Check no viewer capture before consent. Request a guest seat, approve at host, confirm at guest. Verify the third viewer sees the two presenters and hears both. Test mute, camera off, dismissal, declined guest, shutdown and separate voice/video calls. Repeat after moving one device from Wi-Fi to cellular. Document the observed reconnection or failure, track shutdown and cleanup after the 30-minute session limit.
4. Record deployment SHA, device model, browser version, UTC interval, path counts and outcome. The disposable loopback run has synthetic tracks and local TURN only. Never mark hosted or cross-network testing passed from those results.

### OpenAI costs • administrator workstation only

The application key cannot establish organisation bills. Prefer the [OpenAI Usage dashboard](https://platform.openai.com/usage) for a manual read. Select Kinseso Groups, Kinseso Creative Pilot Development and UTC, then check Costs from 14 December 2026 through the latest settled day. Compare against project and organisation totals. Include all usage after that date, delayed postings and outstanding reservations. Do not deduct the historic estimate as though it were a paid invoice.

An optional read-only utility runs on a trusted workstation with Node 24. Only use it if an authorised organisation owner already has suitable admin access. Never put organisation admin credentials on Vercel, in app configuration, command arguments, shared logs or chat. Do not create an admin key just to run this test.

1. Inject OPENAI_ADMIN_KEY and PILOT_PROJECT_ID privately via your local secret manager for one process. Supply PILOT_PENDING_USD as a conservative upper bound on all unsettled test charges including the partial UTC day. If unknown, stop. Do not assume zero.
2. From the development repository run `node scripts/collect-pilot-costs.cjs /private/new-report.json` with an unused path outside the repository in your private folder. The only provider operation is GET /v1/organization/costs for the selected project. It follows pagination up to 24 pages and excludes today's incomplete UTC day. Never overwrite earlier reports. The file contains private billing metadata.
3. Check the cutoff and compare totals independently. Use the development staff dashboard's Creative Pilot cost check locally with that file. The file is not a signed invoice. Reject gaps or unexplained discrepancies. Keep paid testing disabled until all outstanding costs are bounded and the next operation fits within the remaining USD 1 cap. The utility cannot enable generation, increase the USD 10 monthly organisation spending limit or change automatic recharge.

### Encrypted camera recovery

Run `node camera.test.mjs` in tools/private-media after installing its locked dependencies. Requires Python 3, FFmpeg and ffprobe. It encodes one synthetic minute faster than real time, stores 15 encrypted segments behind a simulated transport, drops two write confirmations, independently decrypts and decodes each segment and rejects a different owner or key. This does not exercise a physical camera, a hosted bucket or real-time playback.

For Beta 50 run RETENTION_ONLY=yes in the isolated camera fixture. Check a missing supporting clip from a second browser tab. The simulated browser notification must contain no names or identifiers, fire once on the change, and stop after mute. Confirm another account sees no case, a notification link reaches the right case and 320, 390, 1024 and 1366 pixel layouts fit. For a physical trial, enable browser alerts by choice on a compatible device. Leave the tab open, interrupt a staged camera feed, and check notification delivery, the case link and browser permission denial. Browser and operating system settings can delay or suppress alerts.
