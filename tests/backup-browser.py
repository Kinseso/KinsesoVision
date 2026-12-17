"""Synthetic recording ZIP checks. No recordings sent to the server."""
import os, secrets, subprocess, sys, time
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3468"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3468"],
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)
try:
 with sync_playwright() as pw:
    proxy=os.getenv("HTTPS_PROXY") if live else None
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
    for width in (320,390,1366):
        page=browser.new_page(viewport=dict(width=width,height=850),service_workers="block")
        page.set_default_timeout(12000)
        errors=[]
        def intercept(route):
            request=route.request
            if request.method!="GET" or not request.url.startswith((origin+"/","blob:","data:")):
                errors.append((request.method,urlsplit(request.url).hostname))
                return route.abort()
            route.continue_()
        page.route("**/*",intercept)
        import base64, hashlib, json
        fixtures=json.loads(subprocess.check_output(["node","-e","""
          const {recoveryCopy,recoveryBundle}=require('./trust/lib/recovery.ts')
          const items=[1,2].map(capture=>({capture,data:new Blob(['clip'+capture]),motion:0}))
          ;(async()=>{
            const files=[await recoveryCopy(items[0]),await recoveryBundle(items)]
            console.log(JSON.stringify(await Promise.all(files.map(async x=>Buffer.from(await x.arrayBuffer()).toString('base64')))))
          })()
        """],stderr=subprocess.DEVNULL))
        assert page.goto(origin+"/recording-check",wait_until="networkidle").ok
        page.context.set_offline(True)
        picker=page.get_by_label("Single or grouped recording ZIP")
        expected=page.get_by_label("Saved ZIP fingerprint")
        save=page.get_by_text("Download check report",exact=True)
        for count,encoded in enumerate(fixtures,1):
            data=base64.b64decode(encoded)
            digest=hashlib.sha256(data).hexdigest()
            def upload(payload):
                picker.set_input_files(dict(name="fixture.zip",mimeType="application/zip",buffer=payload))
            upload(data)
            page.get_by_text("All clip checksums match the included manifest",exact=False).wait_for()
            expected.fill("abcd")
            assert save.is_disabled()
            expected.fill("0"*64)
            page.get_by_text("Fingerprint mismatch.",exact=False).wait_for()
            assert save.is_disabled()
            expected.fill(digest.upper())
            page.get_by_text("ZIP fingerprint and all clip checksums match.",exact=True).wait_for()
            page.get_by_text("Capture times and clip checksums",exact=True).click()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            with page.expect_download() as downloaded:
                save.click()
            report=json.loads(downloaded.value.path().read_bytes())
            assert report["sha256"]==digest and len(report["clips"])==count
            assert report["clips"][0]["sha256"]==hashlib.sha256(b"clip1").hexdigest()
            upload(data[:-1])
            page.get_by_text("Check failed.",exact=False).wait_for()
            assert save.count()==0
            page.get_by_text("Clear check",exact=True).click()
            assert expected.input_value()==""
        if not live:
            sample=Path("public/trustcloud/practice-timeline.zip").read_bytes()
            digest=hashlib.sha256(sample).hexdigest()
            expected.fill(digest)
            picker.set_input_files(dict(name="original.zip",mimeType="application/zip",buffer=sample))
            page.get_by_text("Create an encrypted copy",exact=True).click()
            key=page.get_by_label("New file passphrase")
            confirm=page.get_by_label("Repeat file passphrase")
            phrase=secrets.token_urlsafe(24)
            download=page.get_by_role("button",name="Download encrypted backup")
            key.fill("short")
            download.click()
            page.get_by_text("Use 12 to 256 characters.",exact=False).wait_for()
            key.fill(phrase)
            confirm.fill(phrase+"X")
            download.click()
            page.get_by_text("The passphrases do not match.",exact=False).wait_for()
            confirm.fill(phrase)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            with page.expect_download() as event:
                download.click()
            assert key.input_value()==confirm.input_value()==""
            payload=event.value.path().read_bytes()
            assert payload[:4]==b"KTC1" and phrase.encode() not in payload
            page.get_by_text("Clear check",exact=True).click()
            def choose(content):
                picker.set_input_files(dict(name="practice.ktc",mimeType="application/octet-stream",buffer=content))
            def unlock(text):
                page.get_by_label("File passphrase",exact=True).fill(text)
                page.get_by_role("button",name="Unlock and check").click()
            choose(payload)
            unlock(phrase+"x")
            page.get_by_text("Unable to unlock",exact=False).wait_for()
            assert not page.get_by_label("Timeline recording").count()
            assert not save.count()
            choose(payload[:-1]+bytes([payload[-1]^1]))
            unlock(phrase)
            page.get_by_text("Unable to unlock",exact=False).wait_for()
            assert not save.count()
            choose(payload)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            unlock(phrase)
            page.get_by_text("Decrypted on this device",exact=True).wait_for()
            assert not page.get_by_label("Timeline recording").count()
            expected.fill("a"*64)
            assert not page.get_by_text("Restore the original ZIP",exact=True).count()
            expected.fill(digest)
            page.get_by_role("button",name="Lock case").click()
            page.get_by_label("File passphrase",exact=True).wait_for()
            assert not page.get_by_label("Timeline recording").count()
            assert page.get_by_label("File passphrase",exact=True).input_value()==""
            assert page.evaluate("key=>![localStorage,sessionStorage].some(s=>JSON.stringify(s).includes(key))",phrase)
            page.get_by_text("Clear check",exact=True).click()
            assert not page.get_by_label("File passphrase",exact=True).count()
            print(width,"offline encryption, wrong key, modified tag, fingerprint, playback gate and relock passed")
        assert not errors,errors
        print(width,"offline ZIPs, fingerprint comparison, check report, damaged ZIP and reset passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
