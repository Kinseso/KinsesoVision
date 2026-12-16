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

Beta 2 production record · 149ab11fa0f83266798b9bbb9dce2f05988a0ff8 · Vercel dpl_H5LYmuedddcrYhmn7a6X6zckKLHP. Remote rollback tag rollback/pre-reports-b053653 points to b053653e54001243d826247ebfa8728128fc9f2c. Production monitor, 52 directory entries, admin denial and unsigned webhook rejection passed.

Beta 3 production record · f1e45545db728cce9ea9598e14fc9445c5de0670 · dpl_8GZNoPtbY9wNSixD6aaiL935DkGj · [deployment](https://kinseso-vision-h9evm7vd6-kingsley-iziegbe-agbeso-s-projects.vercel.app). Remote tag rollback/pre-narration-149ab11 points to 149ab11fa0f83266798b9bbb9dce2f05988a0ff8. Roll back to dpl_H5LYmuedddcrYhmn7a6X6zckKLHP if necessary.

[Production verification](https://github.com/Kinseso/KinsesoVision/actions/runs/49397761489) passed. Canonical revision, headers, database status, 52 directory pages, signed-out control denial, checkout closure and unsigned webhook rejection passed. Run python tests/live-studio.py with Playwright and Chromium for a public editing check. It waits for the initial canvas size, permits signed-out session reads and static assets, blocks writes and tests scene duplication and narration text at 390 and 1366 pixels. Local export tests use synthetic assets. No signed-in production sessions or production media were used.

Beta 4 · 70c2c2d4f42d94867df01b93fc81ef38775ca692 · [production deployment](https://kinseso-vision-lhfkk68kj-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_6V4cX2VbkN6P1N8HVaFnS2hALJX4. Remote tag rollback/pre-backup-f1e4554 points to f1e45545db728cce9ea9598e14fc9445c5de0670. Previous deployment dpl_8GZNoPtbY9wNSixD6aaiL935DkGj. Rolling back would remove access to .kcp import and local recovery until a compatible version returns. Do not clear site storage during rollback. Keep a separate encrypted download and the passphrase.

Local regression checks include python tests/recovery-tabs.py on an optimized development build. Two tabs shared an isolated browser profile. A stale editor could neither overwrite the latest draft nor recreate a deleted copy. No server database was needed. The public browser check uses temporary text and a random passphrase, blocks writes, downloads the encrypted project and compares restored narration with the original.

Beta 5 · 8c51add9fd05e9440c3363bd58f9eb60fb595d33 · [production deployment](https://kinseso-vision-enpt3qtwv-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_8BPBNr98QtHySP7FQqKzgyZFVNwc. Remote rollback tag rollback/pre-planners-70c2c2d points to 70c2c2d4f42d94867df01b93fc81ef38775ca692. Previous deployment dpl_6V4cX2VbkN6P1N8HVaFnS2hALJX4. The release only changes planning and discovery screens, tests and public notes. No persistent migration is required.

Run python tests/menu-upgrades.py after building locally. The --live flag targets the canonical production domain. Use only fictional inputs in an isolated Chromium context. The test blocks external hosts and non-GET requests. It checks filtering, editing, CSV contents, multi-stop URL construction, local-only search, guest pricing, quantity changes and budget comparisons at 390 and 1366 pixels. Google is not opened. The workflow never places an order.

Beta 6 · 4a7fc3fe068b529826c0dc36e866678430df025d · [production deployment](https://kinseso-vision-mi02u2dyr-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_BcdGQndJwKRi67UAejWHkg9sTb3q. Remote rollback tag rollback/pre-commerce-8c51add verified at 8c51add9fd05e9440c3363bd58f9eb60fb595d33 before release. For regression, restore the previous Vercel deployment dpl_8BPBNr98QtHySP7FQqKzgyZFVNwc and verify that revision, then reconcile main with a reviewed revert. No database rollback required.

Run python tests/commerce-browser.py locally after building, or append --live for the canonical domain. The suite blocks external requests and non-GET operations. Real payment processing and external partner submissions remain unavailable.

Beta 7 · a18ba91882a0799f9baf23074726d0cc7cc3247d · [production deployment](https://kinseso-vision-p71f2emkx-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_7bzAD3tgf2tx15mrgSDYXpfXtAez. Application commit 2aea450, followed by a browser assertion adjustment only. Remote rollback tag rollback/pre-plans-4a7fc3f verified at 4a7fc3fe068b529826c0dc36e866678430df025d before publication. For regression, restore deployment dpl_BcdGQndJwKRi67UAejWHkg9sTb3q, verify that revision and reconcile main with a reviewed revert of both commits. No database rollback required.

Run python tests/commerce-browser.py and python tests/menu-upgrades.py sequentially after an optimized build. Append --live for public guest checks. Use tests/local-auth.py only with a disposable local PostgreSQL cluster. The quote endpoint accepts a submitted trial order ID from its owner. It never supplies a payment address, collects funds or changes order status.

Beta 8 · 0b26c22ea0dfa12da6c7b21ceb8a981e5930ed79 · [production deployment](https://kinseso-vision-bvq1up73x-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_DWwBFusENv6o48cQQBHuCcWu3PYv. Remote rollback tag rollback/pre-directory-a18ba91 verified at a18ba91882a0799f9baf23074726d0cc7cc3247d. To roll back, restore deployment dpl_7bzAD3tgf2tx15mrgSDYXpfXtAez, check the previous revision and reconcile main with a reviewed revert. No database rollback required.

Run python tests/menu-upgrades.py on the optimized build. The --live mode uses isolated Chromium contexts and blocks server writes. Confirm six shortcuts, category reset, guest persistence, keyboard control and filtered Test Centre downloads at 390 and 1366 px. Never use an existing tester's browser profile for reset checks.

Beta 9 · e1eaaa74887d94da8cc6aba0e354fcf14370600f · [production deployment](https://kinseso-vision-nwbjzbv8i-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_3WNrVWEw8wvXQQT87F9k6Z2aGMzA. Verified remote rollback tag rollback/pre-cleanup-0b26c22 points to 0b26c22ea0dfa12da6c7b21ceb8a981e5930ed79. For regression restore dpl_DWwBFusENv6o48cQQBHuCcWu3PYv and verify the prior revision before reconciling main with a reviewed revert. No schema rollback needed.

The offline local production worktree may show an equivalent unpublished commit 9ffab1f. GitHub main is authoritative. Verify tree equivalence before starting any further release and preserve local changes. Run python tests/menu-upgrades.py --live and node scripts/audit-menu.cjs after reconnecting.

Beta 10 · bc9386fc79cd04e0c4a14e8d295934f3641e804d · [production deployment](https://kinseso-vision-3gisayxg1-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_H5G3yZz9PXm2APt19AtLG6u9MXCm. Rollback branch rollback/pre-security-e1eaaa7 verified at e1eaaa74887d94da8cc6aba0e354fcf14370600f. For regression restore dpl_3WNrVWEw8wvXQQT87F9k6Z2aGMzA and verify with the beta 9 release script before reconciling main through a reviewed revert. The previous revision lacks the new headers and fixed session deadline. No schema rollback required.

The post-deployment check now verifies the public directory using scripts/public-menu.json. Update that manifest when editing the directory. Automated tests check exact agreement. The GitHub run recorded 54 successful link checks. Run the interactive browser and disposable signed-in checks after executor recovery.

Beta 11 · 07247ed64ba76c8517fbdb1513184c71b3a8535c · [production deployment](https://kinseso-vision-esfq076gm-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_9cbvMgR9gYW76vL1GXd3rfT5CPFk. Rollback tag rollback/pre-social-bc9386f verified at bc9386fc79cd04e0c4a14e8d295934f3641e804d before publication. For regressions restore dpl_H5G3yZz9PXm2APt19AtLG6u9MXCm and verify the previous revision before reconciling main with a reviewed revert. No database changes.

To repeat the signed-in tests use tests/local-auth.py on an optimized development build with disposable PostgreSQL, synthetic users and mock providers. Browser time is advanced for the invitation tests. The prompt checks the existing editor availability flag. It does not enable paid generation. Verify guest access to /trust/creators and /studio/local separately.

Beta 12 · 5b1d47c7c65c2f06364d727030b3c31fe0408072 · [production deployment](https://kinseso-vision-16k9cf655-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_98N6tBUJrDYty6AymjGH8yWU8NBG. Rollback tag rollback/pre-health-07247ed verified at 07247ed64ba76c8517fbdb1513184c71b3a8535c before deployment. If needed, restore dpl_9cbvMgR9gYW76vL1GXd3rfT5CPFk, verify the previous revision and reconcile main with a reviewed revert. No production migration. Preserve access to the private file reader for existing exported files after any rollback.

Use python tests/care-browser.py for local planner and encrypted file exchange checks. The --live option uses synthetic inputs and prevents server writes. Use tests/local-auth.py only with disposable local PostgreSQL. See [care data boundaries](CARE-REQUESTS.md) before considering real agency access.

Beta 13 · 29b1c12be105302516b036a038b7d4ad33de9429 · [production deployment](https://kinseso-vision-v00ciae39-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_HwVhopz72sgTV8AkMRSYKVHeNDdV. Remote tag rollback/pre-menu-5b1d47c verified at 5b1d47c7c65c2f06364d727030b3c31fe0408072 before release. Restore dpl_98N6tBUJrDYty6AymjGH8yWU8NBG for rollback. No migration. Run python tests/menu-audit.py after a local build or add --live to check the public site with guest GET requests. Use tests/local-auth.py only on disposable local PostgreSQL.

Beta 14 · 0cf472afe1da8dd388dfdaff655f6531980878bb · [production deployment](https://kinseso-vision-axbr3hbgv-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_5Pik78yPgh4Hk3tGxnpSG1uazi7J. Rollback tag rollback/pre-position-29b1c12 verified at 29b1c12be105302516b036a038b7d4ad33de9429. Restore dpl_HwVhopz72sgTV8AkMRSYKVHeNDdV for rollback. No migration or paid integration.

Beta 15 · cffee18be88b8fcbf7c23b961d953a8be09717c9 · [production deployment](https://kinseso-vision-1qajs5toq-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_D3KtXkX3s4emshkzqKCcvzTaTgnq. Remote rollback/pre-media-0cf472a verified at 0cf472afe1da8dd388dfdaff655f6531980878bb. Restore dpl_5Pik78yPgh4Hk3tGxnpSG1uazi7J for rollback. No migration.

Beta 16 · e8188851658eb3f7e8405bae9fd46b9e87dc090a · [production deployment](https://kinseso-vision-cgato50ik-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_HwUBkusBEQgBikQm6yUxZMnUVUUR. Rollback tag rollback/pre-guide-cffee18 verified at cffee18be88b8fcbf7c23b961d953a8be09717c9. Restore dpl_D3KtXkX3s4emshkzqKCcvzTaTgnq for rollback.

Beta 17 · 57b6abdf3991a76c0d56280e8f926166f5409e15 · [production deployment](https://kinseso-vision-fspzp7wei-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_45Wu5zBzmrDtJftYo4ZYAjVqPvdA. Remote rollback/pre-intros-e818885 verified at e8188851658eb3f7e8405bae9fd46b9e87dc090a. Restore dpl_HwUBkusBEQgBikQm6yUxZMnUVUUR for rollback. No migration. The API uses the existing DatingBeta schema and its create-if-absent convention. Rollback leaves any encrypted introductions entry untouched.

Beta 18 · b8c184d11d30c9fad29d2486d1d5b4365b57ab62 · [production deployment](https://kinseso-vision-fzth1dql1-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_9wtEYqDW3EEuQUr1StJURkY5fut1. Remote rollback/pre-form-57b6abd verified at 57b6abdf3991a76c0d56280e8f926166f5409e15. Restore dpl_45Wu5zBzmrDtJftYo4ZYAjVqPvdA for rollback. No migration.

Beta 19 · 9938f1aa7b77eb33436d3ef3c0d435db3dc3c776 · [production](https://kinseso-vision-3g832pspq-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_26BzSF5sqvTvjsUT9WtdY8iJsgeA. Verified rollback/pre-live-b8c184d at b8c184d, restore dpl_9wtEYqDW3EEuQUr1StJURkY5fut1 if needed. [Preview](https://kinseso-vision-hou0uldbh-kingsley-iziegbe-agbeso-s-projects.vercel.app) at d2bfaa1372f68b870d815dcd40d21905fca7847e. Both CI runs passed. 212 development and 183 production tests. Production status, unauthenticated admin denial, public matchmaking smoke and 54 menu links passed. Local simulated media results in audit/9938f1a-local.txt. Adds temporary guest state to existing session storage. No production TURN settings found. Cross-network calls remain unverified.

Beta 20 · c9b36c138eaeaa95089814239cf26cf1b6df6637 · [production deployment](https://kinseso-vision-9dszm92s3-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_5f3TnrWYMDyJSvMbvEhmasbgGC6z. Remote rollback/pre-browser-9938f1a verified at 9938f1a. Restore dpl_26BzSF5sqvTvjsUT9WtdY8iJsgeA if needed. No database migration. [Development Preview](https://kinseso-vision-c29b4pahx-kingsley-iziegbe-agbeso-s-projects.vercel.app) · 07cd6784bda06cfbf6fe0a01d7ca4f1736f8d0ab. Both CI runs passed. Development 214 and production 185 tests. Protected Preview confirmed release ID, Browser, ArrivalID partner preview, Insurance and release notes. One concurrent local smoke test timed out on video export. The full isolated rerun passed, including FFprobe and non-silent audio.

Production confirmed revision, status, signed-out admin denial and 54 directory destinations. Live desktop and mobile Chromium verified search state, blocked unsafe address formats, bookmarks, the safe external launch arguments with popups intercepted, annual and instalment cost comparison, clearing, and three synthetic travel previews. Also reran live guest matchmaking checks. No real partner transfers, policies or purchases.

Beta 21 · 282d793d511438da5ef953ac179a469e4f14eba7 · [production](https://kinseso-vision-q6fv9tqcy-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_4DpnKTPgrTWiPjn1KXFLZnbrxNtQ. Verified remote rollback/pre-plans-c9b36c1 at c9b36c138eaeaa95089814239cf26cf1b6df6637. Restore dpl_5f3TnrWYMDyJSvMbvEhmasbgGC6z for the previous release. [Protected Preview](https://kinseso-vision-qw3nihmtk-kingsley-iziegbe-agbeso-s-projects.vercel.app) at ebc461adbbc5bb75fc9323d4def79a4ba3844542. Both CI runs passed. Preview HTML and revision checks passed on pricing, free pilot limits and release notes. No migration or change to checkout or paid allowances.

Production candidate passed 185 automated tests, build, isolated release smoke including media export, and comparison tests at 320, 390 and 1366 pixels. Development build passed with 214 tests, then the expanded suite passed 215. An additional PLANS_ONLY=yes run of tests/local-auth.py used disposable local PostgreSQL, a free account, a Professional subscriber and an MFA administrator. The three-camera comparison followed quota changes and rollback (3 to 2 to 3). Unconfirmed administrative writes were rejected.

Live verification passed for the revision, security headers, status, signed-out admin denial, [54 menu URLs](audit/282d793.jsonl) and [plan comparisons at three widths](audit/282d793-plans.txt).

Beta 22 · a7801b8fb42e27c7d0542766e8ebf614993e7284 · [production deployment](https://kinseso-vision-2yowxvp40-kingsley-iziegbe-agbeso-s-projects.vercel.app) · dpl_9sEF68SmeT7fRUMdGNB92CEydp6c. Remote rollback/pre-integrations-282d793 verified at 282d793d511438da5ef953ac179a469e4f14eba7. Restore dpl_4DpnKTPgrTWiPjn1KXFLZnbrxNtQ if necessary. [Development Preview](https://kinseso-vision-bvszv5n5p-kingsley-iziegbe-agbeso-s-projects.vercel.app) · 6e3bb8585d1c6fb31faab15d7ca3708007adfeab. No production migration, credentials change or new paid provider. Admin checks inspect presence only.

Development 218 tests and production 188 tests passed. Both builds, both GitHub CI runs, protected development checks, 69 compact guest layouts and the release smoke test passed. npm audit found no known dependency vulnerabilities. Disposable account tests used local PostgreSQL, a loopback media relay, synthetic browser devices and mocked AI. [Workflow evidence](audit/a7801b8-local.txt).

Production verified the exact revision, health, unauthenticated control denial and [54 directory URLs](audit/a7801b8.jsonl). Health, insurance, ArrivalID preview, reports, stats, incident review, settings redirect and admin returned private no-store, noindex and same-origin resource headers. See [service integration scope](INTEGRATIONS.md).

[Live mobile and desktop browser checks](audit/a7801b8-live.txt) passed with synthetic inputs. No live call to a customer, real quote request or partner submission was made.

## Beta 23 • 15 December 2026

[Development 8ad72b0](https://github.com/Kinseso/KinsesoVision/actions/runs/49486299068) and [production 0c92bfb](https://github.com/Kinseso/KinsesoVision/actions/runs/49486625597) passed CI. Vercel production dpl_6C6QBqiUm7ruwCroYHA4z8pJLFwm. Verified [www](https://www.kinsesogroups.co.uk/releases), [all public links](audit/0c92bfb.jsonl), token warnings, captions and plan comparison at three widths. New customer payments remain closed. No migration. Previous production dpl_9sEF68SmeT7fRUMdGNB92CEydp6c corresponds to rollback/pre-hold-a7801b8. If rollback is needed keep hosted payment settings off, recheck Stripe links and verify the canonical SHA and payment hold immediately.

## Beta 24 • 15 December 2026

Development 691f985 (dpl_Ck6Mz9sGdE3EHf5fmbeGUHsXFk2c) and production 5603b82 (dpl_Ari89u4Qf7yE6aMkdKGTFonWypRy) passed CI. Live [recording calculator](https://www.kinsesogroups.co.uk/pricing#recording) verified on three viewport widths. 54 public routes and security checks passed. No schema migration. Roll back to dpl_6C6QBqiUm7ruwCroYHA4z8pJLFwm at rollback/pre-recording-0c92bfb if needed. Verify the canonical revision and checkout hold after rollback.

## Beta 25 • 15 December 2026

Development 8098fdb (dpl_Ana64AcH93PpVDRPFERu6C3TZ8it) and production 02d28f4 (dpl_7a4apAMvqAyvLN7p5Qu4M8by45gx) passed CI. No database changes. Public status and safety guidance passed on the canonical domain at three widths. The offline contract and review paperwork remain outside production. Verified rollback tag rollback/pre-token-help-5603b82 points to 5603b82, Vercel dpl_Ari89u4Qf7yE6aMkdKGTFonWypRy. Recheck revision, menu and checkout hold if rollback is needed.

## Beta 26 • 15 December 2026

Development 260e2ba (dpl_4ukdwxxV6Mwri8mucpggLaJuZEMk) and production 4e85c16 (dpl_14nnbh5vDDQKdAbXQcenjzkCBmAq) passed CI. Recognition reads existing Social Hub data. No migration, payment or asset issuance. Use tests/recognition-browser.py with the disposable local PostgreSQL harness and tests/recognition-live.py for read-only canonical guest checks. Verified rollback tag rollback/pre-recognition-02d28f4 references 02d28f4, deployment dpl_7a4apAMvqAyvLN7p5Qu4M8by45gx. Check the release identity, security boundaries and payment hold after any rollback.

## Beta 27 • 15 December 2026

Development f56f61d (dpl_FYQwtrjZcbRxCv5zsQMsXxzHKiHW) and production 4fa94ff (dpl_3EZsrKSvSizPoWHynY4t7BxQFnTK) passed CI. Grouped backups, protected range playback, rate-limited relay setup and read-only administrator checks released. The filing package, token experiment and Preview-only provider cost review remain outside production. No schema migration. Disposable PostgreSQL and Chromium tests used TEST_CLIPS=yes with tests/recognition-browser.py. Use tests/safeguards-live.py to recheck public boundaries. Rollback tag rollback/pre-safeguards-4e85c16 maps to 4e85c16, Vercel dpl_14nnbh5vDDQKdAbXQcenjzkCBmAq. Verify canonical revision, protected routes and checkout lock after rollback.

## Beta 28 • 15 December 2026

Development 25206ec (dpl_6di8Fq1mSdDrKWjCd7VP4Ysmv1re) and production d0a84ab (dpl_GuX7VPdGWHM2Ps1yT2vBGdhGBKnb) passed CI. [Public notes](https://www.kinsesogroups.co.uk/releases). Browser-only recording ZIP checks require no database, privilege, provider or migration changes. Local authenticated recovery and live offline checks passed. Remote rollback tag rollback/pre-backup-check-4fa94ff verified at 4fa94ffbf29867a93d67794510d21d3dc8bf74f4, previous Vercel deployment dpl_3EZsrKSvSizPoWHynY4t7BxQFnTK.

## Beta 29 • 15 December 2026

[Public notes](https://www.kinsesogroups.co.uk/releases). Development 241e1b3 and 12dbdd2 (final Preview dpl_6HC4vRMYzJRnVUCskUT1xJuVikQn), production 6f0924f (dpl_62iDxmdAyd4aKH2MASDsaDhqFLpN). CI and protected Preview checks passed. Verified 56 live destinations, homepage and Academy playback, founder link, lessons and Business Analysis on three Chromium widths. No migration. Remote rollback tag rollback/pre-academy-d0a84ab points to d0a84ab7fc098ebc24cda523cebb3fe6b1d13db0, prior deployment dpl_GuX7VPdGWHM2Ps1yT2vBGdhGBKnb.

## Beta 30 • 15 December 2026

[Public notes](https://www.kinsesogroups.co.uk/releases). Development 3e774ef and 1611309, production cb57463 (dpl_AEgBHgqKxBUeTbnHrbgejF6dJ94c). Founder recognition summaries and five article links verified on the live site. CI, protected Preview and public checks passed. No database or credentials changes. Rollback tag rollback/pre-founder-6f0924f points to 6f0924fa669f3a2832ef189659499926cb9cc28e, prior deployment dpl_62iDxmdAyd4aKH2MASDsaDhqFLpN.

## Betas 31–33 • 15 December 2026

[Public notes](https://www.kinsesogroups.co.uk/releases) and [operational record](./MASTER-TRACKER.md). Each increment passed both test suites and builds, protected preview and live checks. No schema or access changes.

| Scope | Development | Production | Deployment | Rollback tag |
|---|---|---|---|---|
| Academy and archive | 74581f2 | 8978106 | dpl_6o72JBzenH9oX5f4BwfPF5ouhnJt | rollback/pre-academy-archive-cb57463 |
| Coverage | 45135a7 | 70863c9 | dpl_FAPA3dhCpiqCU81BFpk2S1Tc42vA | rollback/pre-coverage-8978106 |
| Founder and recovery pilot | 00d3177 | 075f829 | dpl_EvW3NuNF58BuAdV6XFukpKp8ZL4a | rollback/pre-founder-pilot-70863c9 |

Restoring the previous release should leave the support conversation history untouched. Confirm the served revision after rollback and recheck staff access. The pilot has no access to customer recordings. Use only disposable databases for review submissions during QA.

## Beta 34 • 15 December 2026

[Public notes](https://www.kinsesogroups.co.uk/releases). Development 8482246, production 3eb0aa7 (dpl_DPEiLbQwH7asWpM7vTvQYYvNMxaz), rollback/pre-feedback-075f829. Private aggregate feedback and public invitation link only. No schema change. Preserve the support history on rollback. See [tracker](MASTER-TRACKER.md) for verified scope and operational gaps.

## Beta 35 • 16 December 2026

[Public notes](https://www.kinsesogroups.co.uk/releases). Development 1ef8ee2. Production 7bc39e6 (dpl_9kGgDqeLdTu6jBe2hhLhVzNzZguA). Rollback tag rollback/pre-staff-privacy-3eb0aa7. Staff enrolment display controls and browser privacy policies. No migration. Release checks passed on the canonical domain. Rolling back would remove the new display protections.

## Beta 36 • 16 December 2026

[Public notes](https://www.kinsesogroups.co.uk/releases). Development 669e468. Production 5b8aa02 (dpl_BAFsMNSWKyjWfyztB5LMZHZiWYpB). Remote rollback tag rollback/pre-recovery-7bc39e6. Verified release, privacy controls, checkout hold and [56 links](audit/5b8aa02.jsonl). No schema change. If recovery regresses, preserve queued clips and export local copies first. Restore the prior Vercel deployment dpl_9kGgDqeLdTu6jBe2hhLhVzNzZguA and recheck release 7bc39e659d44, control denial, disabled checkout and the directory. Rolling back removes strict receipt matching and automatic retries. Never clear the browser queue during rollback. The optional local camera utility is a separate development change.

## Beta 37 • 16 December 2026

[Release notes](https://www.kinsesogroups.co.uk/releases). Development 2988caa. Production c6f7647 (dpl_4UT3M6LxBHmLnAJBMW6fkXdPZUkJ). New queued recordings receive local IDs. A second recording cannot overwrite a pending clip with the same timestamp. No server schema change. Keep in-memory copies safe before leaving the page. Rolling back removes these protections. Remote tag rollback/pre-queue-5b8aa02 identifies the previous production revision. If required restore dpl_BAFsMNSWKyjWfyztB5LMZHZiWYpB and verify 5b8aa027c460, health, control denial, closed checkout and directory links. Do not clear IndexedDB. R2 is excluded from this release.

## Beta 38 • 16 December 2026

[Release notes](https://www.kinsesogroups.co.uk/releases). Development d665ba8, production a2d4807 (dpl_4UT3M6LxBHmLnAJBMW6fkXdPZUkJ). Social Hub optional relay-only mode, selected connection counts, guest controls and founder example recovery. No database migration. The new cost collector and staff session changes are excluded. Before rolling back, tell users to end calls and warn that the prior version does not support relay-only mode. Restore the deployment dpl_F4C9muT5fVY9PqmJyxWaeR86DB4M matching rollback/pre-relay-c6f7647. Verify c6f76477b313, checkout hold, access denial and navigation. Never silently reconnect users who required relay.

## Beta 39 • 16 December 2026

[Live notes](https://www.kinsesogroups.co.uk/releases). Development e36b37f, production 831c58d, rollback rollback/pre-academy-a2d4807. Separate personal and staff login forms, password manager handling, updated introduction and 15 bilingual captioned video classes with local attendance. See master tracker for test evidence and remaining device checks.

## Beta 40 • 16 December 2026

[Live notes](https://www.kinsesogroups.co.uk/releases). Development 1be611a, production da5a775. Verified passwords for enrolled accounts now lead to separate two-step verification. Rollback rollback/pre-signin-831c58d.

## Beta 41 • 16 December 2026

Development 1a5a462 and 75bbc8f, production 43e4aa3. Staff and member mode separation, chief approval, protection against stale staff panels and corrected manual deletion requests. Rollback rollback/pre-roles-da5a775.

## Beta 42 • 16 December 2026

[Live notes](https://www.kinsesogroups.co.uk/releases). Development 4564fd8, production d342c35. Verified self-closure with manual retention review and private creator activity from registration. No monetary payouts. Rollback rollback/pre-closure-43e4aa3.

## Beta 43 • 16 December 2026

[Live notes](https://www.kinsesogroups.co.uk/releases) • Role switching with fresh MFA for elevation. [Development](https://kinseso-vision-77o3g09bv-kingsley-iziegbe-agbeso-s-projects.vercel.app) 34b606e, GitHub run 49741089270 passed, protected preview release, staff form, notes and anonymous admin boundary verified. [Production](https://kinseso-vision-jw11un6bm-kingsley-iziegbe-agbeso-s-projects.vercel.app) bf83cc8, GitHub run 49741434973 passed. Rollback tag rollback/pre-switch-d342c35 at d342c35, prior deployment dpl_Hmb9b2yKmNn38oy1CF2f1RURGWFo. Verified www revision bf83cc8e7a93, health, anonymous control denial, checkout lock messaging, 56/56 public destinations and public authentication forms at 320, 390 and 1366px. Signed-in checks used local fixtures only. No database migration, new spending or changes to account assignments.

## Beta 44 • Search and public service information

[Preview](https://kinseso-vision-ju2wj832w-kingsley-iziegbe-agbeso-s-projects.vercel.app) 91a2917 and 014c4f6, GitHub 49904331863 passed after switching CI to disposable runner PostgreSQL following Docker registry throttling. [Production](https://kinseso-vision-girdkjmep-kingsley-iziegbe-agbeso-s-projects.vercel.app) ea4be4d, GitHub 49904708149 passed. Verified www release, sitemap, public navigation, sensitive response restrictions and 56 directory destinations. Rollback tag rollback/pre-search-bf83cc8, prior deployment dpl_7XAAEHVfUdeTehcKr95pzSqNXfvD. No schema change.
