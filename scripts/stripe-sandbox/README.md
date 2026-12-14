# Stripe development receiver

The separate Vercel project `kinseso-stripe-sandbox` serves only
`POST https://kinseso-stripe-sandbox.vercel.app/api/billing/webhook`.
Its stable domain uses the project's primary deployment target. It accepts
only Stripe test events and connects only to the development Neon host.
The main project's deployment protection remains enabled.

Deploy `receiver.mjs` as `api/billing/webhook.js` alongside a private
package.json with module type set to module. Keep the two sensitive variables
`STRIPE_TEST_WEBHOOK_SECRET` and `BILLING_SANDBOX_DB` in that separate
project. Never copy application, live billing or database owner credentials.
Deployment of the main repository does not redeploy the separate receiver.

The private schema `kinseso_test_hook` and role `kinseso_test_receiver`
are on the trustcloud-development branch only. The role has schema usage
and execute on the function, with no direct access to billing tables.
The initial database installation ran the statements in apply.sql in one
transaction after creating the private schema, revoking public access and
provisioning the restricted role. Do not run this script on production.

The receiver checks raw-body HMAC and timestamp, reduces the signed snapshot
to billing fields, and submits it in one parameterized query. PostgreSQL locks
the matched customer, deduplicates event IDs, matches the subscription and
test price, and ignores older events and reactivation after cancellation.
The separate receiver consumes subscription created, updated, deleted and
checkout session expired events. It never creates customer mappings.
Verify events by matching Stripe event IDs in Vercel logs and
BillingWebhookEvent, then check the corresponding BillingAccount status and
expiry. Unknown customers are acknowledged without writes.

This sandbox uses signed snapshots. Updates within the same Stripe timestamp
can arrive out of order. Cancellation is terminal. The application webhook
independently retrieves the current subscription from Stripe. Verify a real
subscription_cycle invoice and entitlement extension before considering
live activation.

## Monthly renewal check

Use the Stripe test environment for the same account as the receiver. Open
[Subscriptions → Simulations](https://dashboard.stripe.com/test/billing/subscriptions/simulations).
Select the existing **Kinseso 34f142e monthly renewal QA** simulation.
Do not create a copy or change the billing anchor. Confirm the test customer
is named **Kinseso monthly renewal fixture** on a £4.99 automatic monthly
subscription. All times below are UTC. Adjust for the Dashboard time zone.

1. Click **Advance time**, choose **28 December 2026 at 19:00**, then
   **Advance**. Wait for Ready. The trial ends at 18:52:50 UTC.
2. Advance to **28 December 2026 at 21:00** so the invoice can finalize
   and collect payment. Check the new invoice shows £4.99 paid and the
   subscription is active. Exclude the original £0 trial invoice.
3. Advance to **28 January 2027 at 19:00**, wait for Ready, then advance
   to **28 January 2027 at 21:00**. Check for a distinct £4.99 paid
   subscription_cycle invoice. If still draft, inspect the scheduled
   finalization time and advance just beyond it. Never click Pay manually.
4. At each stage match the paid invoice to its subscription and service
   period. In Workbench check the subscription.updated deliveries to the
   sandbox receiver for HTTP 2xx. Compare Stripe event IDs against
   BillingWebhookEvent and check BillingAccount by stripeCustomerId on
   trustcloud-development. Expect active Essential access through 28 January
   and then 28 February 2027 respectively. Compare exact UTC period ends.
   A trial conversion, a zero-value invoice or a manual billing anchor reset
   alone cannot verify automatic renewal.

Test clocks expire after 30 days of real time. If expired, provision a new
clock with a new customer and matching isolated development fixture before
creating a subscription. Recalculate dates based on its actual trial end.
