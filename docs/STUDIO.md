# Creative Pilot development guide

## Studio workflow

Open `/studio` after signing in, or use the AI Creative Pilot link in Social Hub's design panel. Use sample material only. The development deployment requires Vercel access.

1. Enter a brief. The offline storyboard is a four-scene template with timing and layout suggestions. Choose the AI assistant or storyboard in the generation panel only when a model is available.
2. Select each scene. Choose the visual, edit trim, narration, overlay and captions, then preview and approve. A scene's approval is cleared when its inputs change. Project-wide output settings reset all approvals.
3. Attach a licensed music track if desired. The renderer loops music at reduced gain and mutes source video sound. Scene narration stops at the next scene.
4. Use PNG for the current scene, WebVTT for scene-timed subtitles or WebM for the sequence. Keep the browser active until recording finishes. Review the result. Download a local copy before deleting originals.
5. The private Social Hub brief handoff requires another publishing action. The separate public text workflow freezes the approved caption, marks AI assistance and checks the creator profile and plan again at dispatch. Only original, rights-cleared captions are eligible. The scheduling window is 14 days with a five-minute dispatch grace period. A signed-in Studio tab must remain open. Cancel expired items before scheduling again. No external social account is connected.

## Data and recovery

Apply `scripts/configuration.sql`, `scripts/creative-storage.sql` and `scripts/studio.sql` in that order on an isolated branch. The final migration adds five tables, one index and no public grants. The app checks authenticated ownership and validates media references. Projects use optimistic revisions. A version conflict requires review or a duplicate. Recovery reopens the latest committed project. Changes made before autosave finishes can be lost.

The pilot limits each account to 20 projects and 40 uploads totaling 16 MB. Individual uploads are capped at 3.5 MB. The shared upload pool is 96 MB. These are development constraints separate from recording storage. Removing a project does not delete library assets. Delete unreferenced uploads or generated assets separately. Job deletion keeps usage and cost history. No studio route accepts an evidence identifier or writes a clip, chain of custody record or Evidence Vault item. This separation cannot identify every re-encoded file imported outside the studio.

## Provider activation checklist

All paid operations are off by default. Require explicit owner approval, provider account access, verified model availability, content policy review, retention review and measured upper bounds before enabling any model. Keep secrets in the correct server environment only. Do not put them in configuration history.

- OpenAI is the moderation gateway and default generation provider. Only preconfigured model identifiers are allowed. Google text/video, Runway image-to-video and ElevenLabs stock voice are optional adapters. Premium models also require the plan's premium model permission. There is no voice cloning.
- Server controls include environment-specific approval, expiring rate validation, an approved model allowlist and a model-by-operation upper bound in whole GBP pence. The environment names are `CREATIVE_SPEND_APPROVED`, `CREATIVE_RATES_VALID_UNTIL`, `CREATIVE_APPROVED_MODELS` and `CREATIVE_MODEL_MAX_PENCE`. Use a comma-separated model list and a JSON object indexed by model then operation for ceilings. An older flat rate alone cannot authorise a job. No automatic increases.
- Each request confirms the quote, configuration revision, consent and rights. Under one database lock the application checks quotas, monthly and daily spend, rate and any supplemental credit before reserving. Included monthly credits are used first. The cost basis is the higher of the reservation and the manually reconciled amount. Confirm supplier bills independently. Reservations are upper bounds, not verified supplier costs.
- Requests run with Next.js after-response work. Ambiguous paid submissions are never retried. Selected status reads retry transient responses. Interruption retains the reservation. Review failed or interrupted jobs before starting a new attempt. Persistent worker recovery and supplier-side spend controls are required before commercial use.
- Package checkout is restricted to Stripe sandbox and a matching manually costed configuration revision. It requires an active eligible plan, an existing Stripe customer, a priced and authorised model, spending approval and enabled sandbox checkout. The return handler re-fetches the Checkout Session, PaymentIntent and charge, checks the signed owner, price, currency, dispute and refund status, then records the unique session once. Do not open commercial sales until webhook-based fulfilment, reversals, taxes and dispute handling are verified.
- The administrator dashboard accepts unique promotional references and provider statement line references. Check the account, units and service receipt before confirming permanent entries. Granting credits cannot bypass the provider spending cap.

## Test procedure

Run `npm run build` with the preview and test flags described in the tracker. For the separate authenticated suite use a disposable loopback PostgreSQL cluster, Playwright, Chromium and FFprobe. Run `TRUSTCLOUD_DISPOSABLE_POSTGRES=yes python -B tests/local-auth.py`. The script creates synthetic users and a new fixture database. The local-only provider preload intercepts generation traffic and rejects unrelated remote requests. Never deploy that preload as runtime configuration. Dispose of the cluster after testing.

### Additional generation formats

Choose Transcribe narration for a private mono, 16-bit PCM WAV sampled at 16 kHz, up to 1.9 MB including the header. The adapter requests timed WebVTT from the selected transcription model. The server checks the PCM sample format and duration bound before reserving a text credit. It moderates returned text. Generated subtitles must be reviewed against the source. This operation is separate from exporting the manually edited scene captions.

Remove background requests transparent PNG output and uses an image credit. The local green-screen effect instead replaces keyed green pixels with the selected scene palette. Image enhancement and background replacement use the image edit operation with an explicit prompt and licensed source. Current model availability and provider permissions remain unverified.

The assistant uses a short context of recent turns. It generates suggested direction, not an automatic approval. Applying a storyboard replaces the timeline only after confirmation. The creator must select or generate individual assets, apply them to scenes and review the results. The pilot does not autonomously spend across an entire storyboard.

## Checking supplier access without generation

