"""Check the launcher and browser using synthetic local data. GETs to the application only."""
import json, os, secrets, subprocess, sys, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3492"
server = None
with open("scripts/public-menu.json") as manifest:
    paths=json.load(manifest)
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3492"],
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
        page.on("pageerror",lambda e:errors.append(type(e).__name__))
        page.on("response",lambda r:errors.append((urlsplit(r.url).path,r.status)) if r.status>=400 else None)
        page.on("dialog",lambda d:d.accept())
        main=page.locator("main.suite")
        def button(name):return main.get_by_role("button",name=name,exact=True)
        def go(path):
            assert page.goto(origin+path,wait_until="load").status==200,path
            main.wait_for()
            page.wait_for_load_state("networkidle")
        def check():
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),page.url
            assert not errors,errors
        assert page.goto(origin+"/",wait_until="networkidle").status==200
        founder=page.locator("#founder-welcome video")
        assert founder.count()==1
        assert founder.evaluate("""v=>{
            const box=v.getBoundingClientRect()
            return v.paused && !v.autoplay && v.playsInline &&
              box.top>=document.querySelector("header.kv-top").getBoundingClientRect().bottom &&
              box.bottom<=innerHeight && box.width>240
        }""")
        page.get_by_role("button",name="Play welcome video",exact=True).click()
        page.wait_for_function("""()=>{
            const v=document.querySelector('#founder-welcome video')
            return v.controls && !v.paused && !v.muted && v.currentTime>0 && v.duration===18 && v.videoWidth===1280
        }""")
        founder.evaluate("v=>{v.pause();v.textTracks[0].mode='showing'}")
        page.wait_for_function("document.querySelector('#founder-welcome video').textTracks[0].cues?.length===6")
        search=page.locator("#all-apps input[type=search]")
        search.fill("storyboard")
        page.locator("#welcome").wait_for(state="detached")
        assert founder.is_visible() and founder.evaluate("v=>v.currentTime>0")
        search.fill("")
        page.locator("#welcome").wait_for()
        check()
        print(width,"founder welcome visible on arrival, playback and search persistence passed")
        page.get_by_role("link",name="Watch the tour",exact=True).click()
        page.wait_for_url(origin+"/#welcome")
        tour=page.locator("#welcome")
        movie=tour.locator("video")
        assert movie.is_visible() and movie.evaluate("v=>v.paused && !v.autoplay && v.playbackRate===1")
        movie.evaluate("v=>{v.muted=true}")
        assert tour.locator("a[href='/trust/demo']").is_visible()
        chapters=tour.locator(".kv-chapters button")
        assert chapters.count()==6
        for i,t in [(2,20.92),(5,39.74),(0,0),(1,15.26),(3,27.13),(4,34.02)]:
            chapters.nth(i).click()
            page.wait_for_function("""t=>{
                const v=document.querySelector('#welcome video')
                return v.readyState>=2 && !v.paused && !v.seeking && v.currentTime>=t && v.currentTime<t+4
            }""",arg=t)
            movie.evaluate("v=>v.pause()")
            assert movie.evaluate("v=>v.playbackRate===1 && v.defaultPlaybackRate===1")
            assert chapters.nth(i).get_attribute("aria-current")=="step"
        page.wait_for_function("""()=>{
            const v=document.querySelector('#welcome video')
            return v.textTracks[0].mode==='showing' && v.textTracks[0].cues?.length===16
        }""")
        movie.evaluate("v=>{v.textTracks[0].mode='disabled';v.textTracks[1].mode='showing'}")
        page.wait_for_function("document.querySelector('#welcome video').textTracks[1].cues?.length===16")
        assert movie.evaluate("""v=>v.videoWidth===1280&&v.duration===48&&v.textTracks[1].language==='fr'&&v.textTracks[1].cues[15].endTime===48""")
        check()
        print(width,"welcome, six chapter jumps, English and French captions, 1x playback and layout passed")
        link=page.locator("header.kv-top > a.kv-browser-link")
        assert link.is_visible() and link.get_attribute("href")=="/browser"
        link.click()
        page.wait_for_url(origin+"/browser",wait_until="networkidle")
        page.keyboard.press("Control+/")
        menu=page.locator("details.kv-launch")
        field=menu.get_by_role("searchbox")
        field.wait_for()
        assert field.evaluate("e=>document.activeElement===e")
        choices=menu.get_by_label("Service type",exact=True)
        visible=menu.locator(".kv-grid a")
        collected=[]
        for name in ["Simulation","Tool","Guide","Account","Preview","Pilot"]:
            choices.select_option(name)
            batch=visible.evaluate_all("a=>a.map(x=>[x.getAttribute('href'),x.querySelector('.kv-kind').innerText])")
            assert batch and all(kind==name for _,kind in batch),batch
            collected.extend(path for path,_ in batch)
        assert sorted(collected)==sorted(paths)
        menu.get_by_role("button",name="Reset filters").click()
        field.fill("Kinseso browser")
        assert visible.count()==1 and visible.get_attribute("href")=="/browser"
        page.keyboard.press("Escape")
        assert menu.get_attribute("open") is None
        print(width,"header, six filters, reset, shortcut and browser search passed")
        box=main.get_by_role("searchbox")
        button("Kinseso").click()
        for value in ["Test recording","clips & cameras + SD"]:
            box.fill(value)
            box.press("Enter")
            button("Bookmark").click()
        button("Exact phrase").click()
        main.locator("summary").filter(has_text="Google search options").click()
        button("Images").click()
        for host in ["www.google.com","duckduckgo.com","www.bing.com"]:
            a=main.locator('a[href^="https://'+host+'/"]')
            assert a.is_visible() and a.get_attribute("target")=="_blank"
            assert {"noopener","noreferrer"}<=set(a.get_attribute("rel").split())
            params=parse_qs(urlsplit(a.get_attribute("href")).query)
            assert params["q"]==['"clips & cameras + SD"']
            if host=="www.google.com":assert params["tbm"]==["isch"]
        button("Close tab").click()
        assert box.input_value()==""
        button("Reopen closed tab").click()
        assert box.input_value()=="clips & cameras + SD"
        assert button("Exact phrase").get_attribute("aria-pressed")=="true"
        button("Back").click()
        assert box.input_value()=="Test recording"
        button("Close tab").click()
        button("Forget closed tab").click()
        assert not button("Reopen closed tab").count()
        button("Kinseso").click()
        box.fill("x"*250)
        box.press("Enter")
        for _ in range(11):button("＋ New tab").click()
        assert button("＋ New tab").is_disabled()
        check()
        go("/browser")
        assert box.input_value()=="" and main.get_by_label("Search tabs").locator("button").count()==1
        button("Saved · 2").click()
        main.get_by_label("Find a bookmark").fill("CAMERA")
        assert not button("Test recording").count()
        button("clips & cameras + SD").click()
        assert box.input_value()=="clips & cameras + SD"
        button("Remove all bookmarks").click()
        button("Clear tab history").click()
        assert box.input_value()=="" and button("Back").is_disabled()
        go("/browser")
        assert button("Saved · 0").is_visible()
        check()
        print(width,"search links, closed tab, history, tab limit, bookmark persistence, filter and removal passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
