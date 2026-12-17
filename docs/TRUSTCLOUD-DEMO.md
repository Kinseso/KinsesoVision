# TrustCloud camera demo

## A short presentation

1. Show the cabin view at `/trust/demo`. A driver loses access to a dashcam. The viewer needs to know which clips reached storage in time.
2. Select **The replay** and press Play. The screen recording shows SecureStream and the vault running in a local test. The operator stopped recording before opening the vault.
3. Choose **The case**. This separate rehearsal starts with a copy of the fictional WebM in a browser queue. Watch the operator recover that clip, record a decision and export the case.
4. Select **Save training ZIP**, then **Check the training ZIP**. Select the downloaded file. The checker compares it with the published training fingerprint and checks both the recording and the case notes. It does this locally. Keep real evidence private and retain the original fingerprint separately.
5. Follow **Open the recovery test** to `/founder#pilot`. Choose **Dashcam simulation**, save the test clip and reload. The browser can check the queued file and reject a copy with a changed byte. Download the ZIP and test report, then clear the test clip. The local test never uploads the footage.
6. Ask a fleet manager how they recover clips today, where delays occur and what evidence they would need before a vehicle trial.

## Try the practice case

Open `/trust/demo#practice` or follow **Try a practice case** from the film. Mark the window breaking, add a short observation and choose a priority and decision. The player accepts up to ten distinct timestamps. Select a timestamp to return to the scene. Practice edits stay in the current tab. Use fictional details only.

**Download practice ZIP** retrieves the published WebM and checks the bytes against the pinned sample fingerprint. The ZIP contains the original staged WebM, your practice review with its timeline and a manifest. It is unencrypted. Save the displayed ZIP fingerprint separately, then use **Check my practice ZIP**. The published training ZIP has a different fingerprint from your personalised copy.

## Review a private incident

1. Sign in to a pilot account. Open **Evidence Vault** and choose **Create case from clip**. Check the camera and time, give the incident a name and select **Create incident**. For an unlinked case, save any notes first, then select a verified recording and **Attach recording**.
2. Select **Review clip**, pause or seek to a frame, choose **Mark this moment**, and enter a short observation. Choose **Save notes** or a decision to save all edits. The case list searches recent titles, IDs, notes, marked moments and reviewer labels.
3. For the full archive, choose **Download case and recording**. Keep its fingerprint separately. A linked recording cannot be replaced. Adding one to a closed case reopens review. Linking a clip does not extend retention. If it expires or is deleted, keep the saved notes and use a backup you already downloaded.
4. **Print or save PDF** and **Export case** use the displayed saved revision. A ZIP download checks the revision against the server before fetching the recording. A reviewer label never grants access to a second person.

## Play a case timeline

Open **Play a three-clip case timeline** in the practice section or go to `/recording-check#timeline`. The checker downloads a small staged example and compares the ZIP with a fingerprint shipped with the page. Choose **Play in order** or select a marked moment to pause on that frame. These are three excerpts from one fictional film. Times are illustrative.

1. In a private incident with a main recording, save any edits. Open **Add or manage supporting clips**. Choose clips from the recent Vault list or select the closest available recordings before and after the main clip from that camera.
2. Check camera names and timestamps before choosing **Save timeline**. The limit is eight clips totalling 16 MB, including the main recording. Saving a change reopens the review. It does not extend storage. Unlinking leaves the original in the Vault until it expires. The main clip stays linked.
3. **Play in order** follows camera capture times and skips gaps. Clocks may differ. Save up to ten marked moments across the case. Remove and save any marks on a clip before unlinking it.
4. Choose **Download case and all clips** before any recording expires. This creates one unencrypted ZIP containing the original WebM files, the saved case and a checksum manifest. A missing recording stops the export. Store the ZIP privately and save its displayed SHA-256 fingerprint separately.
5. Load `/recording-check`, choose the ZIP and enter the saved fingerprint to play a matching timeline on the device. You can go offline once the checker page has loaded. Playback requires a compatible WebM browser. The check cannot establish who captured the footage or whether the camera clock was correct.

### Estimate the time between clips

The player starts with **Previous duration unknown**. As a recording loads or reaches its end, the browser can compare the next capture time with the previous start time plus its measured duration. A difference under 250 milliseconds is shown within that tolerance. Larger changes show an estimated gap or overlap between that pair of clips. The labels depend on metadata and camera clocks. They cannot establish lost footage, uninterrupted recording or whether another camera covered the same interval.

