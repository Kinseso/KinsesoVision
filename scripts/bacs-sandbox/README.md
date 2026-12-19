# Kinseso Bacs sandbox checks

The dedicated project `kinseso-gocardless-sandbox` serves
`POST https://kinseso-gocardless-sandbox.vercel.app/api/billing/webhook`.
The project's primary Vercel deployment is exclusively a sandbox receiver.
Keep the main Kinseso project protected. Never copy account tokens, live keys,
or an application database connection into this receiver.

## Register the receiver

1. In the [GoCardless sandbox](https://manage-sandbox.gocardless.com/developers/webhook-endpoints)
   create a webhook endpoint called **Kinseso Vision Sandbox** with the URL above.
   If the same URL is already registered, open that entry.
2. Copy the endpoint secret directly to the dedicated project's sensitive
   `GOCARDLESS_SANDBOX_WEBHOOK_SECRET` variable, scoped to its Production
   target. Do not put it in source, logs, screen captures or chat.
3. Redeploy the dedicated receiver so the function sees the updated secret. To
   deploy from source use receiver.mjs as api/billing/webhook.js with a private
   package.json with type module and Node 24. No framework is required.
4. From Developers, send a test payment event with a payment ID. Verify HTTP
   200 in delivery history. Retry the same webhook and verify there is one
   matching source = 'sandbox' row per event in kinseso_bacs_qa.receipts.
   Compare the SHA-256 hash of the event ID, not a delivery attempt ID.
   A direct request without the secret configured returns 503.

The receiver accepts only the GoCardless sandbox Origin and checks the
Webhook-Signature HMAC against the raw POST bytes. An invalid signature
returns 498. When testing externally, a separate BACS_QA_REPLAY_KEY and
X-Kinseso-Rehearsal header set to 1 select an independent replay channel.
Replays never count as proof of delivery from the dashboard. This receiver
records only hashes of the event and linked resource, type, action, channel
and receipt time. No event changes a customer's access.

## Storage

Run apply.sql only on the trustcloud-development Neon branch after
provisioning the kinseso_bacs_receiver login with no role memberships or
table privileges. Store its restricted connection as sensitive BACS_RECEIVER_DB
only in the separate receiver. Check that it cannot read public."User" or
kinseso_bacs_qa.runs and can execute the restricted receipt function.
The function records each event once per channel, even if deliveries overlap.

## Monthly check

Use the protected Kinseso development preview only. The run uses fictional
payer data, professional at £9.99, monthly interval one, GBP, Bacs, count two.
The authorised checkout was submitted in a clean browser on 18 December 2026.
The hosted flow returned to /payments on the protected preview, where the
anonymous browser required sign-in. The page was verified separately through
authorised access. The first collection used the provider's payout simulator.
The first charge date is 23 December 2026 and the next is 25 January 2027.

The renewal-only preview is commit 487eed4. It calls cycle(env, ref, "renewal")
from scripts/bacs-cycle.mjs on the authorised test row. It must never call
"hosted" or "first" on a follow-up. Check the Vercel build log and the test
row together. A green deployment alone proves nothing about a payment.
The follow-up requires a different payment created by GoCardless for the
second date on the original subscription and mandate. The simulator is only
used on a pending_submission debit. Check both payouts and closed=true after
the subscription ends and the test mandate is cancelled. If the debit is
missing, failed, under review or otherwise unsettled, report the actual state.
Do not substitute a manual payment or retry for a renewal.

## Release gate

On 18 December 2026 the K&B GROUPS LTD dashboard showed full verification.
The direct sandbox test delivery returned HTTP 200 and produced one matching
signed event in addition to the earlier replay checks. No resend is needed.
On 19 December 2026 a separate signed-in customer returned successfully from
the hosted sandbox. The test mandate was cancelled and the temporary account
removed. See [the checkout record](../../docs/GATEWAY-SANDBOX.md#signed-in-customer-checkout).
Confirm the second provider payment,
live payout eligibility, production webhook handling and customer access
after reversals before enabling checkout.
The sandbox receipt ledger has no live billing or entitlement permissions.

## Delayed chargebacks

The closed reversal exercise uses a separate reference and synthetic payment.
Only sandbox data is used. There is no invocation in the regular build or UI.
The chargeback helper claims a new test once on the isolated branch. It uses
the GoCardless payment_charged_back simulator on its own pending debit,
checks for one reversal with zero collected, then closes the plan and mandate.
The final ledger holds event and payment hashes and completion flags only.

Webhooks and event history can arrive out of order. An interrupted evidence
check with confirmed cleanup can use reconcileReversal on its original
reference. It reads a narrow window of cancelled subscriptions and checks
the exact reference, cadence, price, mandate, debit, payout and chargeback.
It makes only GET requests to the provider and can update only the same
incomplete chargeback evidence row. Never start another debit to obtain
a delayed receipt. Closed evidence must match both signed receipts before
the report shows both events as verified.
