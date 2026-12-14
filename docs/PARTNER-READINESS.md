# Travel and merchant readiness · beta 6

## ArrivalID

| Workflow | Available | Required before external pilot |
|---|---|---|
| Airline check-in | Synthetic preview | Carrier agreement, departure control system sandbox, approved document validation and supervised desk fallback |
| Airport arrivals | Synthetic preview | Competent authority approval and documented jurisdiction, entry process and redress |
| Seaport arrivals | Synthetic preview | Maritime carrier and border authority agreements, manifest integration and supervised port trials |
| Home-country finances | No connection | Keep separate from identification. Creditworthiness, bank ownership and transaction history do not establish identity, nationality or permission to travel. |

The signed-in owner can POST to /api/v1/gateway/partner-preview with a consent UUID in consent and the exact recipient Demo airline, Demo airport or Demo seaport in recipient. Use the normal session and same-origin controls. The server checks ownership, purpose, recipient, scope, expiry and withdrawal. It returns field names only. The public page uses invented data. Neither path authorises third-party access, issues credentials, stamps a passport or makes decisions. Never enter actual personal details in sandbox text fields.

Before handling any real traveller data, define controllers, lawful basis, retention, deletion and transfer safeguards by jurisdiction. Complete a data protection impact assessment. Require verified partner enrolment, scoped keys, short-lived audience-bound proofs, replay prevention, access history, independent security tests and an accessible manual alternative. Test refusal, expiry, revocation, service outage and correction with synthetic fixtures first. Keep any optional proof-of-funds service separate, limited to an authorised provider and the minimum attestation required for a specific legal purpose. Do not collect banking passwords or share transactions or credit scores for check-in.

## Goods and services

The basket is an estimate. The two-minute BTC and ETH examples are browser-only and never create orders. Paper trading and the resettable Kinseso Token loyalty exercise cannot fund checkout. There is no token issuance or custody.

1. Confirm merchant eligibility, processor support by country and asset, acceptable-use terms and payout readiness. Obtain regulatory and financial promotion review, including sanctions, AML, refunds, tax and customer disclosures.
2. Agree pricing and responsibility for conversion fees, chain fees, settlement, volatility, confirmation delays and underpayment. Compare net GBP settlement after fees, support, compliance and refunds against gross margin by product. No validated margin yet.
3. Build server-priced orders and hosted sandbox invoices with a licensed provider where required. Bind amount, currency, network, expiry, merchant and order ID. Never request wallet secrets. Fulfil only after authenticated payment confirmation and server reconciliation.
4. Test wrong networks, late and partial payments, replay, concurrent fulfilment, refunds, expiry, service outages and failed settlement. Keep new transactions disabled until signed off. Real trading, custody and token issuance require separate reviews.
