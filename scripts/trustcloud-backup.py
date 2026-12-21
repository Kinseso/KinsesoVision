"""TrustCloud desktop backup pilot. Python 3.10+ with Tk, no pip packages."""
import hashlib
import http.client
import json
import math
import os
from pathlib import Path
import queue
import re
import stat
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = "https://www.kinsesogroups.co.uk/api/v1/desktop-backup"
LIMIT, PART, PERIOD = 16_000_000, 4_000_000, 12
FORMATS = {".mp4", ".m4v", ".mov", ".avi", ".webm", ".mkv", ".mts", ".m2ts", ".ts"}


class Stop(Exception):
    """The owner needs to take action."""


class Retry(Exception):
    """Connection interrupted. Recheck the file and resume from the Vault."""


class Unsupported(Exception):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(key, action, data=None, **params):
    raw = isinstance(data, bytes)
    body = data if raw else json.dumps(data or {}).encode()
    url = ENDPOINT + "?" + urllib.parse.urlencode(dict(action=action, **params))
    req = urllib.request.Request(url, body, method="PUT" if raw else "POST", headers={
        "Authorization": "Bearer " + key,
        "Content-Type": "application/octet-stream" if raw else "application/json"
    })
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=30) as pending:
            result = json.loads(pending.read(4096))
            if not isinstance(result, dict):
                raise Stop("Unexpected reply. Check the Vault.")
            return result
    except urllib.error.HTTPError as err:
        err.close()
        if err.code in (408, 429) or err.code >= 500:
            raise Retry() from None
        if err.code in (401, 403):
            raise Stop("Connection ended. Check your Vault and pair again.") from None
        if err.code == 409:
            raise Stop("Backup not confirmed. Check storage and the original file.") from None
        if err.code == 400 and action == "bytes" and params.get("part") == 0:
            raise Unsupported() from None
        raise Stop("Upload declined. Check the Vault before trying again.") from None
    except (OSError, http.client.HTTPException, ValueError):
        raise Retry() from None


def version(info):
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def linked(info):
    return stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT


def root_id(folder):
    info = folder.lstat()
    if not stat.S_ISDIR(info.st_mode) or linked(info) or folder.parent == folder:
        raise Stop("Choose a dedicated folder, not a drive root or link.")
    return info.st_dev, info.st_ino


def scan(folder, nested, root):
    if root != root_id(folder):
        raise Stop("The folder changed. Reconnect the original card and start again.")
    files = {}
    count = large = skipped = 0

    def visit(path, depth):
        nonlocal count, large, skipped
        with os.scandir(path) as entries:
            for item in entries:
                count += 1
                if count > 1000:
                    raise Stop("Choose a folder with at most 1,000 entries.")
                if item.name.startswith(".") or item.name.lower() in ("$recycle.bin", "system volume information"):
                    continue
                try:
                    # On Windows DirEntry.stat can zero the file and volume IDs.
                    info = Path(item.path).lstat()
                    if linked(info) or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_HIDDEN or info.st_dev != root[0]:
                        skipped += 1
                    elif stat.S_ISDIR(info.st_mode):
                        if nested and depth < 4:
                            visit(Path(item.path), depth + 1)
                        else:
                            skipped += 1
                    elif stat.S_ISREG(info.st_mode) and Path(item.name).suffix.lower() in FORMATS:
                        if info.st_size > LIMIT:
                            large += 1
                        elif info.st_nlink > 1 or info.st_size < 32:
                            skipped += 1
                        else:
                            files[Path(item.path)] = version(info)
                except OSError:
                    skipped += 1
    visit(folder, 0)
    return files, large, skipped


def snapshot(path, expected, folder, root):
    # Never follow a link or read a replacement card as the selected source.
    if (root_id(folder) != root or not path.resolve(strict=True).is_relative_to(folder)
            or linked(path.lstat())):
        raise Stop("The recording source changed. Check the folder.")
    with path.open("rb") as file:
        if version(os.fstat(file.fileno())) != expected:
            return None
        content = file.read(LIMIT + 1)
        if len(content) != expected[2] or version(os.fstat(file.fileno())) != expected:
            return None
        return content


