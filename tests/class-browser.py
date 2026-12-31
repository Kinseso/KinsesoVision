"""Exercise public classes, local attendance and both login forms without submitting credentials."""
import os, secrets, subprocess, sys, time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3469"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3469"],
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
        def playback(name,language="en"):
            video=page.locator('video[src$="/learn/'+name+'.mp4"]')
            video.wait_for()
            if video.get_attribute("src").startswith("/narrated/"):
                switch=page.get_by_role("checkbox",name="Kingsley",exact=False).first
                assert switch.is_checked()
                switch.uncheck()
                page.locator('video[src="/learn/'+name+'.mp4"]').wait_for()
                switch.check()
                page.locator('video[src="/narrated/learn/'+name+'.mp4"]').wait_for()
            assert video.evaluate("v=>v.preload==='none'&&!v.autoplay&&v.paused")
            video.evaluate("async v=>{v.muted=true;await v.play()}")
            page.wait_for_function("""([id,lang])=>{
                const v=document.querySelector('video[src$="/learn/'+id+'.mp4"]')
                return v.currentTime>0 && v.videoWidth===1280 && v.duration>25 &&
                  Array.from(v.textTracks).some(t=>t.language===lang && t.mode==='showing' && t.cues?.length>=5 && Math.abs(t.cues[t.cues.length-1].endTime-v.duration)<.12)
              }""",arg=[name,language])
            video.evaluate("v=>{v.pause();v.currentTime=v.duration-2}")
            page.wait_for_function("""id=>document.querySelector('video[src$="/learn/'+id+'.mp4"]').readyState>=2""",arg=name)
            fit()
        for path in ("/login","/register","/login/staff"):
            assert page.goto(origin+path,wait_until='networkidle').ok
            staff=path.endswith('staff')
            assert page.locator('[name=otp]').count()==int(staff)
            assert ('Staff sign-in' in page.locator('body').inner_text())==staff
            fit()
        assert page.goto(origin+'/academy',wait_until='networkidle').ok
        main=page.locator("main:has(#lesson)").last
        anchors=main.locator('a[href="#lesson"]').filter(has_text="▶")
        assert anchors.count()==15
        for n in range(15):
            anchors.nth(n).click()
            v=page.locator('#lesson video')
            fit()
            if width==390:
                playback(v.get_attribute("src").split("/")[-1][:-4])
                assert 'Attended' not in main.inner_text()
            if n<3:
                slider=main.locator('#lesson input[type=range]')
                slider.fill(str([80,25,106][n]))
                field=main.locator('#lesson input[inputmode=numeric]')
                field.fill(str([80,230,106][n]))
                main.get_by_text("Check result",exact=True).click()
                main.get_by_text("Challenge passed!",exact=True).wait_for()
                if n==2: main.locator("#advanced-completion").wait_for()
        page.reload(wait_until="networkidle")
        anchors.nth(0).click()
        main.locator("#advanced-completion").wait_for()
        if width==390:
            anchors.nth(4).click()
            v=page.locator("#lesson video")
            v.evaluate("async v=>{v.muted=true;v.playbackRate=2;await v.play()}")
            page.wait_for_function("document.querySelector('#lesson video').ended",timeout=48000)
            main.get_by_text("✓ Attended",exact=False).wait_for()
            page.reload(wait_until="networkidle")
            main.get_by_text("Attendance · 1 / 15",exact=True).click()
            with page.expect_download() as d:
                main.get_by_text("Download attendance",exact=False).click()
            assert 'algorithm,' in d.value.path().read_text()
            page.once("dialog",lambda d:d.accept())
            main.get_by_text("Clear attendance",exact=True).click()
            main.get_by_text("Attendance · 0 / 15",exact=True).wait_for()
        assert not errors,errors
        print(width,'login separation, 15 classes, labs and certificate passed')
        page.close()
finally:
    if server:
        server.terminate()
        server.wait()
