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


def source(folder):
    # Windows can supply a short (8.3) temp path or expand it to a long name
    # during resolve(). Compare like paths and retain the original disk identity.
    selected = Path(folder).absolute()
    root = root_id(selected)
    canonical = selected.resolve(strict=True)
    if root_id(canonical) != root:
        raise Stop("The folder changed. Choose it again.")
    return canonical, root


def scan(folder, nested, root, detail=None):
    if root != root_id(folder):
        raise Stop("The folder changed. Reconnect the original card and start again.")
    def warning(item, reason):
        if detail and Path(item.name).suffix.lower() in FORMATS:
            detail(str(Path(item.path).relative_to(folder)), reason)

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
                        warning(item, "Skipped")
                    elif stat.S_ISDIR(info.st_mode):
                        if nested and depth < 4:
                            visit(Path(item.path), depth + 1)
                        else:
                            skipped += 1
                    elif stat.S_ISREG(info.st_mode) and Path(item.name).suffix.lower() in FORMATS:
                        if info.st_size > LIMIT:
                            large += 1
                            warning(item, "Over 16 MB")
                        elif info.st_nlink > 1 or info.st_size < 32:
                            skipped += 1
                            warning(item, "Link or too short")
                        else:
                            files[Path(item.path)] = version(info)
                except OSError:
                    skipped += 1
                    warning(item, "Cannot read")
    visit(folder, 0)
    return files, large, skipped


def snapshot(path, expected, folder, root, header=False):
    # Never follow a link or read a replacement card as the selected source.
    if (root_id(folder) != root or not path.resolve(strict=True).is_relative_to(folder)
            or linked(path.lstat())):
        raise Stop("The recording source changed. Check the folder.")
    def unchanged(file):
        # Windows path and open-handle queries can disagree on the meaning of
        # ctime. Check it path-to-path, and compare device, file ID, size and
        # last write time against the open handle on both sides of the read.
        info = path.lstat()
        handle = version(os.fstat(file.fileno()))
        return (not linked(info) and version(info) == expected and
                (handle[:4] == expected[:4] if os.name == "nt" else handle == expected))

    with path.open("rb") as file:
        if not unchanged(file):
            return None
        size = min(1024, expected[2]) if header else expected[2]
        content = file.read(size)
        if len(content) != size or not unchanged(file):
            return None
        return content


def supported(content, ext, size=None):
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
    if not 8 <= box <= min(PART, size or len(content)):
        return False
    if content[4:8] == b"ftyp" and box >= 16:
        return bool(re.fullmatch(b"isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|qt  |dash|3gp[4-9]|XAVC|F4V |[ch]vc1", content[8:12]))
    return ext == "mov" and content[4:8] in (b"wide", b"moov", b"mdat", b"free")


def check_folder(folder, nested, stop, report, detail):
    """Local preflight. A matching header alone does not establish a safe copy."""
    folder, root = source(folder)
    files, large, skipped = scan(folder, nested, root, detail)
    ready = unreadable = 0
    for path, stamp in files.items():
        if stop.is_set():
            return
        try:
            header = snapshot(path, stamp, folder, root, header=True)
            if header is None:
                state = "File changing"
            elif stamp[3] < 1_000_000:
                state = "Missing date"
            elif supported(header, path.suffix[1:].lower(), stamp[2]):
                state = "Ready to try"
                ready += 1
            else:
                state = "Unsupported"
        except OSError:
            state = "Cannot read"
        if state != "Ready to try":
            unreadable += 1
        detail(str(path.relative_to(folder)), state)
    report("Local check only. Nothing uploaded.\n%d ready to try  •  %d over 16 MB  •  %d skipped" %
           (ready, large, skipped + unreadable))


def upload(key, content, ext, capture, stop, progress):
    if not supported(content, ext) or capture <= 0:
        raise Unsupported()
    digest = hashlib.sha256(content).hexdigest()
    result = request(key, "init", dict(ext=ext, bytes=len(content), capture=capture, sha256=digest))
    uid = result.get("id")
    if not uid or result.get("bytes") != len(content) or result.get("sha256") != digest:
        raise Stop("File check failed. Keep your original.")
    existing = result.get("status") == "Verified"
    if result.get("status") == "Pending":
        total = math.ceil(len(content) / PART)
        for part in range(result["parts"], total):
            if stop.is_set():
                return False
            progress("Part %d of %d" % (part + 1, total))
            request(key, "bytes", content[part * PART:(part + 1) * PART], id=uid, part=part)
        if stop.is_set():
            return False
        progress("Verifying")
        result = request(key, "complete", id=uid)
    if (result.get("status") != "Verified" or result.get("id") != uid or not result.get("verified")
            or result.get("bytes") != len(content) or result.get("sha256") != digest
            or result.get("until", 0) <= time.time() * 1000):
        raise Stop("No verified copy. Keep the original and check your Vault.")
    return "Already in Vault" if existing else "Saved now"


