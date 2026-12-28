"""Local-only file review in Chromium. No media may travel to a server, even in --live mode."""
import hashlib,json,os,secrets,subprocess,sys,tempfile,time
from pathlib import Path
from playwright.sync_api import sync_playwright
live="--live" in sys.argv
host="https://www.kinsesogroups.co.uk" if live else "http://localhost:3497"
server=None
if not live:
    env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=host,NEXTAUTH_SECRET=secrets.token_hex(36),
             DATABASE_URL="postgresql://localhost:55437/unused",VERCEL_ENV="development")
    server=subprocess.Popen(["node_modules/.bin/next","start","-p","3497","-H","127.0.0.1"],env=env,
                            stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    time.sleep(3)
try:
 with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
    path=Path(directory)
    avi=path/"side.avi"
    mp4=path/"front.mp4"
    for f,codec in [(avi,"mjpeg"),(mp4,"libx264")]:
        subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","testsrc2=size=1920x1080:rate=12",
                        "-c:v",codec,"-threads","2","-t","2",str(f)],check=True)
    digest=hashlib.sha256(avi.read_bytes()).hexdigest()
    duplicate=path/"duplicate.avi"
    duplicate.write_bytes(avi.read_bytes())
    invalid=path/"bad.mp4"
    invalid.write_bytes(b"invalid")
    proxy=os.getenv("HTTPS_PROXY") if live else None
    b=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
    for width in (320,390,1366):
        p=b.new_page(viewport=dict(width=width,height=850),service_workers="block",reduced_motion="reduce")
        p.set_default_timeout(16000)
        errors=[]
        def guard(route):
            req=route.request
            if req.method!="GET" or not req.url.startswith((host+"/","blob:","data:")):
                errors.append(req.method)
                route.abort()
            else:route.continue_()
        p.route("**/*",guard)
        p.on("pageerror",lambda e:errors.append(type(e).__name__))
        assert p.goto(host+"/trust/demo#camera-check",wait_until="networkidle").status==200
        card=p.locator("#camera-check")
        guide=p.locator("#camera-fit")
        for goal,label in [("Record live","Try a local preview"),("Connect CCTV","Experimental bridge"),("Control a camera","Direct control pending"),("Back up files","Try an original file")]:
            guide.get_by_role("button",name=goal,exact=True).click()
            guide.get_by_text(label,exact=True).wait_for()
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),(width,goal)
        assert guide.locator("h3 + p").evaluate("el=>getComputedStyle(el).color")=="rgb(231, 240, 247)"
        assert guide.get_by_role("link",name="Check files below",exact=True).evaluate("el=>getComputedStyle(el).color")=="rgb(139, 255, 228)"
        assert guide.get_by_role("link",name="Connect a device",exact=False).get_attribute("href")=="/trust/connect"
        assert not guide.locator('a[href^="http"]').count()
        guide.get_by_role("link",name="Check files below").click()
        print(width,"PASS all four compatibility paths and file handoff")
        def button(label):return card.get_by_role("button",name=label,exact=True)
        def fit():assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
        assert not card.locator('a[href^="http"]').count()
        directory=card.get_by_text("Camera compatibility and connection options",exact=True)
        directory.click()
        card.get_by_text("Multi-CH 1080p",exact=False).wait_for()
        fit()
        directory.click()
        picker=card.get_by_label("Review camera exports")
        picker.set_input_files([str(f) for f in [avi,mp4,duplicate,invalid]])
        card.get_by_text("2 local checks complete.",exact=False).wait_for()
        card.get_by_text("same bytes",exact=False).wait_for()
        card.get_by_text("not recognised",exact=False).wait_for()
        assert card.locator("code").inner_text()==digest
        card.get_by_text("Compare a recovered file").click()
        copy=card.get_by_label("Recovered video to compare")
        copy.set_input_files(str(duplicate))
        card.get_by_text("Size and SHA-256 match.",exact=False).wait_for()
        changed=bytearray(avi.read_bytes())
        changed[-1]^=1
        copy.set_input_files({"name":"changed.avi","mimeType":"video/x-msvideo","buffer":bytes(changed)})
        card.get_by_text("Copy mismatch.",exact=False).wait_for()
        assert not card.get_by_text("Size and SHA-256 match.",exact=False).count()
        card.get_by_label("Local view label").select_option("Left")
        card.get_by_label("Video frame").wait_for()
        fit()
        button("Mark start").click()
        button("Next frame").click()
        button("Mark end").click()
        card.get_by_label("Playback speed").select_option("0.5")
        with p.expect_download() as cut:button("Save silent AVI excerpt").click()
        def frameHashes(path):
            cmd=["ffmpeg","-v","error","-i",str(path),"-map","0:v","-c","copy","-f","framehash","-"]
            return [x.split(",")[-1].strip() for x in subprocess.check_output(cmd,text=True).splitlines() if x and not x.startswith("#")]
        assert frameHashes(cut.value.path())==frameHashes(avi)[:2]
        assert hashlib.sha256(avi.read_bytes()).hexdigest()==digest
        with p.expect_download() as snap:button("Save frame as PNG").click()
        assert snap.value.path().read_bytes().startswith(b"\x89PNG")
        button("2 · Unassigned").click()
        assert not card.get_by_text("Copy mismatch.",exact=False).count()
        print(width,"PASS offline recovered copy, same-size alteration, clear on switch")
        card.get_by_text("1920 × 1080",exact=False).wait_for()
        card.get_by_label("Local view label").select_option("Front")
        card.locator("video").evaluate("v=>{v.muted=true;v.currentTime=0.5}")
        p.wait_for_function("document.querySelector('#camera-check video').readyState>=2")
        button("Mark start").click()
        with p.expect_download() as receipt:button("Save review notes").click()
        raw=receipt.value.path().read_text()
        data=json.loads(raw)["items"]
        assert len(data)==2 and data[0]["sha256"]==digest and data[0]["view"]=="Left"
        assert data[0]["endMs"]>data[0]["startMs"]==0 and data[1]["startMs"]==500
        assert data[1]["view"]=="Front" and data[1]["sha256"]==hashlib.sha256(mp4.read_bytes()).hexdigest()
        assert all(f.name not in raw for f in [avi,mp4,duplicate,invalid])
        button("Compare views").click()
        pair=card.locator('canvas[aria-label="Silent comparison of two local camera views"]')
        assert pair.get_attribute("width")=="1280"
        card.get_by_text("A 500 ms · B 0 ms",exact=True).wait_for()
        scrub=card.get_by_label("Comparison position")
        assert scrub.get_attribute("min")=="0" and int(scrub.get_attribute("max"))==1499
        button("Play comparison").click()
        p.wait_for_function("""Number(document.querySelector('[aria-label="Comparison position"]').value)>0""")
        button("Pause comparison").click()
        button("Go to marks").click()
        card.get_by_text("A 500 ms · B 0 ms",exact=True).wait_for()
        button("Picture in picture").click()
        with p.expect_download() as pic:button("Save comparison PNG").click()
        picbytes=pic.value.path().read_bytes()
        assert picbytes.startswith(b"\x89PNG") and int.from_bytes(picbytes[16:20],"big")==1280
        if os.environ.get("TAP_SHOTS"): Path(os.environ["TAP_SHOTS"]+"/inset.png").write_bytes(picbytes)
        with p.expect_download() as pairlog:button("Save comparison notes").click()
        note=pairlog.value.path().read_text()
        ps=json.loads(note)
        assert ps["kind"]=="Inset" and [i["requestedMs"] for i in ps["sources"]]==[500,0]
        assert ps["sources"][0]["sha256"]==data[1]["sha256"] and ps["sources"][1]["sha256"]==digest and "front.mp4" not in note
        button("Side by side").click()
        p.wait_for_function("""!document.querySelector('[aria-label="Comparison position"]').disabled""")
        scrub.press("End")
        assert scrub.input_value()=="1499",scrub.input_value()
        card.get_by_text("A 1999 ms · B 1499 ms",exact=True).wait_for()
        fit()
        button("Close comparison").click()
        assert not pair.count()
        print(width,"PASS two 1080p sources, 500 ms offset, overlap, play and pause, inset, labelled PNG, digest notes and end position")
        fit()
        card.locator(":scope > summary").click()
        card.locator("code").wait_for(state="detached")
        card.locator(":scope > summary").click()
        assert not card.locator("video").count() and not errors,errors
        print(width,"synthetic 1080p AVI and MP4, deduplication, rejection, playback, SHA-256, two views, time marks, lossless two-frame silent excerpt, local downloads and clearing passed. No writes.")
        p.close()
    b.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
