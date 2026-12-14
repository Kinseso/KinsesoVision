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
