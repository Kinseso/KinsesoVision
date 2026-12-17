"""Read-only public review and local recovery checks."""
import os, secrets, subprocess, sys, time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3472"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3472"],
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
        def fit():
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.on("pageerror",lambda e:errors.append(str(e)[:100]))
        import hashlib,zipfile,json,pathlib
        assert page.goto(origin+"/founder",wait_until="networkidle").ok
        assert page.locator("link[rel=canonical]").get_attribute("href")=="https://www.kinsesogroups.co.uk/founder"
        def click(name):
            page.get_by_role("button",name=name,exact=True).click()
        fit()
        sample=page.locator("#pilot select")
        if width==320:
            sample.select_option(label="Test pattern")
        item="Test pattern" if width==320 else "Dashcam simulation"
        clip="public/trustcloud-demo.webm" if width==320 else "public/trustcloud/cabin.webm"
        click("Save test clip")
        page.get_by_text("Test clip available",exact=False).wait_for()
        with page.expect_navigation(wait_until="networkidle"):
            click("Reload test")
        page.get_by_text("Test clip available",exact=False).wait_for()
        assert sample.is_disabled() and sample.locator("option:checked").inner_text()==item
        page.context.set_offline(True)
        page.wait_for_function("document.querySelector('#pilot video source').src.startsWith('blob:')")
        page.locator("#pilot video").evaluate("v=>v.play()")
        page.wait_for_function("document.querySelector('#pilot video').currentTime>0")
        page.locator("#pilot video").evaluate("v=>v.pause()")
        click("Run integrity checks")
        page.get_by_text("Original matched.",exact=False).wait_for()
        fit()
        def save(name):
            with page.expect_download() as download:
                click(name)
            return download.value.path()
        backup=save("Download sample ZIP")
        report=json.loads(save("Download test report").read_text())
        assert report["sample"]==item
        assert report["zipSHA256"]==hashlib.sha256(backup.read_bytes()).hexdigest()
        with zipfile.ZipFile(backup) as z:
            assert z.testzip() is None
            assert pathlib.Path(clip).read_bytes() in [z.read(n) for n in z.namelist()]
        click("Clear test clip")
        page.get_by_text("Ready for a new test.",exact=True).wait_for()
        page.context.set_offline(False)
        assert page.locator("#review select:invalid").count()==4
        assert page.locator("#review a[href='https://www.kinsesogroups.co.uk/founder#pilot']").count()==1
        if not live:
            page.context.grant_permissions(["clipboard-read","clipboard-write"],origin=origin)
            click("Copy pilot link")
            page.get_by_text("Test link copied.",exact=True).wait_for()
            assert page.evaluate("navigator.clipboard.readText()")=="https://www.kinsesogroups.co.uk/founder#pilot"
            click("Send private feedback")
            assert page.locator("#review select:invalid").count()==4
            for select in page.locator("#review select").all():
                select.select_option(index=1)
            page.locator("#review textarea").fill("example@example.invalid")
            page.locator("#review input").check()
            click("Send private feedback")
            page.get_by_text("Remove contact information",exact=False).wait_for()
        fit()
        assert not errors,errors
        print(width,"reload, offline integrity, exact export bytes, digest, clear, review controls passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