def supported(content, ext):
    # Match the server container checks before sending bytes or metadata.
    if len(content) < 32:
        return False
    if ext == "avi":
        return (content[:4] == b"RIFF" and content[8:16] == b"AVI LIST"
                and content[20:24] == b"hdrl")
    if ext in ("webm", "mkv"):
        kind = b"webm" if ext == "webm" else b"matroska"
        return content[:4] == bytes.fromhex("1a45dfa3") and kind in content[:256]
    if ext in ("ts", "mts", "m2ts"):
        return any(len(content) > off + stride * 4 and
                   all(content[off + i * stride] == 0x47 for i in range(5))
                   for off, stride in ((0, 188), (4, 192)))
    box = int.from_bytes(content[:4], "big")
    if not 8 <= box <= min(PART, len(content)):
        return False
    if content[4:8] == b"ftyp" and box >= 16:
        return bool(re.fullmatch(b"isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|qt  |dash|3gp[4-9]|XAVC|F4V |[ch]vc1", content[8:12]))
    return ext == "mov" and content[4:8] in (b"wide", b"moov", b"mdat", b"free")


def upload(key, content, ext, capture, stop):
    if not supported(content, ext) or capture <= 0:
        raise Unsupported()
    digest = hashlib.sha256(content).hexdigest()
    result = request(key, "init", dict(ext=ext, bytes=len(content), capture=capture, sha256=digest))
    uid = result.get("id")
    if not uid or result.get("bytes") != len(content) or result.get("sha256") != digest:
        raise Stop("File check failed. Keep your original.")
    if result.get("status") == "Pending":
        for part in range(result["parts"], math.ceil(len(content) / PART)):
            if stop.is_set():
                return False
            request(key, "bytes", content[part * PART:(part + 1) * PART], id=uid, part=part)
        if stop.is_set():
            return False
        result = request(key, "complete", id=uid)
    if (result.get("status") != "Verified" or result.get("id") != uid or not result.get("verified")
            or result.get("bytes") != len(content) or result.get("sha256") != digest
            or result.get("until", 0) <= time.time() * 1000):
        raise Stop("No verified copy. Keep the original and check your Vault.")
    return True


