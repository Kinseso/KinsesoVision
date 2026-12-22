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

## Back up with the browser closed

1. On a trusted computer, sign in at [Evidence Vault](https://www.kinsesogroups.co.uk/trust/app/evidence#import) and expand **Back up with the browser closed**. This option connects only to the main website. Use the regular file picker for phones.
2. If you have the Windows x64 pilot ZIP, use **Extract All**, keep the **_internal** folder alongside **TrustCloud-Backup.exe**, then launch the app. This build is unsigned. Follow your computer’s security policy. The ZIP already contains the required runtime. For the source version, download the Python helper directly from the Vault. You need Python 3.10 or later with Tk. On Windows, open the downloaded file with Python. On macOS or Linux, you can run `python3 TrustCloud-Backup.py` from its download folder. No extra Python packages are required.
3. In the helper, click **Choose folder** and select a dedicated sample folder. Only include subfolders if all of those clips should also be uploaded. Keep the card connected. The helper skips files over 16,000,000 bytes, unsupported containers and links. A change to the selected folder identity stops the scan. Choose **Check folder** for a local preview without a pairing code. It checks recording headers and sizes. **Ready to try** means the sample passed these local checks. Nothing has uploaded yet.
4. In the Vault, confirm permission for existing and future samples, including audio. Choose **Create pairing code**, then **Copy code**. Paste your own code only into your own helper. Never share it. Confirm permission in the helper and select **Start backup**. If you lost the code, cancel it in the Vault and start again.
5. Keep the helper open and computer awake and online. The browser can close. Signing out of the browser leaves the helper running. The first scan waits for a second matching file check. The helper retries interrupted transfers and counts verified file matches, including duplicates. Under **Folder activity**, **Saved now** means the server verified the upload. **Already in Vault** means a verified copy was found. The last 1,000 file paths and their latest results are visible only on this computer. Select a row to check the relative path. Two identical files use one verified copy in the Vault. Review the list and check expiry dates before relying on a copy.
6. Use **Stop and disconnect** before ejecting a drive. To stop uploads from elsewhere, sign in, expand the same panel, and choose **Disconnect computer**. Check this if the computer went offline or the helper crashed. Keep the originals.

One account can have one active helper. A pairing code is valid for ten minutes and can be exchanged once. The helper holds its upload credential in memory for up to 24 hours. The service checks the credential, account and recording access with each upload request. The helper sends the recording itself, its modification time, size, file type and checksum. It does not send the local folder or filename. Embedded video metadata and audio are preserved.

## Limits

- The pilot accepts sample videos only. Each import and the combined recordings in a case may be up to 16,000,000 bytes. Standard live clips remain limited to 4,000,000 bytes. Account and shared storage limits apply. Keep a separate copy of large originals. If needed, export a shorter test sample separately.
- Standard pilot access lasts seven days. Use **Keep** to extend access. Creating a case alone does not extend retention.
- Imports support selected MP4, MOV, M4V, AVI, WebM, MKV, TS, MTS and M2TS containers. Playback depends on the codec and browser. Single-video-track Motion JPEG AVI recordings have a silent preview with frame stepping. The download retains all original bytes, including any audio.
- Imported dates are file modification times, which can change during export. Labels are supplied by the user. Byte verification establishes file integrity. It cannot prove what happened or when.
- A disconnected card-only camera cannot transmit footage. Automatic backup needs an awake, online computer with either the Vault page or the desktop helper running. Importing files does not pair a live camera or establish remote monitoring, parking alerts or direct control.

## Verification

Run npm run build with Node 24. On the production branch, the browser test needs ffmpeg, Chromium, Python Playwright and the disposable local PostgreSQL setup in tests/local-auth.py. Set FILE_BACKUP_ONLY=yes and TRUSTCLOUD_DISPOSABLE_POSTGRES=yes to run the import scenario against that isolated setup. It generates synthetic video, simulates directory permission, interrupts an upload and compares the downloads with their source bytes. The production release checker uses public read-only requests.

Run the desktop acceptance test with `TRUSTCLOUD_DISPOSABLE_POSTGRES=yes python tests/desktop-backup.py` using the same isolated setup. On the production branch, also set `QA_PUBLIC_PILOT=yes` to exercise the pilot allowance. All uploads in this test go to a disposable local Vault. It checks mobile layout, account isolation, a browser-free transfer, interruption, resumption, duplicates, unsupported files, original bytes and revocation.

Use `python tests/desktop-helper.py` on a desktop with Tk, or run it under Xvfb on Linux. This uses only synthetic files and a simulated server. It checks the interface, file identity, skipped uploads, retries and duplicates.

The next hardware check needs a harmless sample exported from a physical camera. Record its extension, size and whether the preview and downloaded copy match expectations. Do not publish network credentials or private footage.
