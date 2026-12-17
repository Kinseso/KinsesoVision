# Service integrations · beta 22

Open **Admin → Service integrations** with an enrolled, verified administrator. Server-rendered checks show configuration presence and link to local workflows. They do not invoke providers, return credentials to the browser, change access or enable transactions. ChatGPT connections support development work. Website integrations require separate deployment configuration, service permissions and testing.

| Area | Current interface | Before enabling external use |
|---|---|---|
| Social Hub | Private WebRTC calls and broadcasts with one approved guest. Network discovery and optional Cloudflare TURN. | Configure a scoped relay under an approved usage budget. Test cellular, restricted Wi-Fi, Safari and Android on separate devices. Check interruption, revocation and relay costs. |
| Creative Pilot | In-browser templates and timed scripts. Development has server-side adapters with independent approval and cost controls. | Check provider project access, model eligibility, rate ceilings, rights and reconciliation. Keep paid generation disabled until authorised. A Runway workspace connection is separate from application API credentials. |
| Recording | Local IndexedDB queue, recovery ZIP, upload and server verification. | Save unverified copies to private storage. The checksum documents the local bytes only. Verify cloud receipt before clearing browser data. Hardware compatibility, resilient object storage, retention and restore drills remain release gates. |
| Care | Private encrypted file exchange. Development has an isolated directory, schedules and quote inbox. | Obtain provider agreements and validate agency identity, staffing, permissions, retention and safeguarding. No hosted production agency directory. |
| ArrivalID | Downloadable version 1 unsigned JSON with selected synthetic fields and negative authority flags. | This is a sample for design reviews. Do not accept it as a credential. Agree signed, expiring, audience-specific messages and test replay rejection, consent and revocation before authentic partner transfers. |
| Insurance | Annual-cost comparison export with spreadsheet formula escaping. | Only manually entered data. Verify permissions and contracts before rating, underwriting, binding or policy changes. Use fictional examples without personal details. |
| Billing | Stripe configuration presence check. | Check account restrictions, signed webhook delivery, plan reconciliation and entitlement gates independently. No activation from the panel. |

## Verification

Run the normal build and tests. The production worktree supports tests/desk-browser.py, tests/care-browser.py and tests/menu-audit.py --compact. Use tests/local-auth.py only with disposable loopback PostgreSQL as described in its header. QUEUE_ONLY=yes isolates the offline test, CARE_ONLY=yes isolates the quote exercise and CALLS_ONLY=yes uses browser test media. See PRIVATE-BROADCASTS.md for the optional local relay. Use mock AI providers in automated runs. Keep customer data and credentials out of all fixtures.
