"""Synthetic recording ZIP checks. No recordings sent to the server."""
import os, secrets, subprocess, sys, time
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
            page.locator("main summary").click()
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
        assert not errors,errors
        print(width,"offline ZIPs, fingerprint comparison, check report, damaged ZIP and reset passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
