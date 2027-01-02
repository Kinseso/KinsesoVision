# KSEE action assistant (first implementation slice)

The global customer-support panel previously provided a local FAQ/navigation guide and human inbox. The legacy /api/chat prototype is retired by middleware; its canned claims are not measurements. This change does not replace the help guide or bypass the validated member session.

## Today: working tool contract (pending verification in CI/preview)

- Select **Chat → KSEE tasks** on the existing responsive web/PWA interface.
- Read an authenticated, per-account TrustCloud snapshot: storage reservations and allowance, registered cameras, unexpired verified recordings, and cases awaiting review. Counts describe recorded metadata, not current device connectivity or health.
- Type `Create incident: Sample title`. The closed deterministic tool registry creates a private, expiring proposal instead of a case. Explicitly review the title and **Confirm: create case** or cancel. The confirmed case has Review status, no recording, no automatic factual claim, no submission outside the workspace. Account-scoped plan and case receipt persist; retries return the same receipt. The execution and receipt share a transaction and audit event.
- Task proposals can be recovered across authenticated browsers; dashboard checks are live reads. No arbitrary shell, URLs, third-party services, user secrets, external AI calls, external notifications, paid operations or background task scheduler are introduced. Staff/admin sessions must switch to Member. The UI does not claim the full general-purpose agent exists.
- No native iOS/Android/macOS/Windows binary is introduced. Current website, installed web app, or desktop browser are the entry points; native packaging and device verification are later acceptance gates.

## Verification gates

CI: npm test and build, dependency audit; new regression tests cover command allowlist, secret rejection, authenticated tenant override, foreign write rejection, preview/cancel/expiry, case creation after confirmation, replay idempotency, other-account denial and audit receipt. Browser acceptance (not implied by CI): 320/390/1366px, guest/member/staff, keyboard and touch, offline/reload/two devices, new and existing accounts; no duplicate record after a response loss. Existing support, recording, Social Hub and protected flows must pass unchanged before merge. Review branch with synthetic accounts in a disposable database; do not test on customer evidence or production.

## Roadmap: an assistant that does useful work within permission

1. **Task inbox**: durable owner-scoped task state, idempotency keys, approval expiry, cancellation/retry, time zone, task outcomes and an inbox across phone, web and desktop. Explicit notifications and reminder opt-in, never silent background actions or unbounded job runs. Keep per-user preference memory optional, correctable, exportable and deletable.
2. **Typed tool registry and policy**: each capability has schema, owner scope, required role/entitlement, cost and action classification. Default read-only. Propose exact changes and destination for sharing, messages, orders, payments, record changes or deletion; require fresh explicit approval bound to arguments/actor/expiry. Privileged operations remain staff-gated. Never let model output become raw SQL, endpoint path, network request or shell command. Keep audit records minimal; redact secrets and never expose them to a model.
3. **Model-backed planner**: use existing Next.js/Neon/Vercel architecture and explicitly configured AI provider with budget, rate limits and fail-closed checks. The model may suggest only registered typed actions; deterministic executor validates arguments and policy again. Prompt-injection evaluation treats external content as data. Read sources and explain limitations; never invent work, attachments, receipt or verification. No provider keys in the browser, no use of customer evidence for training.
4. **Useful integrations**: signed-in opt-in email/calendar/files/web-search connectors with owner scopes and source provenance, draft/review-before-send, expiring confirmations, no cross-tenant access. Use official APIs, no bypass of service restrictions, no live trading/insurance issuance/financial or irreversible actions without separate permitted user-controlled workflow.
5. **Scheduling and cross-device continuity**: durable queue with bounded retries, safe idempotency, revocable recurring tasks and execution receipts. PWA offline recovery, browser permissions, native mobile/desktop wrappers only after independent platform tests. An assistant must not imply it can control a physical camera unless validated through the actual device and approved driver.

Acceptance: exact completed result or specific blocker, evidence and audit trace; status sync across user devices; cross-account and staff-session denial; no guessed results, unsupported external access, surprise spend, unintended send/share/delete, or duplicate work.