def watch(folder, nested, code, stop, report, detail=lambda name, state: None):
    folder, root = source(folder)
    if not re.fullmatch(r"pair\.\d{13}\.[\w-]{24}\.[\w-]{24}", code, re.ASCII):
        raise Stop("Paste the complete pairing code from your own Vault.")
    try:
        session = request(code, "connect")
    except Retry:
        raise Stop("Pairing interrupted. Check the connection in your Vault.") from None
    key, expires = session["key"], session["expires"] / 1000
    previous, saved, rejected = {}, {}, {}
    verified = existing = 0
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
                files, large, skipped = scan(folder, nested, root, detail)
                saved = {p: v for p, v in saved.items() if files.get(p) == v}
                rejected = {p: v for p, v in rejected.items() if files.get(p) == v}
                settling = 0
                for path, stamp in files.items():
                    if stop.is_set():
                        break
                    if stamp in (saved.get(path), rejected.get(path)):
                        continue
                    name = str(path.relative_to(folder))
                    if previous.get(path) != stamp:
                        detail(name, "Waiting for file")
                        settling += 1
                        continue
                    try:
                        content = snapshot(path, stamp, folder, root)
                        if content is None:
                            detail(name, "File changing")
                            settling += 1
                            continue
                        if stop.is_set():
                            break
                        report("Backing up a recording…  •  %d verified" % verified)
                        detail(name, "Checking Vault")
                        result = upload(key, content, path.suffix[1:].lower(), stamp[3] // 1_000_000,
                                        stop, lambda state: detail(name, state))
                        if result:
                            detail(name, result)
                            existing += int(result == "Already in Vault")
                            verified += 1
                            saved[path] = stamp
                        else:
                            detail(name, "Unconfirmed")
                    except Unsupported:
                        detail(name, "Unsupported")
                        rejected[path] = stamp
                    except OSError:
                        detail(name, "Cannot read")
                        skipped += 1
                    except Retry:
                        detail(name, "Retry pending")
                        raise
                    except Stop:
                        detail(name, "Unconfirmed")
                        raise
                previous = files
                retry = PERIOD
                if stop.is_set():
                    break
                report("Watching until %s  •  %d verified (%d already in Vault)  •  %d settling\n"
                       "%d over 16 MB  •  %d skipped  •  %d unsupported" %
                       (time.strftime("%d %b %H:%M", time.localtime(expires)),
                        verified, existing, settling, large, skipped, len(rejected)))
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
    import webbrowser

    ui = tk.Tk()
    ui.title("TrustCloud • Desktop backup")
    ink, muted, teal, bg = "#122f40", "#476071", "#006b62", "#eef5f5"
    ui.configure(background=bg)
    family = font.nametofont("TkDefaultFont").actual("family")
    regular, bold = (family, 10), (family, 10, "bold")
    style = ttk.Style()
    style.theme_use("clam")
    style.configure("TButton", padding=(11, 8), font=bold, background=teal, foreground="white", borderwidth=0)
    style.map("TButton", background=[("disabled", "#dce8e8"), ("active", "#00514c")],
              foreground=[("disabled", "#526568")])
    style.configure("Soft.TButton", foreground=teal, background="#daf1ee")
    style.map("Soft.TButton", background=[("disabled", "#e9efef"), ("active", "#bee5de")])
    style.configure("TCheckbutton", background="white", foreground=ink, font=regular)
    style.map("TCheckbutton", background=[("active", "#eff7f6")])
    style.configure("Treeview", rowheight=28, font=regular, borderwidth=0, foreground=ink)
    style.configure("Treeview.Heading", font=bold, foreground=ink, background=bg, padding=5)
    style.map("Treeview", background=[("selected", "#d8f4ef")], foreground=[("selected", ink)])

    def label(parent, text, size=10, weight="normal", color=ink, wrap=360):
        return tk.Label(parent, text=text, bg=parent["bg"], fg=color, font=(family, size, weight),
                        justify="left", anchor="w", wraplength=wrap, padx=0, pady=0)

    top = tk.Frame(ui, bg=ink, padx=22, pady=14)
    top.pack(fill="x")
    label(top, "TrustCloud", 16, "bold", "white").pack(side="left")
    label(top, "  /  Desktop backup", 12, "normal", "#a8e2d9").pack(side="left")
    vault = "https://www.kinsesogroups.co.uk/trust/app/evidence#import"
    ttk.Button(top, text="Open Evidence Vault", style="Soft.TButton",
               command=lambda: webbrowser.open(vault)).pack(side="right")
    body = tk.Frame(ui, bg=bg)
    body.pack(fill="both", expand=True, padx=16, pady=14)
    left = tk.Frame(body, bg="white", padx=17, pady=16)
    left.pack(side="left", fill="y")
    right = tk.Frame(body, bg="white", padx=16, pady=16)
    right.pack(side="right", fill="both", expand=True, padx=(14, 0))
    bottom = tk.Frame(ui, bg=bg)
    bottom.pack(fill="x", padx=20, pady=(0, 14))
    status = label(bottom, "Choose a folder to get started. Keep your originals.", 10, "bold", teal, 750)
    status.configure(height=2)
    status.pack(fill="x")

    folder, nested, agree = tk.StringVar(), tk.BooleanVar(), tk.BooleanVar()
    label(left, "1    Choose a source", 12, "bold").pack(fill="x")
    label(left, "Use a dedicated folder of sample videos. Up to 16 MB per recording.", color=muted, wrap=327).pack(fill="x", pady=(5, 8))
    controls = tk.Frame(left, bg="white")
    controls.pack(fill="x")
    picker = ttk.Button(controls, text="Choose folder", command=lambda: choose())
    picker.pack(side="left", fill="x", expand=True)
    inspect = ttk.Button(controls, text="Check folder", style="Soft.TButton", command=lambda: start(True))
    inspect.pack(side="left", fill="x", expand=True, padx=(8, 0))
    path_label = label(left, "No folder selected", color=muted, wrap=330)
    path_label.pack(fill="x", pady=(9, 4))
    sub = ttk.Checkbutton(left, text="Include subfolders (up to four levels)", variable=nested,
                          command=lambda: reset("Folder scope changed. Check again."))
    sub.pack(anchor="w")
    ttk.Separator(left).pack(fill="x", pady=15)
    label(left, "2    Pair this computer", 12, "bold").pack(fill="x")
    label(left, "Paste a code from your own Evidence Vault.", color=muted).pack(fill="x", pady=(5, 7))
    code = ttk.Entry(left, show="•", exportselection=False, font=regular)
    code.pack(fill="x", ipady=5)
    consent = ttk.Checkbutton(left, text="Back up existing and new videos with audio", variable=agree)
    consent.pack(anchor="w", pady=10)
    button = ttk.Button(left, text="Start backup", command=lambda: start(False))
    button.pack(fill="x")
    label(left, "Leave this helper open and your computer awake and online. You can close the browser.",
          10, color=muted, wrap=330).pack(fill="x", pady=(12, 0))

    label(right, "Folder activity", 12, "bold").pack(fill="x")
    label(right, "Check folder looks at video headers on this computer. It never uploads files.",
          color=muted, wrap=350).pack(fill="x", pady=(5, 10))
    table = tk.Frame(right, bg="white")
    table.pack(fill="both", expand=True)
    files = ttk.Treeview(table, show="headings", height=9, columns=("file", "state"), selectmode="browse")
    files.heading("file", text="Recording", anchor="w")
    files.heading("state", text="Last result", anchor="w")
    files.column("file", width=210, minwidth=135)
    files.column("state", width=155, minwidth=135, stretch=False)
    files.tag_configure("ok", foreground="#006557", background="#effaf6")
    files.tag_configure("issue", foreground="#963913", background="#fff5ee")
    scrollbar = ttk.Scrollbar(table, orient="vertical", command=files.yview)
    files.configure(yscrollcommand=scrollbar.set)
    scrollbar.pack(side="right", fill="y")
    files.pack(side="left", fill="both", expand=True)
    note = label(right, "File names stay on this computer. Select a row to see its relative path.",
                 color=muted, wrap=358)
    note.configure(height=2)
    note.pack(fill="x", pady=(8, 0))
    rows = {}
    paths = {}

    def selected(_):
        if files.selection():
            name = paths.get(files.selection()[0], "")
            note.config(text=name if len(name) <= 80 else "…" + name[-79:])
    files.bind("<<TreeviewSelect>>", selected)

    def show_file(name, state):
        # Names never become Tk commands or network request fields.
        name = "".join(ch if ch.isprintable() else "?" for ch in name)
        current = rows.get(name)
        if current is None:
            if len(rows) >= 1000:
                old_key = next(iter(rows))
                old_row = rows.pop(old_key)
                paths.pop(old_row)
                files.delete(old_row)
            current = rows[name] = files.insert("", "end")
            paths[current] = name
        tag = ""
        if state in ("Saved now", "Already in Vault"):
            tag = "ok"
        elif state in ("Skipped", "Unsupported", "Over 16 MB", "Cannot read", "Missing date",
                       "Link or too short", "Unconfirmed", "Retry pending"):
            tag = "issue"
        files.item(current, values=(name if len(name) <= 28 else "…" + name[-27:], state), tags=(tag,))

    def clear():
        files.delete(*files.get_children())
        rows.clear()
        paths.clear()
        note.config(text="File names stay on this computer. Select a row to see its relative path.")

    def reset(message):
        clear()
        agree.set(False)
        status.config(text=message)

    def choose():
        choice = filedialog.askdirectory(mustexist=True, title="Choose a dedicated recordings folder")
        if choice:
            folder.set(choice)
            path_label.config(text=choice if len(choice) <= 42 else "…" + choice[-41:])
            reset("Check this folder locally or pair your computer to begin backup.")

    inbox = queue.Queue()
    stop = threading.Event()
    running = closing = False

    def worker(source, recurse, pairing):
        def detail(name, state):
            inbox.put((name, state))
        try:
            if pairing is None:
                check_folder(source, recurse, stop, inbox.put, detail)
                if stop.is_set():
                    inbox.put("Local check cancelled. Nothing uploaded.")
            else:
                watch(source, recurse, pairing, stop, inbox.put, detail)
                inbox.put("Watching stopped. Keep your originals.")
        except Stop as err:
            inbox.put(str(err))
        except OSError:
            inbox.put("Cannot read the selected folder. Check the card and start again.")
        except Exception:
            inbox.put("Stopped. Check your folder and confirmed copies in the Vault.")
        finally:
            inbox.put(None)

    def start(check):
        nonlocal running
        if running:
            stop.set()
            button.config(state="disabled")
            status.config(text="Stopping…")
            return
        if not folder.get():
            status.config(text="Choose a recordings folder first.")
            return
        if not check and (not code.get().strip() or not agree.get()):
            status.config(text="Paste your code and confirm permission.")
            return
        values = (folder.get(), nested.get(), None if check else code.get().strip())
        if not check:
            code.delete(0, "end")
        clear()
        stop.clear()
        running = True
        for item in (picker, inspect, sub, code, consent):
            item.config(state="disabled")
        status.config(text="Checking locally…" if check else "Connecting to your Vault…")
        button.config(text="Cancel check" if check else "Stop and disconnect")
        threading.Thread(target=worker, args=values, daemon=True).start()

    def close():
        nonlocal closing
        if running:
            closing = True
            start(False)
        else:
            ui.destroy()

    def poll():
        nonlocal running
        for _ in range(120):
            try:
                value = inbox.get_nowait()
            except queue.Empty:
                break
            if isinstance(value, tuple):
                show_file(*value)
            elif value is not None:
                status.config(text=value)
            else:
                if closing:
                    ui.destroy()
                    return
                running = False
                for item in (picker, inspect, sub, code, consent, button):
                    item.config(state="normal")
                agree.set(False)
                button.config(text="Start backup")
        ui.after(100, poll)

    ui.protocol("WM_DELETE_WINDOW", close)
    poll()
    ui.update_idletasks()
    ui.minsize(ui.winfo_reqwidth(), ui.winfo_reqheight())
    ui.mainloop()


if __name__ == "__main__":
    main()
