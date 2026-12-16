# Kinseso menu review · beta 20

Production c9b36c1 and development 07cd678. Every directory URL returned HTML on the live site. The production build passed guest navigation, layout and JavaScript checks at 390 and 1366 pixels for 54 entries plus 15 related pages. The [route log](audit/c9b36c1-layout.jsonl) and [live checks](audit/c9b36c1.jsonl) record the scope. Signed-out headings can repeat across protected views. Opening those pages does not exercise private transactions.

These are product benchmarks selected for the user task. Named products are reference points only. This review does not establish competitor parity, independently test those third-party products or estimate market share. The last column lists requirements to implement or verify. No commercial certification is implied.

* P0 means a release gate before the relevant regulated, paid or privacy-sensitive use. P1 covers core service quality and safety. P2 covers optional enhancements.
* Account means the private workflow needs sign-in. Pilot means limited scope. Local means browser-based work. Sandbox and Concept exclude real transactions. Gated means activation depends on configuration and authorisation. Guide covers informational pages.
* The main consolidation opportunities are one plan catalogue, clearly labelled simulation versus real services, direct signed-in return to each Social Hub subsection and shared help, accessibility and localisation controls.
* Next verification should use real mobile cameras and restricted networks, two independent account sessions, deletion and recovery exercises, partner sandboxes and measured operating costs. Verify WCAG 2.2 AA with assistive technology before claiming conformance.

## TrustCloud

