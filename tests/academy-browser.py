"""Exercise the two local learning and analysis tools with synthetic inputs."""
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
        def fit():
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.on("pageerror",lambda e:errors.append(str(e)[:100]))
        def playback(name,language="en"):
            video=page.locator('video[src="/learn/'+name+'.mp4"]')
            video.wait_for()
            assert video.evaluate("v=>v.preload==='none'&&!v.autoplay&&v.paused")
            video.evaluate("async v=>{v.muted=true;await v.play()}")
            page.wait_for_function("""([id,lang])=>{
                const v=document.querySelector('video[src="/learn/'+id+'.mp4"]')
                return v.currentTime>0 && v.videoWidth===1280 && v.duration>40 &&
                  Array.from(v.textTracks).some(t=>t.language===lang && t.mode==='showing' && t.cues?.length>=7)
              }""",arg=[name,language])
            video.evaluate("v=>{v.pause();v.currentTime=v.duration-2}")
            page.wait_for_function("""id=>document.querySelector('video[src="/learn/'+id+'.mp4"]').readyState>=2""",arg=name)
            fit()
        assert page.goto(origin+"/",wait_until="networkidle").ok
        playback("welcome")
        page.get_by_role("link",name="Meet the founder",exact=True).click()
        page.locator("#founder h2").get_by_text("Kingsley Agbeso",exact=True).wait_for()
        page.wait_for_function("document.querySelector('#founder img').naturalWidth>0")
        assert "17325555/officers" in page.get_by_role("link",name="Companies House",exact=True).get_attribute("href")
        page.get_by_role("link",name="Awards and fellowships",exact=True).click()
        page.wait_for_url("**/trust/about#recognition")
        awards=page.locator("#recognition")
        assert awards.locator("li").count()==6
        assert awards.locator("img,iframe,object").count()==0
        for term in ("GCPA","F.AIMFIN","FIDR","Honorary Doctor of Technology","LIAC 2024","2026 African Debt Recovery Icon"):
            assert term in awards.inner_text()
        page.get_by_role("link",name="Media coverage",exact=True).click()
        page.wait_for_url("**/trust/about#press")
        links=page.locator("#press a")
        assert links.count()==5
        hosts=set()
        for link in links.all():
            target=urlsplit(link.get_attribute("href"))
            assert target.scheme=="https" and not target.query and not target.fragment
            assert link.get_attribute("rel")=="noreferrer"
            hosts.add(target.hostname)
        assert hosts=={"businessday.ng","www.thisdaylive.com","thenationonlineng.net","www.vanguardngr.com","independent.ng"}
        fit()
        assert page.goto(origin+"/academy",wait_until="networkidle").ok
        playback("computer")
        main=page.locator("main:has(#lesson)").last
        def button(label):
            return main.get_by_role("button",name=label,exact=True)
        def search(query,title):
            main.get_by_label("Question",exact=True).fill(query)
            button("Find lesson").click()
            main.get_by_role("link",name=title+" →",exact=True).click()
            main.locator("#lesson h2").get_by_text(title,exact=True).wait_for()
        fit()
        button("RAM").click()
        main.get_by_text("Review the example",exact=False).wait_for()
        button("A drive").click()
        main.get_by_text("1 / 9 passed",exact=True).wait_for()
        page.reload(wait_until="networkidle")
        main.get_by_text("1 / 9 passed",exact=True).wait_for()
        search("What is the median?","Mean or median?")
        lang=main.get_by_label("Language / Langue")
        lang.select_option("fr")
        main.get_by_text("Moyenne ou médiane ?",exact=True).wait_for()
        playback("median","fr")
        button("4").click()
        main.get_by_text("2 / 9 réussies",exact=True).wait_for()
        fit()
        lang.select_option("en")
        search("classification","Teach a machine")
        main.get_by_text("Prediction · grape",exact=True).wait_for()
        playback("machine")
        main.get_by_label("Training melon").press("Home")
        main.get_by_text("Prediction · melon",exact=True).wait_for()
        fit()
        if width==1366:
            for term,title,answer in [
              ("programming","Think like a programmer","8"),
              ("phishing","Protect your accounts","Stop and ask a trusted adult"),
              ("classification","Teach a machine","Fruit type"),
              ("fairness","Fair tests for AI","Try unseen bikes of both colours"),
              ("hallucination","Check a generated answer","Consult a reliable independent source"),
              ("spreadsheet","Clean a spreadsheet","Unknown"),
              ("forecasts","From charts to forecasts","An estimate")]:
                search(term,title)
                button(answer).click()
            main.get_by_text("You completed all three paths!",exact=True).wait_for()
        assert page.goto(origin+"/business-analysis",wait_until="networkidle").ok
        main=page.locator("main:has(textarea)").last
        main.get_by_text("54.64",exact=True).wait_for()
        fit()
        main.get_by_label("Edit CSV").fill("Period,Sales\n1,2\n3,6\n4,8\n5,10\n6,12\n7,14")
        main.get_by_text("Check for gaps",exact=False).wait_for()
        assert button("Download analysis").count()==0
        main.locator('input[type=file]').set_input_files(dict(name="sales.csv",mimeType="text/csv",buffer=b"Period,Sales\n1,2\n2,4\n3,6\n4,8\n5,10\n6,12"))
        main.get_by_text("14",exact=True).wait_for()
        main.get_by_role("slider").press("End")
        main.get_by_text("Scenario · 21",exact=True).wait_for()
        with page.expect_download() as downloaded:
            button("Download analysis").click()
        assert "Scenario = 21" in downloaded.value.path().read_text()
        button("Restore sample").click()
        main.get_by_text("Scenario · 54.64",exact=True).wait_for()
        fit()
        assert not errors,errors
        print(width,"portrait films, captions, founder, tutor, progress, language, classifier, forecast, validation and download passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