Run `node scripts/check-creative-access.cjs openai` in a trusted operator environment with a scoped secret injected by the credential manager. The other supported arguments are `google`, `runway` and `elevenlabs`. Use only the intended provider's credential. Never include keys in arguments, browser code, tickets or repository files. The tool reads OPENAI_API_KEY, GEMINI_API_KEY, RUNWAY_API_SECRET or ELEVENLABS_API_KEY. It sends one metadata GET to a fixed HTTPS host and rejects redirects. It never runs as part of a build or on a user request.

The output contains only status information and recognised catalogue identifiers. A match cannot prove permission to generate. Missing entries may reflect pagination, regional restrictions or limited metadata permissions. Runway only checks organisation access. Verify the stock voice licence and ELEVENLABS_LICENSED_STOCK_VOICE_ID separately. Do not broaden access solely to pass a metadata check. Keep approval off until the separate cost and safety review is complete.

## OpenAI development acceptance, 14 December 2026

The Vercel Preview Node process used the branch credential without pulling or displaying a key. Commit 8b103b9 queried the catalogue. Commit 97d0f85 ran the provider directly in the Preview postbuild process. It did not expose a test endpoint, use a customer account or activate the hosted generation UI. Commit 063f470 removed the postbuild hook and all database claim logic. Only an injected test harness remains. Do not rerun the old build as a way to enable generation.

An isolated development-only CreativeAcceptance row required an unclaimed, unexpired campaign, no existing administrator configuration and one atomic claim. The row remains consumed. It contains only aggregate validation metadata and no prompts, keys, generated files or account identifiers. No customer credit was spent. The 31 US cent test reservation is separate from the GBP subscription ledger. Preserve it for audit.

|Operation|Real model|Validation|Conservative USD estimate|
|---|---|---|---|
|Script|gpt-4.1-mini|29 input, 17 output tokens, topic match|0.000039|
|Assistant|gpt-4.1-mini|74 input, 141 output tokens, topic match|0.000256|
|Speech|tts-1|30 characters, 86,400 bytes of signed PCM|0.000450|
|Transcription|whisper-1|Converted speech to mono WAV, timed WebVTT, topic match|0.006000|
|Image|gpt-image-2|19 input, 196 output tokens, decoded 1024 square PNG|0.006032|
|Edit|gpt-image-2|272 input, 196 output tokens, decoded a different 1024 square PNG|0.008056|

Total estimated USD 0.020833. [OpenAI pricing](https://developers.openai.com/api/docs/pricing/) on the test date was applied without cache discounts. All image input was costed at the more expensive image rate and speech recognition at a full minute. Rounded up per operation to millionths of a dollar. This is not a provider invoice. Confirm the final amount against project usage before recording a settlement. The test checked structure and topic, without judging creative quality or proving that the requested colour and lighting changes were accurate. All output buffers were ephemeral. Supplied image and text moderation was tested. The TTS test requested PCM for the transcription fixture. Interactive narration normally requests MP3.

The catalogue also reported gpt-4o-mini-tts, gpt-image-2.5-flare, gpt-image-2.6-flare and gpt-image-2.6-sunburst. Listing does not prove generation rights or cost. No test ran on those variants. Retired gpt-image-1, gpt-image-1-mini and sora-2 are denied even if previously approved. Existing stored configs remain readable. Review old selections before enabling anything. The [OpenAI Sora API](https://developers.openai.com/api/docs/models/sora-2) is shut down. Other video integrations require separate supplier approval, billing and real output verification.

Release gates remain closed for commercial generation. The authenticated browser fixtures use a disposable database and simulated provider. They test ownership, project reload, duplication, rendering, signed-in permissions, deductions, concurrent limits, administrator confirmation and manual cost reconciliation. They do not prove protected Preview end-to-end generation or production billing.

## Local project backups and recovery

In the local editor confirm rights to the sample materials, expand **Encrypted backup & recovery**, and enter a unique passphrase of 12 to 256 characters. Choose **Download encrypted project** to save a .kcp file. Keep the passphrase in a password manager. Open the same panel and use **Open encrypted project** with the same passphrase to restore the project. Confirm replacement only after saving any work you still need. Review every scene again. The existing JSON storyboard download is unencrypted and excludes media.

**Start autosave** enables one encrypted recovery copy for this browser profile and site. Wait for the saved message before closing. Use **Recover last save** after a refresh. Restore the existing copy before resuming autosave, or delete it explicitly if no longer needed. Stopping autosave leaves the last saved copy. Changing templates stops the current session. Storage eviction, a private window or clearing site data can remove the copy. The tab can close before the latest edit finishes saving. Keep separate downloads.

### Design and limitations

- No server storage, provider calls or evidence access. Only referenced files are included once. Per-file limit 12 MB, combined media limit 32 MB. Archive processing needs extra memory. Keep projects smaller on constrained devices.
- KCP1 uses Web Crypto AES-256-GCM with fresh 12-byte IV and PBKDF2-SHA256 with 600,000 iterations and a random 16-byte salt. The format marker is authenticated. The encrypted body holds a length-prefixed validated JSON manifest and raw media. Unsupported signatures, mismatched roles, unreferenced files, incorrect lengths and authentication errors reject the import before replacing the timeline.
- Recovery stores the archive and an opaque revision in IndexedDB. The revision is checked in the same read-write transaction to prevent stale tabs overwriting another save. This is local to a browser profile, independent of account login. Other users of that browser profile can delete the recovery copy. Use a private profile on shared machines.
- No server-side reset or key escrow. The passphrase is needed in memory while autosave runs. Encryption protects saved copies at rest. It does not protect an unlocked tab from local access or a compromised browser. Import trusted files only. Header validation is not malware scanning. Never use these creative files as forensic originals.
