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
