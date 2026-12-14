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
