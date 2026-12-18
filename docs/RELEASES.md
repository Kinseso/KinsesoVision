# Incremental release procedure

Development and live data are isolated. Keep preview credentials scoped to trustcloud-development. Never promote the preview environment itself. Select only audited files on top of the current production revision. Keep checkout, paid generation and hosted storage closed until their own acceptance gates are met.

1. Compare GitHub main with the Vercel deployment serving www.kinsesogroups.co.uk and the release endpoint. Check that no concurrent release has superseded the starting revision.
2. Review the diff and identify schema, secret, privilege and customer-impact changes. Migrations require a disposable database rehearsal, separate backup and restore validation. The verification workflow uses only loopback PostgreSQL and does not migrate a hosted database.
3. Run npm ci, npm audit and npm run build on the candidate. The Vercel build runs tests before compilation and fails on test or type errors. Run tests/release-browser.py against the isolated production worktree with Chromium, Playwright and FFprobe. The release script uses a local runtime for HTTP loopback. Production enforces HTTPS.
4. Create a unique rollback tag at the current live revision and verify its full SHA remotely before every release. Record the working Vercel deployment ID. Push a fast-forward only. Never force-push main. Deploy via Vercel's Git integration.
5. Check the deployment has READY status for that exact SHA. Run node scripts/verify-release.mjs followed by the expected SHA and node scripts/audit-menu.cjs. In a proxied Cloud shell use node --use-env-proxy. The monitor verifies the app version, database availability, public routes and admin denial without credentials or payment traffic. The menu audit reads public pages only. Authenticated and hardware workflows require separate checks.
6. If verification fails, stop promotions and inspect build and runtime logs. Roll back to the last recorded working Vercel production deployment in the project's Deployments menu. Verify the old release again. Revert affected code through a reviewed commit. Do not delete data or roll back database structures automatically. If the previous revision predates the release endpoint, verify home, pricing, admin denial and database health directly.

## Release record

- Starting production revision e4357f9, Vercel dpl_2axHaSRDk3XRTpPc2YtGGJXwNgaF. Remote rollback tag rollback/pre-studio-e4357f9.
- 1.0.0-beta.1 at b053653, Vercel dpl_EKDC6WP8SWndQB8P2W97RUDswSx3. The local editor needs no database migration, provider or checkout. Set KINSESO_LOCAL_STUDIO to off and redeploy to pause it. Live release, health, admin denial, pricing, homepage, studio and release notes passed. An unsigned webhook returned 400. All 51 public menu destinations returned successful pages. Authenticated workflows were not tested in production.
- 1.0.0-beta.2 adds CSV reporting and staff-only, read-only provider readiness. The analytics tool has no server import route. It accepts UTF-8 CSV only and uses display formatting without exchange rates. No commercial provider activation or database migration.

The GitHub workflow is advisory unless repository rules require its checks. It verifies changes on pushes and pull requests and checks for a matching live revision after a main push. This does not supply round-the-clock uptime monitoring or automatic rollback.

## Beta 45 release checklist

The production baseline is 79a28da1611a, served by dpl_8m1ESfUb2ztiKs6xJMo4hCYHBWHk. The verified remote tag is `rollback/pre-beta45-79a28da`. Use the procedure above if verification fails. The separate Neon recovery branch is `rollback-beta44-79a28da`. A restore rehearsal used only synthetic records.

### Included in this release

- Use the saved account name on the home page and in the menu. Members can set or edit their name without changing their sign-in or public Social Hub profile.
- Carry Marketplace, shopping and insurance references into exports and order history. Link Express simulations to private tracking with no payment requirement. Check missed delivery, new handover code, return and refund review.
- Keep the free TrustCloud pilot available while paid resources are off. Allow five cameras, a 96 MB workspace subject to shared capacity, seven days for ordinary verified clips and up to 30 days for kept clips.
- Include pending upload recovery, camera alerts, practice recordings, multi-clip review, protected case downloads and offline checks. Include Social Hub friend and call updates, Studio, staff tools, configuration, plan controls and billing safeguards.
- Use all runtime changes from development revision 50355262189d with the production safeguards and release text. Include the additional local Stripe and recording fixtures. Leave test-only workflows, local points experiments, historical audit exports and token planning files on development. Keep existing production migration history.
- Apply only the additive configuration, creative storage and studio scripts. Eleven new tables matched the rehearsed column lists. No existing rows were migrated. The care quote sandbox remains separate.

### Verification and holds