def watch(folder, nested, code, stop, report):
    folder = Path(folder).absolute()
    root = root_id(folder)
    if not re.fullmatch(r"pair\.\d{13}\.[\w-]{24}\.[\w-]{24}", code, re.ASCII):
        raise Stop("Paste the complete pairing code from your own Vault.")
    try:
        session = request(code, "connect")
    except Retry:
        raise Stop("Pairing interrupted. Check the connection in your Vault.") from None
    key, expires = session["key"], session["expires"] / 1000
    previous, saved, rejected = {}, {}, {}
    verified = 0
    check = time.monotonic() + 90
    retry = PERIOD
    try:
        while not stop.is_set():
            if time.time() >= expires:
                raise Stop("Connection expired. Create another code in your Vault.")
            try:
                if time.monotonic() >= check:
                    request(key, "check")
                    check = time.monotonic() + 90
                files, large, skipped = scan(folder, nested, root)
                saved = {p: v for p, v in saved.items() if files.get(p) == v}
                rejected = {p: v for p, v in rejected.items() if files.get(p) == v}
                settling = 0
                for path, stamp in files.items():
                    if stop.is_set():
                        break
                    if stamp in (saved.get(path), rejected.get(path)):
                        continue
                    if previous.get(path) != stamp:
                        settling += 1
                        continue
                    try:
                        content = snapshot(path, stamp, folder, root)
                        if content is None:
                            settling += 1
                            continue
                        if stop.is_set():
                            break
                        report("Backing up a recording…  •  %d verified" % verified)
                        if upload(key, content, path.suffix[1:].lower(), stamp[3] // 1_000_000, stop):
                            verified += 1
                            saved[path] = stamp
                    except Unsupported:
                        rejected[path] = stamp
                    except OSError:
                        skipped += 1
                previous = files
                retry = PERIOD
                report("Watching  •  %d verified  •  %d settling\n%d over 16 MB  •  %d skipped  •  %d unsupported\nConnected until %s" %
                       (verified, settling, large, skipped, len(rejected), time.strftime("%d %b %H:%M", time.localtime(expires))))
                stop.wait(PERIOD)
            except Retry:
                report("Upload unconfirmed. Retrying in %d seconds.\nKeep the card connected." % retry)
                stop.wait(retry)
                retry = min(120, retry * 2)
    finally:
        try:
            request(key, "stop")
        except (Stop, Retry):
            if stop.is_set():
                raise Stop("Watching stopped. Disconnect this computer in your Vault if still listed.") from None
            report("Check the Vault and disconnect this computer if still listed.")


def main():
    import tkinter as tk
    from tkinter import filedialog, font, ttk
    ui = tk.Tk()
    ui.title("TrustCloud • Back up recordings")
    ui.configure(background="#f2faf9")
    ui.minsize(480, 480)
    wrap = tk.Frame(ui, bg="#f2faf9", padx=26, pady=24)
    wrap.pack(fill="both", expand=True)
    family = font.nametofont("TkDefaultFont").actual("family")
    style = ttk.Style()
    style.theme_use("clam")
    style.configure("TButton", padding=9, font=(family, 10, "bold"), background="#006961", foreground="white")
    style.map("TButton", background=[("disabled", "#dfe9e8"), ("active", "#00514c")], foreground=[("disabled", "#556b6d")])
    style.configure("TCheckbutton", background="#f2faf9", foreground="#183846")
    def title(text, size=11, bold=False):
        w = tk.Label(wrap, text=text, bg="#f2faf9", fg="#143948", font=(family, size, "bold" if bold else "normal"),
                     wraplength=455, anchor="w", justify="left")
        w.pack(fill="x", pady=5)
        return w
    title("TrustCloud   /   Desktop backup", 16, True)
    title("Keep the helper open and this computer awake and online. You can close your browser. Choose a folder containing only sample recordings you have permission to store.")
    folder = tk.StringVar()
    label = title("No folder selected", 10)
    def choose():
        agree.set(False)
        folder.set(filedialog.askdirectory(mustexist=True, title="Choose a dedicated recordings folder"))
        label.config(text=folder.get() or "No folder selected")
    picker = ttk.Button(wrap, text="Choose recordings folder", command=choose)
    picker.pack(fill="x", pady=5)
    nested, agree = tk.BooleanVar(), tk.BooleanVar()
    sub = ttk.Checkbutton(wrap, text="Include subfolders, up to four levels", variable=nested)
    sub.pack(anchor="w", pady=5)
    title("Paste the code from your own Evidence Vault", 10, True)
    code = ttk.Entry(wrap, width=46, show="•", exportselection=False)
    code.pack(fill="x", ipady=4)
    consent = ttk.Checkbutton(wrap, text="Back up existing and new videos, including audio", variable=agree)
    consent.pack(anchor="w", pady=10)
    inbox = queue.Queue()
    stop = threading.Event()
    running = closing = False
    def worker(folder, nested, pairing):
        try:
            watch(folder, nested, pairing, stop, inbox.put)
            inbox.put("Watching stopped. Keep your originals.")
        except Stop as err:
            inbox.put(str(err))
        except OSError:
            inbox.put("Cannot read the selected folder. Check the card and start again.")
        except Exception:
            inbox.put("Stopped. Check the connection and confirmed copies in your Vault.")
        finally:
            inbox.put(None)
    def toggle():
        nonlocal running
        if running:
            stop.set()
            button.config(state="disabled")
            status.config(text="Stopping…")
            return
        if not folder.get() or not code.get().strip() or not agree.get():
            status.config(text="Choose a folder, paste your code and confirm permission.")
            return
        values = (folder.get(), nested.get(), code.get().strip())
        code.delete(0, "end")
        stop.clear()
        running = True
        for item in (picker, sub, code, consent):
            item.config(state="disabled")
        status.config(text="Connecting to your Vault…")
        button.config(text="Stop and disconnect")
        threading.Thread(target=worker, args=values, daemon=True).start()
    button = ttk.Button(wrap, text="Start backup", command=toggle)
    button.pack(fill="x", pady=6)
    status = title("Up to 16 MB per file. Keep your originals.", 10)
    status.config(height=4)
    def close():
        nonlocal closing
        if running:
            closing = True
            toggle()
        else:
            ui.destroy()
    def poll():
        nonlocal running
        while not inbox.empty():
            value = inbox.get()
            if value is not None:
                status.config(text=value)
                continue
            if closing:
                ui.destroy()
                return
            running = False
            for item in (picker, sub, code, consent, button):
                item.config(state="normal")
            agree.set(False)
            button.config(text="Start backup")
        ui.after(150, poll)
    ui.protocol("WM_DELETE_WINDOW", close)
    poll()
    ui.mainloop()


if __name__ == "__main__":
    main()
