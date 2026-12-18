# TrustCloud file backup

## Try the pilot

Use a synthetic clip you have permission to store. Keep the original. Video files can include voices and location information.

1. Open **TrustCloud → Evidence Vault → Back up recordings** at /trust/app/evidence#import.
2. Stop recording and turn off the camera before removing its card. Use a reader, a USB drive or a file exported to your phone. On iPhone, export a sample from the camera app to Files, return to an internet connection and choose **Phone or computer**.
3. Confirm permission and use **Choose videos** and **Back up selected videos**. To automate this on a supported desktop browser, choose **Choose folder and start** instead. Use a dedicated sample folder. Chrome and Edge provide the folder picker on supported desktops.
4. Leave that folder connected and the Vault awake. A file must keep the same size and modification date for two consecutive checks, typically at least 12 seconds. The default is **Selected folder only**. To cover cameras that use separate front, left and right folders, choose **Include subfolders** before starting. Use a dedicated sample directory. The watcher includes new folders up to four levels down and supports up to 1,000 entries across the selection. It skips dot-prefixed directories, $RECYCLE.BIN and System Volume Information. Check skipped or unreadable items before disconnecting. Relative paths help distinguish identical filenames locally and are never sent to the Vault. The scope resets when watching stops. Browser throttling, sleep and slow transfers can delay a check. Stop the watcher before ejecting the drive. Select the folder again after closing or reloading the page.
5. Wait for **Verified** and check the expiry date. If a connection drops, the page retries transient errors. If you leave, select unfinished files again to resume where possible. Verify a download before relying on it. The watcher never deletes card files or changes recorder settings.
6. Label the camera view next to each recording. In the recording library, filter by source type, date or camera view. Select two clips and choose **Compare two views**. The players start at the beginning of each clip. Camera clocks may differ.
7. Select up to eight recordings, with the main clip first. Give the incident a title and create the case. Mark important frames and save notes before exporting. Keep the ZIP fingerprint separately. Use /recording-check to check a ZIP or encrypted backup on your device.

## Limits

- The pilot accepts sample videos only. Each import and the combined recordings in a case may be up to 16,000,000 bytes. Standard live clips remain limited to 4,000,000 bytes. Account and shared storage limits apply. Keep a separate copy of large originals. If needed, export a shorter test sample separately.
- Standard pilot access lasts seven days. Use **Keep** to extend access. Creating a case alone does not extend retention.
- Imports support selected MP4, MOV, M4V, AVI, WebM, MKV, TS, MTS and M2TS containers. Playback depends on the codec and browser. Single-video-track Motion JPEG AVI recordings have a silent preview with frame stepping. The download retains all original bytes, including any audio.
- Imported dates are file modification times, which can change during export. Labels are supplied by the user. Byte verification establishes file integrity. It cannot prove what happened or when.
- A disconnected card-only camera cannot transmit footage. Automatic folder backup needs an online host and an open, awake page. Importing files does not pair a live camera or establish remote monitoring, parking alerts or direct control.

## Verification

Run npm run build with Node 24. On the production branch, the browser test needs ffmpeg, Chromium, Python Playwright and the disposable local PostgreSQL setup in tests/local-auth.py. Set FILE_BACKUP_ONLY=yes and TRUSTCLOUD_DISPOSABLE_POSTGRES=yes to run the import scenario against that isolated setup. It generates synthetic video, simulates directory permission, interrupts an upload and compares the downloads with their source bytes. The production release checker uses public read-only requests.

The next hardware check needs a harmless sample exported from a physical camera. Record its extension, size and whether the preview and downloaded copy match expectations. Do not publish network credentials or private footage.