|Menu|Priority and scope|Benchmark|Current provision|Next acceptance check|
|---|---|---|---|---|
|[1. Dashboard](https://www.kinsesogroups.co.uk/trust/app/dashboard)|P1 · Account|Google Home|Module dashboard|Surface device health, stalled uploads and the next recovery action in one view.|
|[2. Devices](https://www.kinsesogroups.co.uk/trust/app/devices)|P1 · Pilot|UniFi Protect|Device registration|Pair and revoke tested camera models, rotate credentials and alert on lost heartbeat.|
|[3. SecureStream • record & trip GPS](https://www.kinsesogroups.co.uk/trust/app/live)|P1 · Pilot|Samsara|Browser capture and trip GPS|Test reconnect, background limits, interrupted uploads and GPS gaps on named devices.|
|[4. Cloud & evidence vault](https://www.kinsesogroups.co.uk/trust/app/evidence)|P1 · Pilot|Axon Evidence|Clip storage and case evidence|Prove hash checks, immutable audit, legal hold, access expiry and backup restore after downgrade.|
|[5. KSEE • incidents](https://www.kinsesogroups.co.uk/trust/app/incidents)|P1 · Pilot|Samsara|Incident cases and notes|Verify incident triage, review ownership, timestamps and false-positive handling.|
|[6. ArrivalID](https://www.kinsesogroups.co.uk/trust/app/arrival-id)|P0 · Sandbox|Yoti|Synthetic identity and scoped consent|Validate authorised identity proofing, document retention and revocation with a contracted provider.|
|[7. ArrivalID • partner preview](https://www.kinsesogroups.co.uk/arrival-partners)|P0 · Sandbox|IATA One ID|Airline, airport and seaport examples|Obtain partner test tenants, scoped authentication, signed acknowledgements and data agreements before any exchange.|
|[8. Gateway](https://www.kinsesogroups.co.uk/trust/app/gateway)|P0 · Sandbox|Travel document checklists|Tasks and simulated referrals|Validate country-specific requirements and referral status against an authorised source.|
|[9. Settings & alerts](https://www.kinsesogroups.co.uk/trust/app/settings)|P1 · Account|Google Account|Preferences and alert settings|Exercise MFA recovery, device revocation, per-channel opt-out and delivery receipts.|

## Social and creative

|Menu|Priority and scope|Benchmark|Current provision|Next acceptance check|
|---|---|---|---|---|
|[10. Social Hub](https://www.kinsesogroups.co.uk/trust/creators)|P1 · Pilot|Instagram|Posts, community interactions and [private recognition reports](https://www.kinsesogroups.co.uk/trust/creators?view=earnings)|Verify hosted creator journeys, report handling, appeals, spam limits and feed performance. Prevent coordinated marks from being mistaken for earned value.|
|[11. AI Creative Pilot](https://www.kinsesogroups.co.uk/studio/local)|P1 · Local|Canva and CapCut|Storyboard, captions and export|Measure render success on low-memory devices and approve provider costs before public generation.|
|[12. Friends & messages](https://www.kinsesogroups.co.uk/trust/creators?view=friends)|P1 · Account|WhatsApp|Friendship and messaging|Test blocking across calls and messages, delivery states, abuse handling and device privacy.|
|[13. Creator design studio](https://www.kinsesogroups.co.uk/trust/creators?view=design)|P2 · Pilot|Canva|Creator design workspace|Test reusable brand templates, draft recovery and accessible exports across devices.|
|[14. Calls & broadcasts](https://www.kinsesogroups.co.uk/trust/creators?view=live)|P1 · Pilot|Instagram Live|Private calls and one guest for up to three friends|Test real mobile networks and TURN, accessibility and live moderation before considering public streams.|
|[15. My profile](https://www.kinsesogroups.co.uk/profile)|P1 · Account|Instagram|Account profile entry|Verify public preview, field visibility, impersonation reports and deletion across sessions.|
|[16. Saved posts](https://www.kinsesogroups.co.uk/trust/creators?view=saved)|P2 · Account|Pinterest|Saved posts|Prove private collections, removal when access changes and search across large libraries.|
|[17. Blog & video guides](https://www.kinsesogroups.co.uk/blog)|P2 · Guide|YouTube Help|Blog and video guides|Check captions, translated transcripts, revision dates and links after releases.|
|[18. Kinseso Dating](https://www.kinsesogroups.co.uk/dating)|P1 · Pilot|Bumble|Adult dating and introduction request entry|Validate age assurance, mutual consent, safety escalation and rapid blocking.|
|[19. Discover profiles](https://www.kinsesogroups.co.uk/match)|P1 · Pilot|Hinge|Discovery and moderated introductions|Rehearse multi-person event consent, private invitations, refusal and reporting.|

## Finance and commerce

|Menu|Priority and scope|Benchmark|Current provision|Next acceptance check|
|---|---|---|---|---|
|[20. Crypto terminal](https://www.kinsesogroups.co.uk/crypto)|P0 · Sandbox|Coinbase|Simulations and read-only wallet tools|Keep trading and crypto checkout closed until authorised custody, settlement and refund controls exist.|
|[21. Kinseso Token • concept](https://www.kinsesogroups.co.uk/kinseso-token)|P0 · Concept|Token issuer documentation|Token economics exercise|Require legal classification, audited supply controls and independent security assessment before issuance.|
|[22. Payments & billing](https://www.kinsesogroups.co.uk/payments)|P0 · Gated|Stripe Billing|Conditional checkout and portal links|Verify account restrictions, live webhook delivery, entitlements, receipts and refunds before enabling.|
|[23. My earnings](https://www.kinsesogroups.co.uk/trust/creators?view=earnings)|P0 · Pilot|YouTube Studio|Creator earnings view|Reconcile settled balances, eligibility, reversals, fraud holds and payout identity before withdrawals.|
|[24. Advertise](https://www.kinsesogroups.co.uk/trust/creators?view=advertise)|P0 · Pilot|Meta Ads Manager|Campaign workspace|Verify advertiser approval, attribution, invoices, spend caps and invalid traffic controls.|
|[25. Orders](https://www.kinsesogroups.co.uk/orders)|P1 · Pilot|Shopify|Order tracking|Test stock reservations, cancellation, refunds and delivery exceptions end to end.|
|[26. Pricing](https://www.kinsesogroups.co.uk/trust/pricing)|P1 · Guide|SaaS plan comparison|TrustCloud pricing overview|Keep one authoritative price catalogue and clearly separate simulated plans.|
|[27. Subscription plans](https://www.kinsesogroups.co.uk/pricing)|P0 · Gated|Stripe-hosted subscriptions|Three monthly plans and trial messaging|Pass upgrade, downgrade, cancellation, retry, duplicate trial and entitlement tests for all plans.|

## Services and tools

|Menu|Priority and scope|Benchmark|Current provision|Next acceptance check|
|---|---|---|---|---|
|[28. Health • care requests & journal](https://www.kinsesogroups.co.uk/health)|P1 · Pilot|Care.com|Care schedules, journal and quote planning|Prove agency vetting, matching availability, safeguarded messaging, consent and incident escalation.|
|[29. Food](https://www.kinsesogroups.co.uk/food)|P2 · Pilot|Deliveroo|Food selection and estimates|Validate allergen data, stock, delivery pricing and refunds with a merchant.|
|[30. Beauty](https://www.kinsesogroups.co.uk/beauty)|P2 · Pilot|Treatwell|Beauty service planning|Verify provider profiles, suitability information, time slots and cancellations.|
|[31. Salon](https://www.kinsesogroups.co.uk/salon)|P2 · Pilot|Fresha|Salon and grooming estimates|Reserve staff calendars atomically and test deposits, rescheduling and reminders.|
|[32. Fashion](https://www.kinsesogroups.co.uk/fashion)|P2 · Pilot|ASOS|Outfit design and sizing|Test size accuracy, variant availability, inclusive imagery and return handling.|
|[33. Browser • web search](https://www.kinsesogroups.co.uk/browser)|P2 · Local|Chrome|Search tabs, bookmarks and external HTTPS launch|Check shared-device privacy and keyboard use. A full browser engine requires a separate maintained client.|
|[34. Map • route planner](https://www.kinsesogroups.co.uk/map)|P2 · Local|Google Maps|Location and route planning|Verify accessibility, transport modes, offline fallback and licensed directions before live navigation.|
|[35. Marketplace](https://www.kinsesogroups.co.uk/marketplace)|P1 · Pilot|Etsy|Marketplace selections and test orders|Require seller checks, stock, fulfilment, dispute and refund tests before trade.|
|[36. Insurance • compare cover](https://www.kinsesogroups.co.uk/insurance)|P0 · Local|Compare the Market|Three manually entered quotes, annual totals and planning|Secure authorised broker and insurer integrations for actual quotes, binding, documentation and servicing.|
|[37. Shopping Call • Logistics](https://www.kinsesogroups.co.uk/logistics)|P1 · Pilot|Uber Direct|Local jobs and handoff workflow|Validate dispatch, courier screening, PIN delivery, failed handoff and payment dispute recovery.|
|[38. AI • incident review](https://www.kinsesogroups.co.uk/ai)|P1 · Pilot|Video analytics review tools|Sampled motion review|Benchmark false positives by lighting and camera. Require human review before any incident finding.|
|[39. Business analytics](https://www.kinsesogroups.co.uk/analytics)|P1 · Local|Power BI|CSV summaries, sector examples and export|Validate large files, spreadsheet import, reproducible filters and team data isolation.|
|[40. Statistics • my activity](https://www.kinsesogroups.co.uk/stats)|P2 · Account|Google activity dashboard|Personal activity summary|Verify periods, time zones, counts after deletion and account export.|
|[41. Incident reports](https://www.kinsesogroups.co.uk/report)|P1 · Account|Axon Evidence|Case filtering and print|Test redaction, signed exports, provenance and expiring access with recipients.|

## Information and support

|Menu|Priority and scope|Benchmark|Current provision|Next acceptance check|
|---|---|---|---|---|
|[42. About](https://www.kinsesogroups.co.uk/trust/about)|P2 · Guide|Product overview|About page|Publish current operating scope, organisation identity and independently verifiable service claims.|
|[43. Privacy](https://www.kinsesogroups.co.uk/trust/privacy)|P0 · Guide|Privacy centre|Privacy information|Map each data purpose, processor, retention period and rights request to an exercised workflow.|
|[44. Demo](https://www.kinsesogroups.co.uk/trust/demo)|P2 · Guide|Interactive product tour|Demo entry|Separate example data and validate every handoff into a real task.|
|[45. Roadmap](https://www.kinsesogroups.co.uk/roadmap)|P2 · Guide|Product roadmap|Roadmap page|Connect dated milestones to deployed evidence and mark items awaiting external partners.|
|[46. What’s new](https://www.kinsesogroups.co.uk/releases)|P2 · Guide|Release notes|Versioned changes|Link changes to affected workflows, known limitations and support routes.|
|[47. Presentation](https://www.kinsesogroups.co.uk/deck)|P2 · Guide|Product briefing|Presentation|Reconcile pricing, availability and claims with current releases. Check keyboard access.|
|[48. Contact](https://www.kinsesogroups.co.uk/trust/contact)|P1 · Guide|Zendesk|Contact entry|Test case reference, safe attachments, escalation, response times and user-visible status.|
|[49. FAQ](https://www.kinsesogroups.co.uk/trust/faq)|P2 · Guide|Help centre|Frequently asked questions|Test search synonyms, unanswered topics and escalation for billing and safety.|
|[50. Terms](https://www.kinsesogroups.co.uk/trust/terms)|P0 · Guide|Service terms|Terms information|Review version acceptance, cancellations, disputes and region-specific consumer rights.|
|[51. Cookies](https://www.kinsesogroups.co.uk/trust/cookies)|P0 · Guide|Consent manager|Cookie information|Verify actual optional scripts before opt-in, rejection, withdrawal and consent records.|
|[52. SecureStream overview](https://www.kinsesogroups.co.uk/trust/securestream)|P1 · Guide|Camera compatibility centre|SecureStream overview|Publish a tested device matrix and offline upload limitations.|
|[53. KSEE overview](https://www.kinsesogroups.co.uk/trust/ksee)|P1 · Guide|Incident detection documentation|KSEE overview|Disclose validation limits, missed events and the human review process.|
|[54. Vault overview](https://www.kinsesogroups.co.uk/trust/evidence-vault)|P1 · Guide|Evidence retention documentation|Vault overview|Show tested export, retention, deletion exceptions and recovery limits.|

## Interaction checks

[Local synthetic workflows](audit/c9b36c1-local.txt) cover care schedules and encrypted file exchange, fashion, shopping estimates, simulation tools, maps and the new browser and insurance controls. [Live checks](audit/c9b36c1-live.txt) cover the updated browser, insurance and referral previews. External navigation was intercepted. Real partner transactions, real payments and cross-network media were outside these tests.

## Beta 36 additions • 16 December 2026

The [live navigation run](audit/5b8aa02.jsonl) covers the 54 earlier paths and both additions. A successful page load cannot establish service readiness. The checks below ran locally with disposable authenticated accounts.

|Menu|Priority and scope|Benchmark|Current provision|Next acceptance check|
|---|---|---|---|---|
|[55. Kinseso Academy](https://www.kinsesogroups.co.uk/academy)|P1 · Learning|Khan Academy|Signed-in quiz checked|Test saved progress on another device, certificate issuance, duplicate completion and accessibility with hosted learners. No accreditation claim.|
|[56. Business Analysis](https://www.kinsesogroups.co.uk/business-analysis)|P1 · Analysis|Power BI|Signed-in forecast checked|Verify invalid spreadsheet handling, reproducibility, data separation and export accuracy with known datasets. No confidential uploads in public testing.|