- Local release checks passed with 303 tests, the optimized build and a clean dependency audit. Chromium checked 71 public routes at 320, 390, 1024 and 1366 pixels. Synthetic users exercised account names, checkout callbacks, merchant and courier isolation, tracking, handover, recovery, cancellation and plan changes.
- Synthetic camera tests covered two connection interruptions and 19 verified recordings. A separate run recovered 24 queued clips and checked encrypted case restoration. Physical camera and in-car road tests remain outstanding.
- Keep checkout, paid generation, hosted media expansion and real dispatch off. Insurance and crypto are simulations. Local signed events exercised all three plans. Confirm the tax setup and verify Professional and Business renewals in Stripe test mode before any decision to open billing.
- After publishing, verify the exact GitHub revision, the canonical release monitor, public menu and GitHub workflow. Record live results in the release handover.

## Beta 46 release checklist

The verified Beta 45 baseline is 6e1294238ae2, deployment dpl_8ZwL6JyDRi6Z9sWfDvbWCFZpWGdm. GitHub Verify release 50038626688 passed and all 56 menu links returned HTTP 200. Remote rollback tag `rollback/pre-beta46-6e12942` points to the same commit.

- Carry forward Beta 45 and refresh the TrustCloud dashboard from the latest camera status, alert preference and review count. Display unknown status when offline and recheck after reconnecting. Keep older watch clients compatible. No database migration or payment changes.
- A local account with a staged cabin clip detected a missing signal after 39.3 seconds. One incident opened, the protected recording matched the original and another account could not access it. Manual refresh and offline recovery passed. Dashboard monitoring requires an open browser. Hardware testing remains separate.

## Beta 47 release checklist

The verified Beta 46 baseline is 860bfd951cc2, deployment dpl_F5q8i9FDcEixefPJXdb53a8yaWTh. Remote rollback tag `rollback/pre-beta47-860bfd9` points to that commit.

- TrustCloud Incidents checks the stored files against their SHA-256 fingerprints, shows expiry dates and exports a private JSON report. A user can extend all linked clips together within the plan allowance. An unavailable or changed clip prevents the extension. There is no automatic renewal, schema change or payment change.
- Run the 307 automated checks, the local release browser test and the RETENTION_ONLY fixture. Check a three-camera case, a denied second account, a missing recording, a stale edit and the downloaded dates. Verify release health and the public menus after deployment. Separate hardware testing is still needed.

## Beta 48 release checklist

The verified Beta 47 baseline is a45485306f38, production deployment dpl_GYpEWiBbmAEXP9RCCQS6XaqPdMdh. The rollback reference is `rollback/pre-beta48-a454853`.

- TrustCloud Dashboard can play a test sound and chime for new interruptions in the open tab. The sound starts off. It is silent on initial load, repeated checks, case edits and recovery. A browser that sleeps or goes offline may delay alerts. There are no background or external notifications.
- Show the latest 20 interruptions with current review status, signal recovery, the main clip's listed expiry and its timing relative to the last signal. The camera clock is untrusted. Verify stored bytes in Incidents. No schema, payment or retention policy changes.
- Run the release browser checks, ALERTS_ONLY and RETENTION_ONLY with a disposable local database. Check muted, offline and recovered states, correct clip availability after automatic retention, review filtering, case playback and other-account denial. A real camera and phone speaker need separate testing.

## Beta 49 release checklist

The verified Beta 48 baseline is 7cd07b0c9a30, deployment dpl_fgCD3811CfZEx23Cd3AEA6Yd78ti. Remote rollback tag `rollback/pre-beta49-7cd07b0` points to that commit.

- Select a camera interruption in Incidents and choose Find related clips. Search only verified, unexpired recordings for this account and camera, excluding any already on the timeline. The first returning signal sets the upper time limit for new alerts. Older alerts without a return time use the original alert time. Check the footage because camera clocks can differ.
- Preview and select a main recording if necessary, then add supporting clips. Linking does not extend expiry dates. Check recordings remains the separate integrity and retention step. No schema, billing or external notification changes.
- Run the 318 automated tests, release browser checks and RECOVERY_ONLY, RETENTION_ONLY and ALERTS_ONLY locally. Use a disposable database and a virtual camera to check reconnection, access restrictions, empty results, first clip selection, timeline persistence and expiry. Verify release health, guest access and public menus after deployment. Test the real camera and phone separately.

## Beta 50 release checklist

The verified Beta 49 baseline is ef72602b5421, deployment dpl_CGj3tgx9SR6YCKsAhNMmCiNHjtu8. Remote rollback tag `rollback/pre-beta50-ef72602` points to that commit.

