# Subscription provider tests

The Payments page in the protected development preview has a separate test panel for verified administrators. It can create test subscriptions in two provider sandboxes. It cannot grant account access, run a real payment, switch an existing customer, route a failed Stripe charge or mark an order as paid.

## Setup

1. Use the Kinseso Vision project and scope secrets to Preview for the trustcloud-development branch only. Keep the existing test billing mode. Never put provider keys into chat, a screen capture, a public variable, a repository or a browser field.
2. For [PayPal](https://developer.paypal.com/dashboard/applications/sandbox), use a sandbox business app. Store its client ID as `PAYPAL_SANDBOX_CLIENT_ID` and client secret as `PAYPAL_SANDBOX_CLIENT_SECRET`. Use a different sandbox personal buyer for approval.
3. For [GoCardless](https://manage-sandbox.gocardless.com/), set `GOCARDLESS_SANDBOX_TOKEN` to a sandbox token with test write access. Use test bank details from the provider for a Bacs mandate.
4. Redeploy the protected preview after changing the settings. Sign in as a verified administrator, go to Payments and choose a test method and monthly price. The three reference amounts are £4.99, £9.99 and £24.99. They are test fixtures and do not change commercial pricing.
5. Select Start or check, complete the provider approval in its own tab and return to check again. The provider API supplies the outcome. A redirect alone is insufficient. PayPal creates a test product and plan. GoCardless waits for an active mandate before a further check creates the test subscription. Bank processing can take time.
6. Confirm the test record in the provider dashboard. Verify a test collection and renewal separately. Use the provider dashboard to stop the sample subscription when finished.

## Limits and next checks

- The first configured test creates a preview-only GatewayRehearsal table. Each administrator has one test per provider and plan. Repeated checks reuse identifiers. A short lease serializes attempts. Incomplete requests can expire. Reconcile them in the provider dashboard before any manual reset.
- A test subscription marked active does not establish collection, payout or renewal. The panel has no automatic failover. It must never be used to retry an uncertain charge through another provider.
- Before a commercial launch, confirm merchant approval, fees, tax treatment, refund and dispute terms, mandates, payment notices and settlement times. Verify provider-signed events, reconcile payments and refunds, implement a single subscription per customer across providers and test cancellations and failure recovery. Each refund belongs to the original provider.
- Run `node tests/gateway-sandbox.test.cjs` for offline contract tests. Check missing credentials, a non-administrator session, invalid amounts and incorrect origins in the preview before entering any credentials.

## Checking test collections

Once a test subscription exists, choose its provider and monthly price, then select **Check test payments**. This read-only check retrieves up to 30 days of PayPal transactions or the first 100 GoCardless payments. A notice flags additional pages. No subscription, invoice, entitlement or payment is created by this check.

The totals separate collected, pending, failed or cancelled, and refunded or reversed payments. A partial refund puts the payment in the reversed count. A mismatch in the subscription reference, currency or gross price stops the check. The browser receives counts only. Confirm the individual transactions, settlement, renewal dates and any dispute in the provider dashboard before signing off a sandbox test.

## Verify a connection before starting a subscription

In the protected preview, choose Payments and select the test provider. Check connection authenticates and reads one page of plans from PayPal or creditors from GoCardless. The server discards the results and returns a connection status. A successful read proves neither subscription write access nor a collected payment. Check approval, collection, renewal, cancellation and failed payment recovery separately. The website never asks an administrator to paste credentials into the page.

## Stripe renewal evidence

An active subscription snapshot can precede collection of the renewal invoice. The application webhook now requires a paid, matching GBP invoice for the new period before approving a non-trial extension. Subscribe the application endpoint to invoice.paid in addition to lifecycle events before launch. Keep the previous period intact during an open invoice. Confirm the exact customer, subscription, price and invoice line end in the signed-event tests. Test the configured price catalogue before any change in plan terms. Credits, discounted or prorated invoices, refunds and disputes require separate acceptance testing.

The isolated kinseso-stripe-sandbox receiver is a separate deployment. Its subscription ledger records provider status, including scheduled period changes before collection. Do not treat an updated ledger date as evidence of payment. Reconcile the provider invoice and test the application webhook separately. Keep live checkout disabled pending approval and payout verification.

## Automatic read-only checks

The Vercel build on `trustcloud-development` in Preview with test billing runs the same connection checks for configured providers. Look for `Payment sandbox` in the build logs. A successful read confirms access to the sandbox API. It does not prove write permission, mandate approval or receipt of money. If a connection fails, the preview can still build. Check each provider's status before proceeding. Local builds, production and other branches skip these requests. Only fixed status messages are printed. No access token, provider response or customer data is included.

Opening Payments as a verified administrator in the protected preview checks configured sandbox connections and all six test slots for that administrator. The page never opens an approval or creates a test on its own. Select **Refresh checks** after a buyer approval or collection. **Save test report** exports aggregate results and the check time without customer details, tokens, approval links or provider identifiers. The PayPal window is 30 days. GoCardless returns at most 100 payments. Confirm renewals in each dashboard. Partial data, reversals and errors require review. A working alternative provider has no authority over a pending Stripe payment.

## Professional Bacs sandbox acceptance · 18 December 2026

The protected development preview ran the application’s GoCardless subscription and collection functions against the sandbox. Each run used a new synthetic customer and the [official UK test bank details](https://docs.gocardless.com/docs/developer-resources/test-bank-details). The test confirmed the hosted approval URL and completed the simulated payer steps by API. The hosted checkout UI and a real bank were outside this test.

- Standard collection (6afa128) passed. A pending mandate blocked subscription creation. After simulated activation, the £9.99 monthly plan and two upcoming amounts matched. A repeated check returned the same subscription. The app counted one simulated payout.
- Recovery (4c9596c) passed. Two earlier immediate retries received HTTP 422. The passing run waited, checked the original failed payment, read the failure event, checked the mandate and used a later collection date. The same payment moved from failed to pending to paid out. Kinseso counted it once. A second scheduled instalment has not actually been collected.
- All four test subscriptions and their mandates were cancelled and read back. The records belong to a standalone acceptance test and do not populate administrator slots, entitlements or revenue.
- The local phone-width browser test used simulated responses to exercise restricted access, approval link, status and report download. Production checkout stayed disabled.

The one-time invocation was removed. Regular builds only run the existing read-only checks and offline fixtures. Run `node tests/bacs-rehearsal.test.cjs` for offline regression coverage. The manual helper in `scripts/bacs-rehearsal.mjs` requires an explicitly invoked protected preview, test mode, a fresh 32-character lowercase hex reference and a sandbox token. It never runs on page load. Use a different test reference for each planned scenario. Reconcile ambiguous results before starting a new scenario. The simulator's retry behaviour must not be applied to real customers without checking scheme rules, notifications and provider requirements.

## Hosted Direct Debit report

On the protected development preview, sign in as a verified administrator and open **Payments → Payment checks**. The shared Professional test is separate from your six personal test slots. **Refresh checks** reads the sandbox only. It cannot grant access, create another debit or advance a simulation. **Save test report** includes the shared results with the six plan totals. It omits account and provider identifiers, raw events, approval links and payment details other than price, dates, status and counts.

This report covers the hosted checkout of 18 December 2026. It checks the designated K&B GROUPS LTD sandbox merchant, fulfilled billing request, Bacs mandate, capped monthly plan and payment history together. 23 December 2026 is the first scheduled debit date. GoCardless simulated payout before that date. The second date is 25 January 2027. A second provider payment must have a distinct ID, match the exact £9.99, currency, mandate, subscription and expected date, and have no refund before a payout can be shown. Provider outages, mismatches and unavailable receipts never count as a pass.

The receiver matches signed receipts to the exact payment hashes. An unrelated dashboard test may verify connectivity without matching either debit. Replayed events are counted separately. See [sandbox receiver setup](../scripts/bacs-sandbox/README.md) for the signing secret, branch isolation and renewal checks. On 18 December 2026 the merchant dashboard showed full verification. The sandbox dashboard showed HTTP 200 for a direct test webhook. The receiver matched one signed paid_out event to the first test payment. This delivery does not establish a bank settlement or renewal. The automatic check of the second scheduled payment is due at noon UK time on 25 January 2027.

## Checkout return and reversal checks

New GoCardless and PayPal approval links return to the configured preview host. The plan, provider and exit or return message restore the selection for verified administrators. The provider API determines payment status. Opening a return URL alone cannot start a plan or grant access. Read-only reports have their own limit of six checks per administrator and 30 per network in 15 minutes.

The original hosted GoCardless confirmation reached the protected preview sign-in. A separate signed-in customer completed the hosted sandbox return on 19 December 2026. See the customer test below. Keep live checkout disabled pending the renewal, production webhook and settlement checks and the live access policy for reversals.

After a local build, run these checks with Python Playwright, Chromium at `/usr/bin/chromium` and a disposable local PostgreSQL server on 127.0.0.1 port 55437. The local role `qa` must be able to create databases. Each run uses a new database in this disposable cluster and the local app on port 3456.

```sh
for outcome in chargeback refund partial; do
  TRUSTCLOUD_DISPOSABLE_POSTGRES=yes QA_BACS_OUTCOME="$outcome" python tests/local-bacs-return.py || exit 1
done
```

Each case exercises a signed-in return and exit, a false payment claim, restricted access, an explicit plan start, then the payment report before and after a simulated reversal. The sandbox must leave the free test account and an independent paid account unchanged. These checks do not issue refunds or test live customer access changes.

## Automatic delivery and the separate chargeback test

The protected **Payments → Payment checks** report separates payment status from webhook delivery. The receiver verifies the signature and deduplicates receipts. For each debit the report compares the payment, event type, action and exact event identifier against GoCardless. The server compares SHA-256 hashes and exports only statuses and counts. A successful signed dashboard test can show **Payment ID only** when its event ID differs from the original payout. Replay events cannot confirm automatic delivery. No new test payment is required to refresh this report.

The **Separate chargeback test** uses a different fictional payer, mandate and capped subscription from the two-month test. On 18 December 2026 GoCardless simulated a £9.99 payment followed by a chargeback. The app counted one reversal and zero collected payments. The subscription and mandate were cancelled and read back. GoCardless sent the signed chargeback before the payout. The two event identifiers matched after a read-only provider check on the closed test. Later receipt of the payout cannot reinstate the payment. These events are excluded from both monthly debit counts.

The local browser test above also seeds a disposable receipt ledger through the signed webhook handler and checks replay exclusion, duplicate delivery, chargeback isolation and the redacted download. The local PostgreSQL role needs permission to create a NOLOGIN test role and configure its disposable database. Do not use a shared database for these fixtures. This remains a payment reporting test. No customer subscription or recording access is changed.

## Signed-in customer checkout

On 19 December 2026 a fictional ordinary member signed in to the protected preview, opened the hosted GoCardless form, used its test bank details and returned automatically to the same preview with the same session. Kinseso read back the fulfilled request and mandate. The receiver recorded a matching signed fulfilment event. The member remained on the free plan and the administrator report returned HTTP 403. The test mandate was cancelled and confirmed closed after refresh. The temporary member and invitation were removed. No subscription or collection was created, and this was independent of the capped monthly test.

The customer panel is available only to an invited synthetic member. It requires sandbox keys, the development database branch, a matching user ID, a reserved fictional address and a server-created two-hour invitation. It exposes no enrolment endpoint. The callback query only controls a message. Status comes from the member’s saved request and GoCardless. Returning, signing in again or refreshing cannot create a request, subscription or payment.

For local checks use the disposable database setup above and run `TRUSTCLOUD_DISPOSABLE_POSTGRES=yes QA_MEMBER_CHECKOUT=yes python tests/local-bacs-return.py`. The local fixture exercises expired sign-in recovery, another member's denial, exit and resume, reload, a false success flag, closing the test, and unchanged plan access. Use **Close test** before the invitation expires. Expiry stops access to the panel and does not itself cancel a provider mandate. If a run is interrupted, reconcile that specific sandbox request before removing the fixture.
