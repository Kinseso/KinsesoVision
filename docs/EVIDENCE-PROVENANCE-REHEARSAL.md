# Original byte and contextual provenance rehearsal

Private Vault local exercise with only built-in synthetic, solid-colour video
bytes. It does not inspect an account's footage, make a report, contact police,
send evidence or establish a genuine event, coverage, authenticity, legal
admissibility or certification. The synthetic example explicitly identifies
a missing expected segment, estimated gap, separate camera-reported and fictional
reviewer-recalled times, and imported file-modification time as not capture time.

## Existing export review (26edd3d)
- CaseFiles retrieves each original playback blob with no-store and checks
  saved revision before and after export. The archive builder verifies byte
  length and SHA-256 against saved recording references, uses store-only ZIP
  entries, and includes the saved case and a manifest. Multi-clip export
  refuses a missing/mismatched linked clip instead of making a partial ZIP.
- inspectCopy rebuilds the exact archive and verifies checksums and directory;
  a matching stored fingerprint verifies these matching bytes, not original
  acquisition or authenticity. Keep original camera/SD/USB files in their
  original format independent of the cloud. Plain exports are private but
  unencrypted; the existing encrypted backup option is separate.
- Existing private library search uses ID, date, source and checksum; case
  timeline and marked moments help reviewers locate clips. Import timestamps
  are file modification dates, not established scene time. A gap estimate is
  not missing-footage proof: camera clocks differ, duration may be unknown
  and the currently loaded clip list is incomplete. Never rewrite the original.
- Explain any missing spans, device timestamp discrepancies, source and
  uncertainty in owner-reviewed notes, separately from the original video.
  No automatic reporting, location inference or public upload.

## Public design reference (West Yorkshire Police, Op Snap)
Its FAQ describes preserving original-format video and accounting for
timestamp discrepancies in witness evidence. The Op Snap portal is for witnessed
driving offences, not collisions, theft, wider crime reporting or emergencies.
This is not an integration, certification, official reporting instruction
or claim that any sample is acceptable. Do not send real footage or solicit
authority response through this exercise.
[FAQ](https://www.saferroadsmediasubmissions.westyorkshire.police.uk/faq)
and [Op Snap scope](https://www.westyorkshire.police.uk/OpSnap).
