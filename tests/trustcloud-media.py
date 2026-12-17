"""Run after build. Only local, public routes and synthetic media are used."""
import os, secrets, subprocess, time, hashlib, json, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

origin = "http://localhost:3474"
env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
           NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
           DATABASE_URL="postgresql://localhost:55437/unused")
server = subprocess.Popen(["node_modules/.bin/next", "start", "-H", "127.0.0.1", "-p", "3474"],
                          env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(2)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
        for width in (320, 390, 1024, 1366):
            page = browser.new_page(viewport={"width": width, "height": 830}, reduced_motion="reduce",
                                    service_workers="block")
            errors = []
            page.set_default_timeout(10000)
            page.route("**/*", lambda r: r.continue_() if r.request.method == "GET" and
                       r.request.url.startswith((origin + "/", "blob:", "data:")) else r.abort())
            page.on("pageerror", lambda e: errors.append(str(e)[:100]))
            page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)

            def fit():
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, page.url)

            for path in ("/", "/trust", "/deck", "/trust/app/dashboard", "/trust/securestream", "/founder"):
                assert page.goto(origin + path, wait_until="networkidle").ok
                fit()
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
            page.goto(origin+"/trust/demo",wait_until="networkidle")
            page.get_by_role("button",name="Start a practice case").click()
            practice=page.locator("#practice")
            player=practice.get_by_label("Practice recording")
            player.evaluate("async v=>{if(v.readyState<1)await new Promise(done=>v.onloadedmetadata=done);v.currentTime=4.5}")
            practice.get_by_role("button",name="Mark this moment").click()
            practice.get_by_label("Note at 00:04.500").fill("Passenger window")
            practice.get_by_role("button",name="Mark this moment").click()
            practice.get_by_text("already marked",exact=False).wait_for()
            practice.get_by_label("Decision").select_option("Confirmed")
            practice.get_by_label("Priority").select_option("High")
            practice.get_by_label("Practice notes").fill("Check the passenger side in this rehearsal.")
            fit()
            with page.expect_download() as event:
                practice.get_by_role("button",name="Download practice ZIP").click()
            path=event.value.path()
            digest=hashlib.sha256(path.read_bytes()).hexdigest()
            practice.get_by_text(digest,exact=True).wait_for()
            fit()
            with zipfile.ZipFile(path) as bundle:
                assert bundle.read("original.webm")==Path("public/trustcloud/cabin.webm").read_bytes()
                case=json.loads(bundle.read("case.json"))
                assert case["simulation"] and case["status"]=="Confirmed" and case["severity"]=="High"
                assert case["moments"]==[{"ms":4500,"note":"Passenger window"}]
                assert "passenger side" in case["notes"]
            with page.expect_popup() as popup:
                practice.get_by_role("link",name="Check my practice ZIP").click()
            check=popup.value
            check.get_by_label("Saved ZIP fingerprint").fill(digest)
            check.get_by_label("Single or grouped recording ZIP").set_input_files(str(path))
            check.get_by_text("ZIP fingerprint and all clip checksums match.",exact=True).wait_for()
            check.close()
            practice.get_by_label("Practice notes").fill("Updated")
            assert not practice.get_by_text(digest,exact=True).count()
            practice.get_by_role("button", name="Clear practice").click()
            assert not practice.get_by_label("Note at 00:04.500").count()
            assert practice.get_by_label("Practice notes").input_value()==""
            page.goto(origin+"/trust/demo#practice",wait_until="networkidle")
            page.reload(wait_until="networkidle")
            page.get_by_label("Practice recording").wait_for()
            fit()
            page.get_by_role("link",name="Play a three-clip case timeline").click()
            page.wait_for_url(origin+"/recording-check#timeline")
            timeline=page.get_by_role("region",name="Verified case timeline")
            timeline.get_by_role("button",name="Play in order").click()
            timeline.get_by_text("Timeline finished.",exact=False).wait_for(timeout=18000)
            timeline.get_by_role("button",name="The passenger window breaks.").click()
            timeline.get_by_text("Paused at 00:01.300",exact=False).wait_for()
            video=timeline.get_by_label("Timeline recording")
            assert video.evaluate("v=>v.getBoundingClientRect().top>=document.querySelector('.kv-top').getBoundingClientRect().bottom && v.getBoundingClientRect().bottom<=innerHeight")
            assert video.evaluate("v=>v.paused && Math.abs(v.currentTime-1.3)<.01")
            fit()
            if os.getenv("TRUSTCLOUD_SHOTS"):
                page.screenshot(path=str(Path(os.environ["TRUSTCLOUD_SHOTS"])/f"timeline-{width}.png"))
            with page.expect_download() as event:
                timeline.get_by_role("link",name="Save the three-clip sample ZIP").click()
            assert event.value.path().read_bytes()==Path("public/trustcloud/practice-timeline.zip").read_bytes()
            page.get_by_role("button",name="Clear check").click()
            assert not timeline.count()
            assert not errors, errors
            print(width, "navigation, three films, training case, interactive review, three-clip timeline, captions, downloads, replay and page widths passed", flush=True)
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