- Add optional notifications for an open TrustCloud dashboard. Never request permission on load. Show a test on activation. Keep device names, footage and case details out of notification text. Closing or reloading the tab ends monitoring. This does not deliver push notifications to sleeping phones.
- Show cases with expired or unavailable files and recordings expiring within 72 hours. Include supporting clips. Link back to the saved case for verification and retention controls. No automatic renewal or schema changes.
- Run the 321 automated tests, release browser, retention, alert and recovery fixtures, and public and signed-in menu checks. The notification fixture uses a simulated browser notification API. Verify the production release, database health, denial of admin access and all public menu links after deployment.
- The separate payment preview carries provider checks. No change to live checkout or billing credentials.

## Beta 51 release checklist

The production baseline is 023870b4e2497d9094194cbe3ed55258973a1f89 at dpl_4vWaLJoPNhEFVF9bs1WMaWMtu75G. The verified remote tag is `rollback/pre-beta51-023870b`. Restore the previous deployment and verify the release marker and authentication checks if a rollback is needed. Preview 47df2a47e5e4 includes the separate administrator payment checks. No preview-only settings are promoted.

### Background alerts and evidence

- The dashboard offers Web Push on private devices. Install the site from the dashboard on iPhone. Enable notifications and send a test. Calls and delivery updates require separate opt-ins. Device registration expires in 90 days. Removing all devices revokes every subscription for this account. Browser permission is managed separately.
- The worker is scoped to /trust/alerts/ and has no fetch listener. There is no offline recording guarantee. The deployment on Vercel registers a queue consumer. With alerts enabled and a registered browser, a heartbeat can schedule a delayed camera check at most once every 30 seconds per episode. The alarm rechecks the active episode and last signal. Delayed or failed delivery is possible. Verify a real phone, an interruption and a clean stop. Monitor queue and function usage before increasing the pilot.
- Subscriptions are encrypted in existing metadata. Independent keys for browser push, queue messages and recording report signatures derive from the server secret for that environment. Rotating it invalidates existing subscriptions, queued checks and current-key verification for older reports. Archive the prior public verification key before rotation. Signed metadata binds fingerprints and dates only. No independent time, legal certification or physical device assurance is implied.
- No production schema or access-role change is required. For isolated browser testing run PUSH_ONLY, RETENTION_ONLY, RECOVERY_ONLY and ALERTS_ONLY with the disposable fixture in tests/local-auth.py. Simulated push registration makes no delivery request. Keep an independent recording backup.
- Delivery changes notify the other participant on opt-in. Vehicle quote CSV and private calendar downloads stay local. There is no courier dispatch, insurance contract or real charge.

### Billing

Keep the checkout hold in place. A non-trial renewal requires the matching latest settled invoice. Subscribe the existing signed webhook to invoice.paid in addition to its previous events after rollout. Recheck payout restrictions, event delivery, failure recovery, commercial terms and refunds before enabling sales. PayPal and GoCardless tests stay on the protected development branch.

## Beta 52 release checklist

The preceding live version was 1.0.0-beta.51, revision 266f65423e2ae7adb744f280b33eab454401f3f3, deployment dpl_D2m5E5cf9msJ4diQFHPkT8es7mr5. The remote rollback tag `rollback/pre-beta52-266f654` resolves to that full revision. Payment settings, entitlements, schema and credentials are unchanged.

- See [File backup](FILE-BACKUP.md) for card, USB, phone and folder backup limits. Check the release page and the SecureStream link. Verify a synthetic AVI upload, a folder import, case marks, export and offline playback using the isolated browser setup.
- Older versions of the service only read single-part WebM. Preserve the database and all recording parts if rolling back. A rollback can suspend access to imports. Restore the compatible reader before relying on imported recordings again.
- A real card, iPhone export and recorder firmware require separate hardware tests.

## Beta 53 release checklist

Previous live revision 4d7e43e6bdb408cd3663b9c92e8a44aaec8929d8, deployment dpl_9bt4WDsX8K3vrk1wwYodbxBBVddz. The verified rollback tag is `rollback/pre-beta53-4d7e43e`. This change is limited to opt-in camera subfolders, release notes and verification. The public deployment has no gateway code or database changes from the development preview.

- The default watcher still selects one folder. A new scope permits four nested levels with 1,000 total entries. Stop and restart to change scope. Subfolder paths are used for local display and file tracking.
- The clean install, audit, build, 336 tests and isolated browser smoke checks passed. The browser import tests covered interrupted uploads, two camera folders with the same filename, a new folder appearing during a watch, verification, playback, evidence download and second-account denial. A supplied MP4 also passed in an isolated disposable environment. Actual camera and physical card connectivity remain hardware checks.
