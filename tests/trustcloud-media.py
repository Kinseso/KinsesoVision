"""Run after build. Public GETs and synthetic media only. Pass --live to check the canonical site."""
import os, secrets, subprocess, time, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3474"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next", "start", "-H", "127.0.0.1", "-p", "3474"],
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    if server:
        time.sleep(3)
    with sync_playwright() as pw:
        proxy = os.getenv("HTTPS_PROXY") if live else None
        browser = pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
        for width in (320, 390, 1024, 1366):
            page = browser.new_page(viewport={"width": width, "height": 830}, reduced_motion="reduce",
                                    service_workers="block")
            errors = []
            page.set_default_timeout(30000 if live else 10000)
            page.route("**/*", lambda r: r.continue_() if r.request.method == "GET" and
                       r.request.url.startswith((origin + "/", "blob:", "data:")) else r.abort())
            page.on("pageerror", lambda e: errors.append(str(e)[:100]))
            page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)

            def fit():
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, page.url)

            for path in ("/", "/trust", "/deck", "/trust/app/dashboard", "/trust/securestream", "/founder"):
                assert page.goto(origin + path, wait_until="networkidle").ok
                fit()
                if path == "/":
                    link = page.locator('.kv-intro a[href="/trust/demo"]')
                    assert link.inner_text().strip() == "Watch TrustCloud videos"
                    assert link.bounding_box()["y"] < 830
                    menu = page.locator('.kv-dir .kv-grid section').filter(has=page.get_by_role("heading",name="TrustCloud",exact=True))
                    assert menu.get_by_role("link",name="TrustCloud videos",exact=True).is_visible()
                assert page.locator('.kv-dir a[href="/trust/demo"]' if path=='/' else 'main a[href="/trust/demo"]').filter(visible=True).first.is_visible(), path
            page.locator('main a[href="/trust/demo"]').first.click()
            page.wait_for_url(origin + "/trust/demo")
            fit()
            assert page.get_by_text("A cabin camera", exact=False).evaluate(
                "e=>getComputedStyle(e).color") == "rgb(219, 233, 243)"
            for clip, duration in (("cabin", 9), ("vault", 26), ("case", 30)):
                v = page.locator("main video")
                assert v.get_attribute("preload") == "none"
                assert v.evaluate("v => v.paused && !v.autoplay")
                assert v.get_attribute("poster") == "/trustcloud/" + clip + ".webp"
                v.evaluate("v=>{v.textTracks[0].mode='showing';return v.play()}")
                page.wait_for_function("""()=>{const v=document.querySelector("main video");
                    return v.currentTime > 0.15 && v.textTracks[0].cues?.length >= 4}""")
                assert abs(v.evaluate("v=>v.duration") - duration) < 0.1
                v.evaluate("v=>v.currentTime=v.duration-.2")
                page.wait_for_function("document.querySelector('main video').ended")
                with page.expect_download() as event:
                    page.get_by_role("link", name="Save MP4").click()
                assert event.value.path().read_bytes() == Path("public/trustcloud/" + clip + ".mp4").read_bytes()
                fit()
                if clip == "cabin":
                    page.get_by_role("button", name="Show the replay").click()
                if clip == "vault":
                    page.get_by_role("button", name="Watch the case review").click()
            with page.expect_download() as event:
                page.get_by_role("link", name="Save training ZIP").click()
            raw = event.value.path().read_bytes()
            assert raw == Path("public/trustcloud/training-case.zip").read_bytes()
            page.get_by_role("link", name="Check the training ZIP").click()
            page.get_by_text("The training case fingerprint",exact=False).wait_for()
            page.get_by_label("Single or grouped recording ZIP").set_input_files(dict(name="training-case.zip", mimeType="application/zip", buffer=raw))
            page.get_by_text("ZIP fingerprint and all clip checksums match.",exact=True).wait_for()
            page.get_by_text("Case file checksum matches",exact=False).wait_for()
            fit()
            page.goto(origin+"/trust/demo",wait_until="networkidle")
            page.get_by_role("button", name="The break-in").click()
            for action in ("Simulate upload", "Verify example", "Disconnect camera", "Replay"):
                page.get_by_role("button", name=action, exact=True).click()
                fit()
            assert page.get_by_role("button", name="Simulate upload").is_visible()
            if width <= 830:
                support = page.get_by_role("button", name="Chat with customer support")
                assert support.bounding_box()["y"] > page.locator("main video").bounding_box()["y"]
                support.click()
                page.get_by_role("dialog", name="Kinseso support").wait_for()
                fit()
            assert not errors, errors
            print(width, "navigation, three films, training case, captions, downloads, replay and page widths passed", flush=True)
            page.close()
        browser.close()
finally:
    if server:
        server.terminate()
        server.wait(timeout=10)
