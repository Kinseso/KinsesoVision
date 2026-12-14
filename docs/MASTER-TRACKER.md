# Kinseso TrustCloud development tracker

Development branch `trustcloud-development`. Production is separate. No production promotion until the release gates below are verified.

## Verified history

- `6282b52` added item-level period support. `34f142e` added the isolated receiver. `ed645c6` added draft storage and estimated subscription revenue. Prior deployment https://kinseso-vision-22paoar8o-kingsley-iziegbe-agbeso-s-projects.vercel.app
- Stripe test clock ended at 21:00 UTC on 28 January 2027. A zero-value 14-day trial was followed by two paid GBP 499p automatic cycle invoices, December 28 and January 28. No remaining balance. Three subscription events were matched by ID to the development database. Access ends 28 February 2027 at 18:52:50 UTC. Separate fixtures confirmed failed collection, past due and cancellation, plus duplicate replay.
- Production `e4357f9` redeployed as `dpl_2axHaSRDk3XRTpPc2YtGGJXwNgaF`. Stripe now targets https://www.kinsesogroups.co.uk/api/billing/webhook directly. Invalid requests returned 400. No positive live delivery or real payment attempted.
- Production checkout remains disabled. Stripe charges enabled, payouts disabled and industry diligence past due. The account owner must complete Stripe review.

## Release gates and acceptance

|Priority|Work|Dependency and acceptance|
|---|---|---|
|P0|Live checkout|Resolve Stripe restrictions. Prove authenticated checkout, portal changes, cancellations, signed live delivery and reconciliation. Confirm merchant tax and refund settings.|
|P0|Commercial storage|Cost 10/50/150 GB plus egress, replication, backups, camera ingest and retention. Replace shared preview capacity with tested private object storage. Verify restoration and custody checks.|
|P0|Security|Check session isolation, MFA, roles, SSO, restricted database roles, migration rollback, account export and deletion. Never reduce existing evidence deadlines on downgrade.|
|P0|Configuration|Test privileged updates, validation, concurrent changes, audit and rollback. Preserve contracted price IDs.|
|P1|Creative Pilot|Test mock jobs, consent, private assets, rate limits, credit accounting, spending caps and review. Require pricing validation and explicit budget approval before provider traffic.|
|P1|Social Hub and creator rewards|Obtain the missing Test 21B acceptance specification. Recheck cross-account attribution, moderation, reward ledger and consent.|
|P1|Recording, Vault and KSEE|Verify reconnect, spool recovery, alarms and hash checks on physical CCTV, dashcam and bodycam devices. Long-running capture and playback remain unverified.|
|P1|ArrivalID, Gateway and driving|Validate granular consent, revocation and trip accuracy. No live identity claims from synthetic verification.|
|P1|Analytics|Verify transaction matching, churn cohorts, operating costs, capacity and margins against reliable inputs.|
|P2|Healthcare, mobile, performance|Define privacy-approved data and measures. Exercise responsive layouts, accessibility, API load, backup recovery and incident response before release.|

No earlier master tracker or Test 21B definition was found in the checkout, connected Pages listing or repository issue search. Continue recording implementation and deployment results below.

## Development checkpoint 99e2bf5 and follow-up

- Implemented tier quotas, camera admission, recording retention, team reporting seats, account usage, priority support, advanced ArrivalID options, private briefs, AI jobs and separate video credit gates. The first preview build failed a support test due to inherited environment flags. The follow-up explicitly passes the request runtime to the policy.
- Verified 151 automated checks and an optimized build. Local Chromium exercised free, Professional and MFA administrator sessions, unauthorized requests, private draft isolation, paid API lockout, configuration review, stale revision rejection, rollback and camera quota reduction without removing existing devices. Admin, pricing and billing had zero horizontal overflow at 390 px.
- Development Neon received additive configuration, pricing, invoice, AI job and credit tables. A restricted receiver function change was applied after comparing the original function with Git. An old event returned stale in a rolled-back database check. Two automatically collected sandbox invoices totalled £9.98. No production migration.
- Sandbox trial changed from Personal to Professional to Business to Personal and then canceled. Neon matched each transition and trial expiry stayed fixed. Portal session creation succeeded. Hosted interaction and paid prorations remain unverified.
- Paid API calls, commercial resource allowances and live checkout remain disabled. No production credentials or customer records changed. Administrator configuration is versioned, with a review token, typed confirmation and append-only rollback. New price creation was tested with mocks only.
