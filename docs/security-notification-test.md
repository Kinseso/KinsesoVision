# Owner security notification test (isolated release candidate)

The current generic background alert test remains unchanged. This additional flow sends a different, clearly labeled TEST notification to the signed-in member's current browser only, provided its saved security-warning preference is on. It is not an incident, alarm, emergency report, device detection claim, evidence item or provider acceptance receipt.

## Local acceptance

- POST `/api/v1/push/security-test` accepts exactly the current browser's 64-character subscription ID and `consent: true`. The authenticated member is determined on the server; staff/admin/chief sessions must switch to a personal member session. All mutations require same origin.
- The server selects only an active, encrypted, security-opted-in subscription belonging to that owner. It cannot broadcast this test, send arbitrary content, accept an endpoint from this request, or target another account. The generic and security-specific tests share a one-minute rate gate; genuine security warning dispatch retains its separate rate gate.
- The UI must re-check the local browser subscription, require permission and a per-click confirmation, and distinguish "requested" from "delivered". The push contains only the fixed type; its notification is labeled "TrustCloud · SECURITY TEST", carries a different notification tag from real warnings, expires at the provider after 60 seconds and contains no clip, device, location, owner or personal details. No real incident, evidence or new account record is created. The existing short-lived cooldown record is reused.
- The existing dispatcher submits only after a successful database commit. Its response is asynchronous; HTTP 200 confirms a test was requested, not that a provider accepted it or the lock screen displayed it. Existing inactive-member checks and expired-subscription pruning are retained. No new provider, credentials, payment, delivery tracking or receipt logging.
- Run `node --test tests/security-alerts.test.cjs tests/background.test.cjs` and `npm run build`. Use the existing disposable browser fixture `tests/background_browser.py` with a fake subscription and intercepted test endpoint. The fixture must never make any real provider call. Verify opt-in, cancellation, exact accepted request payload, unrelated-account denial, status, opt-out and viewport checks. The mocked service worker test verifies the distinct neutral title, tag and body independently.

## Real owner opt-in verification after an approved release

1. On a private device open TrustCloud dashboard / Camera alerts; expand Background alerts. On iPhone, first add the site to the Home Screen and open it there. If the browser already has the old service worker, allow the updated worker to activate before testing.
2. Turn on the upload expiry and recording verification warnings option; Enable background alerts or Save and renew. Allow browser notifications.
3. Click Send test security notification and affirm the one-time consent prompt. Do not click on a shared device. Wait for the test title on the chosen device; the platform cannot guarantee display if the OS blocks, delays or groups notifications.
4. Confirm if the test really arrived. If it did not, check browser/OS permission, network, service-worker update and saved subscription before a new explicit test after one minute. A generic test remains available to isolate transport.
5. Actual provider acceptance, device display, and the real server-observed expiry/mismatch warning chain are separate acceptance checks. Do not simulate a real emergency or cause data loss to test this flow.
