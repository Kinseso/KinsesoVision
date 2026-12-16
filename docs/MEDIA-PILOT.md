# Recording pilot and onboarding • 15 December 2026

## Start with one Cloudflare account

1. [Register](https://dash.cloudflare.com/sign-up) or [sign in](https://dash.cloudflare.com/). Use a company-managed account, enable MFA, store recovery codes offline and invite staff by named role. No domain transfer is necessary. Stop if a service requires payment, billing acceptance or a card until costs are approved.
2. For the first cross-network test choose **Realtime → TURN → Create key**. Label it kinseso-preview. Use the TURN key ID and its associated credential-generation API token. Never use the global account key. In Vercel → KinsesoVision → Settings → Environment Variables, add TURN_KEY_ID and TURN_API_TOKEN as server secrets. Select Preview and restrict to trustcloud-development. Redeploy Preview. Do not send values through chat. No production credentials yet.
3. Sign in to two authorised test accounts on separate networks. Verify that /api/v1/rtc returns temporary credentials to authenticated same-origin clients only. Inspect WebRTC statistics locally for a selected relay pair, without sharing IPs or SDP. Test blocked UDP, TCP/TLS on 443, cellular handover, host and guest consent, device release, reconnect and a session beyond the 2,100-second credential lifetime. Revoke the test key after the pilot. Key issuance limits and network failover need verification before production.
4. After storage approval choose **R2 → Object Storage → Create bucket**. Use separate private test buckets for evidence originals, creative assets and broadcast derivatives. Decide jurisdiction and transfer safeguards before uploading personal data. Disable public bucket URLs. Enable billing notifications and agree a server-side write ceiling first. In R2 → Manage API Tokens, create a separate Object Read & Write token per disposable bucket and a separate Object Read Only playback token. Record the account ID, dashboard-provided S3 endpoint, bucket name, access key ID and secret access key in a secrets manager. No global token. Read/write can include deletion, so require a mediated writer and tested retention and restore controls before admitting evidence. Do not enable irreversible retention on customer data during a pilot. R2 integration still requires an adapter. These credentials alone do not switch storage providers.
5. For larger one-way broadcasts evaluate **Stream → Live Inputs** only after financial approval. Use a dedicated test account with account-scoped Stream Edit permission for provisioning, Stream Read for status and separate signing keys for private playback. Isolate ingest secrets per broadcaster. Never put raw evidence in a transcoding pipeline. For interactive multi-party rooms compare Realtime SFU with [LiveKit](https://cloud.livekit.io/). TURN relays traffic and does not reduce a host's per-viewer fan-out. Self-hosted coturn trades managed fees for network, patching, monitoring and abuse-management costs.

## Pricing and proposed packages

[Published R2 prices](https://developers.cloudflare.com/r2/pricing/) show $0.015 moving to $0.0185/GB-month for Standard storage from 1 January 2027 for new customers and 15 March for existing customers. Model the higher rate. Assume $4.50 per million writes, $0.36 per million reads and no direct R2 egress charge. [TURN](https://developers.cloudflare.com/realtime/pricing/) costs $0.05 per outbound GB before allowances. Two outbound 1 Mbps streams for an hour total about $0.045. [Stream](https://developers.cloudflare.com/stream/pricing/) storage is sold in $5 blocks of 1,000 minutes. Delivering 60 minutes to 100 viewers adds $6. Reconfirm rates and billing minimums at purchase.

Planning only. Use 1 Mbps per camera, decimal GB, 15% headroom, 30 billing days, 10-second segments, five total playback hours monthly, 80p per USD, £1 overhead and a 35% target gross margin. Ignore free tiers. A preset only suggests bitrate. Measure aggregate compressed output including audio. Daily GB = cameras × Mbps × minutes × 0.0075. Multiply by retention days for rolling capacity. Playback GB = total hours × Mbps × 0.45. Assume one object write per segment and one read per playback segment. Partial seeks, retries and replication can increase requests. A 10-second segment at 8 Mbps exceeds the current 4 MB pilot clip limit. Shorten segments or adapt ingestion before testing high bitrates.

|Base plan unchanged|Event minutes per camera/day|Reserved GB for clips|Continuous GB with reserve|Estimated continuous monthly cost|Standalone add-on model before VAT|
|---|---:|---:|---:|---:|---:|
|Personal £4.99|10|0.60|86.94|£3.23|£4.97|
|Professional £9.99|5|3.88|1,117.80|£20.35|£31.31|
|Business £24.99|5|38.81|11,178|£175.77|£270.42|

Model covers the full continuous workload separately. No plan credits applied. Prices are neither offers nor validated margins. Measure actual segment size, event frequency, replicas, bandwidth, database load, support, fees, tax and backup cost before selling. Development administrators can review rates, reserve and plan event targets, then confirm or roll back a revision. Targets do not grant extra storage or impose deletion. Require explicit opt-in and a separate approved Stripe price before an add-on can be sold.

## Hardware acceptance

No device model is certified. Use owned devices, a private test scene without bystanders, isolated LAN, updated firmware, unique passwords and UTC clocks. Record model, firmware, codec, measured bitrate, timestamps and test results without credentials.

|Candidate|Connection and first check|Limit|
|---|---|---|
|USB UVC camera or phone|HTTPS browser camera permission, register a test device, choose capture source and record 60 seconds.|Browser must remain active. Check sleep and background behaviour.|
|ONVIF Profile S/T CCTV with documented RTSP|Confirm the exact model on the [ONVIF register](https://www.onvif.org/conformant-products/). Test a read-only substream locally using the manufacturer's supported player.|Needs an isolated outbound gateway for segmented uploads. Never port-forward the camera.|
|Dashcam or bodycam|Use a supported USB webcam mode, manufacturer export or authorised SDK. Preserve original file and checksum before deriving playback copies.|SD-only and locked proprietary cameras may support only manual import. Verify GPS separately.|

Register a disposable device under its test account. Verify denial for other accounts and revoked credentials. Use a test scene with a visible clock and audio tick. Run 30 minutes then 8 hours, with a timed 60-second network loss, a browser restart and a device power interruption. Compare clip sequences, server hash and decoded duration to the source. Record lost intervals, retry counts, storage alerts, playback seeks, GPS drift and recovery latency. Test both an invalid and expired playback grant. Check that holds, export and previously stored footage survive downgrade. Stop on checksum mismatch or missing acknowledgement. Local recovery is limited by available storage and the current 40-clip queue. A destroyed or disconnected camera cannot recover footage it never uploaded.

## Beta 28 • Verify a saved recording before reconnecting

1. Load [Check a recording backup](https://www.kinsesogroups.co.uk/recording-check) in a second tab while online. Leave the capture tab open. Offline use requires the checker to stay loaded.
2. With a disposable test account and a private test scene, interrupt network access and confirm clips remain pending. From Recover pending clips, save a single clip and a group to private storage. Save each displayed ZIP SHA-256 separately before requesting the next file. These unencrypted ZIPs are sensitive.
3. Still offline, select each original ZIP in the checker and paste its own fingerprint. Compare the clip count, UTC times and byte counts with the capture log. Save the JSON report privately. Verify the whole-file SHA-256 independently with Get-FileHash on Windows or shasum -a 256 on macOS.
4. Swap the two fingerprints. Require a mismatch and a disabled report download. Clear the check. Preserve both files. A repacked archive may also fail even if its recording payloads are unchanged.
5. Reconnect and verify each uploaded clip through the signed-in account. Compare downloaded clip SHA-256 values with individual clip entries in the report. Record gaps and retries. Keep local copies until the retention and evidence owner authorises disposal.

Record model, OS, browser, release, counts, elapsed time, interruptions and pass or failure in the private pilot log. Avoid attaching media, fingerprints or access links to public issues. This check compares bytes. Authenticity, chain of custody and confirmed remote storage require separate verification.

## Development camera bridge • Beta 36 follow-up

This optional local adapter takes a real-time MPEG-TS stream from an authorised camera gateway. It does not authenticate directly to a camera. Configure the vendor gateway on a trusted network with a read-only account. Use its secure credential store, disable public access and expose only an authenticated local output or a loopback-only RTSP relay. Never use a camera URL with secrets in a shell command. Confirm rights to record. Use an empty test scene.

1. Use a patched FFmpeg with libvpx, ffprobe, Python 3 and a private local disk supporting hard links. Create a new empty directory outside shared or cloud-synced storage. In a protected preview sign in to a test account, choose Cloud Recording, register and select a dedicated device. Choose Watch RTSP bridge folder and select that directory in desktop Chromium. Start the pipe within 24 seconds.
2. For an already running local gateway on loopback with a video feed at /pilot use this POSIX example from the development repository root. Replace the folder path with the selected directory. The gateway must deliver real-time video. Do not point it at a public endpoint.

```sh
ffmpeg -nostdin -v error -rtsp_transport tcp -i rtsp://127.0.0.1:8554/pilot -map 0:v:0 -an -c:v copy -f mpegts pipe:1 | python3 scripts/camera-bridge.py /private/path/to/pilot --clips 15
```

3. Expect up to 15 silent four-second VP8 WebM derivatives. The filename records local publication time, never a verified camera timestamp. Keep the original independently. The utility checks 60 decoded frames and the 4 MB limit before publishing a completed name. A short segment stays in .pending. Storage exhaustion, clock changes, incompatible input or disconnection require review. Local publication does not imply cloud confirmation.
4. Keep the page awake, compare Vault counts and playback, inspect pending copies and stop both processes. Use a new folder for each run. Do not delete originals. The browser can stop on a full queue or a gap of 24 seconds. The producer is independently bounded, and cannot observe browser backpressure. Inspect the folder for any segments created after the browser stopped. No automatic import of old files. No claim of continuous background capture, timestamp integrity or universal camera support.

Local checks use `python3 tests/camera-bridge.py` and `BRIDGE_ONLY=yes python3 tests/local-auth.py` with the [disposable cluster](OPERATIONAL-TESTS.md). The latter injects a simulated picker and supplies the real encoded files out of order. Physical RTSP, operating system picker permissions, native hardware playback, thermal behaviour and longer runs remain open.

## Private R2 rehearsal • development only

The standalone [adapter](../tools/private-media/storage.mjs) and [synthetic verification command](../tools/private-media/verify.mjs) do not switch the live recorder, run on public routes or copy customer data. Keep the pilot database authoritative. Local checks use an in-memory substitute for R2, real AES-256-GCM and signed requests. They cannot establish Cloudflare compatibility, access policy or jurisdiction.

1. Run Node 24 in tools/private-media. Run `npm ci --ignore-scripts`, `npm test` and `npm audit`. These tests do not send media. No credentials needed.
2. Stop until the owner approves a private staging region, cost and retention. In the [Cloudflare dashboard](https://dash.cloudflare.com/) choose the staging account, R2 Object Storage and Create bucket. Use the existing empty private `kinseso-development` bucket with `R2_PILOT_BUCKET=kinseso-development` for the pinned synthetic sample only. The original `kinseso-preview-evidence` staging target remains the default for existing runners. Disable public r2.dev, custom domains, website access and public worker routes. No production account. This version targets Cloudflare's default S3 endpoint only. Do not change jurisdiction to fit a test.
3. Have an administrator verify settings, restrict tokens to that one empty staging bucket and create separate Object Read & Write and Object Read Only credentials. Inject R2_PILOT_ACCOUNT, R2_PILOT_WRITE_ID, R2_PILOT_WRITE_SECRET, R2_PILOT_READ_ID and R2_PILOT_READ_SECRET through an isolated runner's secret manager. Generate a separate random 32-byte encryption root and store its 64 lowercase hexadecimal characters as R2_PILOT_MASTER_HEX. Keep an encrypted recovery copy under separate access control. Never commit or log values.
4. Only after approval set KINSESO_R2_PROBE to approved-synthetic-only for one invocation of `node verify.mjs --synthetic-preview`. No automatic retries. One invocation attempts at most two conditional writes and three reads of a fixed synthetic sample. A successful run leaves one 20,551-byte encrypted object with a keyed name. No deletion operation. Confirm private access independently and revoke temporary credentials after the test.
5. A timeout may mean the first write succeeded. Keep the same master key and confirm object state before retrying. An existing object is accepted only after decryption and digest verification. A mismatch, failed condition or unavailable restore blocks promotion. Where R2 refuses conditional creation, do not remove the condition.
6. Before any customer integration require a durable job queue outside the database lock, authenticated server-derived ownership, independent reader deployment, spend and storage limits, key escrow and rotation, restoration from a separate environment, deletion and legal-hold rules, access audit and multi-tenant tests. Revisit provider rates before deciding. No live bucket or customer write is assumed.

### GitHub development verification

The review request is a development-only push modifying .github/workflows/r2-pilot.yml with a commit title beginning “Request private R2 verification”. Review the exact commit and the approval environment before approving. Only approve for an isolated empty private development bucket in an acceptable region, with no public endpoint, custom domain or public worker route, and two distinct bucket-scoped keys. Confirm the permitted charge and retention window. A successful check leaves one encrypted synthetic fixture for manual cleanup. No automatic retries. Check the object before any follow-up after an interruption. Remove the temporary credentials after testing. No provider credentials belong in logs or project files.
