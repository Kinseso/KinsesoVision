# Care organisation registration and temporary staffing – example only

The existing /health page can host an independent, nonpersistent practice
section using closed choices, example days and hypothetical staff-hours only.
No identities, storage, external sharing, matching, clinical advice, staffing
assignment, price, booking or payment. API GET is disabled; mutations fail 403
before reading any body, session or database. No activation flag.

## Future release gate (not implemented, no database migration)

- Determine if Kinseso is an introduction service, employment agency/business,
  or regulated provider. CQC scope applies to England; assess other jurisdictions
  separately. Don't infer exemption or registration from provider type alone.
- Separate organisation identity, legal entity/authority, site, jurisdiction,
  service scope, source/date/expiry/reviewer and organisation membership (user,
  organisation, role, revocation) records. Restrict verification details to
  authorised reviewers. States: draft, submitted, under manual review, verified
  for specific scope, rejected, suspended, expired. No self-approval or
  unverified badge. Require MFA, expiring invitation, prompt revocation.
- Separate B2B staffing request records: tenant/site, role, headcount, start/end,
  time zone, role qualifications, state and explicit recipient ledger. Immutable
  review, consent, share, withdrawal and revocation audit history. Authorise
  server-side membership/role and never trust supplied tenant IDs. Own-site
  managers review/submit own requests; verified agencies access only explicitly
  routed requests matching scope. Reviewers may see relevant checks only;
  never connect to family/clinical records, journal, evidence or payment.
- Confirm worker suitability, identity/right to work, professional registration
  when applicable, references, appropriate safeguarding checks, insurance,
  competency, training, working time/rest, induction/supervision and escalation.
  No automated eligibility or ranking. Distinguish staff introduction from
  provision and direction of regulated care.
- DPIA, legal lawful basis, controller agreements, special-category/criminal
  records assessment, minimisation, privacy notices, retention/deletion, audit,
  secure storage, origin/rate/size constraints, export/erasure, prompt
  revocation. Explicit review before recipient sharing. No resident records.
- Default-off production gating, separately reviewed schema/migration, synthetic
  tests and legal/operational signoff before pilot. Test guest, staff,
  cross-tenant, unverified/expired/revoked memberships and unapproved recipients.
  Human complaints/incident/downtime/safeguarding process. No dispatch, payment,
  price, booking or implied availability until validated.

Official UK regulatory guidance checked January 2027:
[CQC scope and ongoing role](https://www.cqc.org.uk/guidance-regulation/providers/registration/personal-care-ongoing-role-introductory-agencies-individual-care);
[employment agencies suitability](https://www.gov.uk/employment-agencies-and-businesses/protection-of-workseekers-and-hirers);
[working with vulnerable people](https://www.gov.uk/employment-agencies-and-businesses/working-with-vulnerable-people);
[ICO special-category rules and DPIA](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-are-the-rules-on-special-category-data/).
