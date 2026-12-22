"""Exercise desktop controls with a temporary folder and a simulated Vault. No network."""
import hashlib
from pathlib import Path
import runpy
import tempfile
import threading
import time
import tkinter as tk
from tkinter import ttk, filedialog
from unittest.mock import patch

module = runpy.run_path('scripts/trustcloud-backup.py')
sample = Path('tests/test.webm').read_bytes()
assert module['supported'](sample, 'webm')
file_bytes = sample + bytes(4_000_000)
progress = []
parts = []
connected = []
expires = int(time.time()*1000) + 86400000
fingerprint = hashlib.sha256(file_bytes).hexdigest()

def simulate(key, action, data=None, **params):
    if action == 'connect':
        connected.append(True)
        return dict(key='fixture', expires=expires)
    assert key == 'fixture'
    meta=dict(id='example', sha256=fingerprint, bytes=len(file_bytes))
    verified=dict(**meta, status='Verified', until=expires, verified=expires-86400000)
    if action == 'init':
        assert set(data)=={'ext','bytes','sha256','capture'}
        assert data['sha256']==fingerprint
        if len(progress)==2:
            return verified
        return dict(**meta, status='Pending', parts=len(progress))
    if action == 'bytes':
        parts.append(params['part'])
        if parts==[0,1]:
            raise module['Retry']()
        progress.append(data)
        return dict(parts=len(progress))
    if action == 'complete':
        assert b''.join(progress)==file_bytes
        return verified
    assert action=='stop'
    connected.append(False)
    return {}

def all_widgets(w):
    for child in w.winfo_children():
        yield child
        yield from all_widgets(child)

def controls(ui):
    def button(name):
        return next(item for item in buttons if item.cget('text')==name)
    def wait(fn):
        deadline=time.monotonic()+12
        while time.monotonic()<deadline:
            ui.update()
            if fn():
                return
            time.sleep(.03)
        raise AssertionError(('Desktop control timed out', [w.cget('text') for w in labels], results()))

    widgets=list(all_widgets(ui))
    buttons=[item for item in widgets if isinstance(item,ttk.Button)]
    labels=[item for item in widgets if isinstance(item,tk.Label)]
    entry=next(item for item in widgets if isinstance(item,ttk.Entry))
    sub,consent=[item for item in widgets if isinstance(item,ttk.Checkbutton)]
    table=next(item for item in widgets if isinstance(item,ttk.Treeview))
    def results():
        return {table.item(row, 'values')[0]:table.item(row, 'values')[1] for row in table.get_children()}
    def shows(text):
        return any(text in item.cget('text') for item in labels)

    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)/'Sample'
        folder.mkdir()
        duplicate=folder/'Side'
        duplicate.mkdir()
        (folder/'Front.webm').write_bytes(file_bytes)
        (duplicate/'Front.webm').write_bytes(file_bytes)
        (folder/'bad.ts').write_text('not a video '*30)
        with (folder/'over.mp4').open('wb') as large:
            large.truncate(16_000_001)
        (folder/'.private.webm').write_bytes(sample)
        canonical,root=module['source'](folder)
        front=canonical/'Front.webm'
        stamp=module['version'](front.lstat())
        for index in range(len(stamp)):
            changed=list(stamp)
            changed[index]+=1
            assert module['snapshot'](front,tuple(changed),canonical,root,header=True) is None
        header=module['snapshot'](front,stamp,canonical,root,header=True)
        if header!=file_bytes[:1024]:
            import os
            with front.open("rb") as f:
                raise AssertionError(('Fixture identity mismatch',stamp,module['version'](os.fstat(f.fileno()))))
        with patch.object(filedialog,'askdirectory',return_value=str(folder)):
            button('Choose folder').invoke()
        button('Check folder').invoke()
        wait(lambda: shows('Local check only'))
        assert results()=={'Front.webm':'Ready to try','bad.ts':'Unsupported','over.mp4':'Over 16 MB'},results()
        assert not connected
        sub.invoke()
        assert not results()
        entry.insert(0, 'pair.'+'1'*13+'.'+'a'*24+'.'+'b'*24)
        button('Start backup').invoke()
        assert not connected and shows('confirm permission')
        consent.invoke()
        button('Start backup').invoke()
        assert entry.get()=='' and entry.instate(['disabled'])
        try:
            wait(lambda: shows('2 verified (1 already in Vault)'))
            assert sorted(results().values())==['Already in Vault','Over 16 MB','Saved now','Unsupported']
            assert parts==[0,1,1]
            assert (folder/'Front.webm').read_bytes()==file_bytes
        finally:
            button('Stop and disconnect').invoke()
            wait(lambda: shows('Watching stopped'))
        assert connected==[True,False]
        assert entry.instate(['!disabled']) and consent.instate(['!selected'])
    ui.destroy()

with patch.dict(module['watch'].__globals__,request=simulate,PERIOD=.12), patch.object(tk.Tk,'mainloop',controls):
    module['main']()
print('PASS local-only preview, consent, multi-folder display, retries, duplicates and disconnect')

# An incorrect server checksum may never turn into a successful result.
stop = threading.Event()
wrong=dict(id='id',status='Verified',sha256='a'*64,bytes=len(file_bytes),verified=1,until=expires)
with patch.dict(module['upload'].__globals__, request=lambda *a, **k: wrong):
    try:
        module['upload']('test',file_bytes,'webm',1,stop,lambda _:None)
    except module['Stop']:
        pass
    else:
        raise AssertionError("Mismatched server result accepted")
print('PASS damaged acknowledgement rejected')
