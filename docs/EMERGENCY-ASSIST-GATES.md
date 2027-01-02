# Emergency Assist: manual help, owner alert practice and approval gates

The signed-in TrustCloud camera dashboard panel is manual help, not detection
or dispatch. Display country does not establish current physical location. In
immediate danger seek local emergency help first. UK 999/112 information is
conditional; only choosing current UK location exposes the manual telephone
link. A human call operator determines appropriate service. No form, recording
or waiting for Kinseso. The four concerns are user-selected fictional choices,
never inferred from motion, upload problems, a recording or health information.

Owner text/sound practice uses fixed fictional options and a dummy masked
number. Nothing is sent, persisted, queued, charged or forwarded. Quiet test
tone requires an explicit local tap, lasts under one second, can be stopped,
and has visual status. Browser audio, OS silent/focus, connectivity and sleep
can prevent delivery. Existing camera/verification warnings and push opt-in
are unchanged. No actual numbers, contacts, recordings, locations, secrets or
transport URLs are collected. The API responds disabled for GET and 403 for
mutations without reading request body, identity, database or environment.
There is no switch enabling it.

## Future owner notifications (not implemented)
- Review lawful basis, DPIA, privacy notice, minimisation, retention/deletion
  and safeguarding. Explicit channel-specific opt-in, verified owner phone
  control, country/delivery eligibility and verified recipient consent for
  trusted contacts. Encrypt contact server-side; only show a mask, redact logs.
- Generic informational alerts deduped by tenant, event ID, destination and
  channel. Rate, ceiling, TTL, replay/idempotency, bounded retries, circuit
  breaker, revocation and quiet hours. Do not elevate routine missing signal,
  upload expiry or motion to emergencies. No automatic paid sends.
- Approved SMS provider, server-side scoped credentials, restricted egress,
  authentication/ownership, origin checks, spending approval and provider
  test mode. Never accept a number or transport URL supplied by a client;
  do not target 999, 112, 101 or any official emergency channel via provider.
- Separate not configured, phone verification pending, opted-in, queued,
  provider accepted, provider-reported delivery/failure, revoked states.
  Acceptance or receipt is not proof a human read it. Explicit generic TEST
  only with verified consenting owner and bound costs. Push optional, separate
  from SMS or sound. Trusted contacts opt in separately and can revoke.
- Keep evidence and clinical data separate; user-reviewed authorised handoff
  only, no automatic location, footage, identities or recorded people.

## Future police, fire, accident or emergency routing (not implemented)
UK 999/112 are public emergency voice-call services with human call handlers,
not general app dispatch APIs. Audible-only alarms do not normally trigger a
police response absent supporting information. Approved monitored alarm
receiving centres, applicable standards, NPCC security systems policy and
force-specific URN where applicable require formal approval. Do not imply a
confirmed accredited service, police response or access to emergency APIs.
- Written regulator/authority/partner pilot agreement and approved technical
  interface for exact service/jurisdiction, operational ownership, lawful
  basis, DPIA, security and accessibility assessment, human verification,
  false-positive/negative monitoring, fallback/outage escalation, response
  limits, delivery status, audit/retention and independent evaluation.
- Don't automate emergency calling, clinical classification or evidence
  routing. Never test emergency numbers, recipients or police response except
  with formal agreed test protocol. Use synthetic scenarios and accredited
  partners' approved test channels only. No guarantees of availability,
  emergency response, safety improvement, or crime reduction.
- Unsupported or unknown countries fall back to local emergency services;
  user display locale is not physical location.

Sources (official, checked January 2027):
[GOV.UK 999 and 112](https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers);
[ProtectUK alarms and CCTV](https://www.protectuk.police.uk/advice-and-guidance/security/alarms-and-cctv);
[West Yorkshire Police response to security systems and NPCC policy](https://www.westyorkshire.police.uk/response-security-systems).