## Protect and restore a backup

1. Save the review, then choose **Create an encrypted copy** under **Saved files** in Incidents. You can also protect an existing ZIP after it passes the recording checker. Practise on the three-clip sample with fictional content.
2. Use a fresh passphrase of 12 to 256 characters. Choose several unrelated words and keep it in a password manager. Choose **Download encrypted backup**. This saves a .ktc file. Any existing plain ZIP, PDF or data download remains unencrypted.
3. Keep the original ZIP fingerprint separately. If a recipient needs the file, give them the fingerprint through a trusted channel and send the passphrase separately from the file. Anyone with both the file and passphrase can recover its contents. Kinseso cannot recover a lost passphrase or revoke a downloaded copy.
4. On the recipient’s device, open `/recording-check`. Once loaded, the checker can run offline. Choose the .ktc file, enter its passphrase and select **Unlock and check**. A wrong passphrase or damaged encrypted file releases no recordings. The checker validates the decrypted ZIP and compares it with the supplied fingerprint.
5. Enter the separately saved fingerprint for case playback or to **Restore the original ZIP**. Saving a restored ZIP creates an unencrypted file. **Lock case** or **Lock file** removes the decrypted review from the player. **Clear check** also clears the file selection and fingerprint. Neither control erases downloads from the device.

The KTC1 format wraps the original ZIP. Bytes 0–3 are the ASCII signature KTC1. Bytes 4–19 hold a fresh salt. Bytes 20–31 hold a fresh nonce. PBKDF2 with SHA-256 and 600,000 iterations derives a 256-bit key from the exact UTF-8 passphrase. AES-GCM authenticates the full header as additional data and encrypts the ZIP with a 16-byte tag appended. No account password, key or case identifiers are included in the header. This is a pilot format. An independent security review and physical camera tests remain outstanding.

## What was measured

The dashcam scene is fictional. The actor, movement and glass were rendered for the film against an AI-generated car interior. The camera illustrations do not represent hardware tested or sold by Kinseso.

A Chromium virtual camera supplied the scene to the development build with a disposable database. This run saved three segments. Each owner playback response had the SHA-256 digest stored for its segment. A separate account could not request playback links. The replay film is an edited screen recording of that test. The operator stopped the stream manually. The camera disconnection inside the input video is simulated.

A matching checksum establishes byte integrity only. A local pending segment can still be lost with the device. No physical camera, unattended parking operation, real theft or production cloud recovery was tested in this demonstration.

## Repeating the public checks locally

Run `npm run build`, then `python tests/trustcloud-media.py` and `python tests/founder-browser.py` from the repository root with Chromium and Playwright installed. Both default to local servers. The media check covers mobile and desktop navigation, captions, MP4 downloads, practice timestamps, ZIP checks, clearing edits, the four-step upload illustration and screen widths. The founder check covers offline WebM playback, ZIP bytes, reload, clearing and local report export. Fixture sizes and hashes are pinned in `trust/lib/demo-clips.ts`. A browser without WebM support can preview the MP4 while online.

## Private rehearsal

In a disposable local setup, follow the PostgreSQL prerequisites in `tests/local-auth.py` and run `TRUSTCLOUD_DISPOSABLE_POSTGRES=yes QUEUE_ONLY=yes python tests/local-auth.py`. The script creates test accounts and a new temporary database. The queue test covers backup, interrupted responses, playback and recovery from a revoked camera. The case test opens the same saved review in two tabs and checks that a stale decision cannot replace newer work. It checks single and multi-clip exports, missing footage, edits to the case file and offline playback with a separate ZIP fingerprint.

The dashboard checks local queue counts for this account’s listed cameras in this browser. It cannot retrieve a queue on a lost device. A revoked camera offers a local backup only. The expiry reminder covers clips in the current vault listing. Reviewer labels are descriptive. They do not create staff permissions. Each case keeps its last 30 changes, and its unencrypted ZIP contains the saved review, original WebM and checksum manifest.

## Next vehicle trial

Use a permitted test setup in a parked vehicle with a compatible camera, a consenting participant and a harmless staged movement. Record the power source and software versions. Keep the browser active and log segment times. Interrupt connectivity, restore it, reconcile expected segments against vault playback, and report gaps or duplicates. Repeat on a second device before making recovery claims.
