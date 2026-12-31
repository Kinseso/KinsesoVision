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
        assert page.goto(origin+"/",wait_until="networkidle").ok
        assert page.get_by_role("link",name="In the media",exact=True).get_attribute("href")=="/trust/about#press"
        playback("welcome")
        page.get_by_role("link",name="Meet the founder",exact=True).click()
        page.get_by_role("link",name="Full biography",exact=True).click()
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
        assert links.count()==8
        hosts=set()
        for link in links.all():
            target=urlsplit(link.get_attribute("href"))
            assert target.scheme=="https" and not target.query and not target.fragment
            assert link.get_attribute("rel")=="noreferrer"
            hosts.add(target.hostname)
        assert hosts=={"guardian.ng","newtelegraphng.com","dailytrust.com","businessday.ng","www.thisdaylive.com","thenationonlineng.net","www.vanguardngr.com","independent.ng"}
        fit()
        page.get_by_role("link",name="Founder archive and training summary").click()
        page.wait_for_url("**/founder-archive")
        page.wait_for_load_state("networkidle")
        assert page.locator("main article").count()==4
        assert page.locator("#photographs ol li").count()==12
        import hashlib,zipfile,json
        assert page.locator('main a[href*="founder-records"], main a[download]').count()==0
        assert page.get_by_text("Contact the issuing institution", exact=False).count()==1
        if not live:
            for path in ("kennedy-phd.pdf","health-social-care-level-5.pdf","health-social-care-management-level-7.png","infection-prevention.pdf","Kingsley-Agbeso-certificates.zip","catalogue.json"):
                assert page.request.get(origin+"/founder-records/"+path, max_redirects=0).status in (404,410)
        page.get_by_text("Create a photo ZIP on your phone",exact=True).click()
        page.context.set_offline(True)
        fixture=open("public/learn/computer.webp","rb").read()
        page.get_by_label("Choose original photos").set_input_files([dict(name="test.webp",mimeType="image/webp",buffer=fixture)]*2)
        with page.expect_download() as download:
            page.get_by_text("Save photo ZIP",exact=True).click()
        with zipfile.ZipFile(download.value.path()) as z:
            assert len(z.namelist())==3
            for item in json.loads(z.read("index.json")):
                assert z.read(item["path"])==fixture and hashlib.sha256(fixture).hexdigest()==item["sha256"]
        page.get_by_text("Clear selection",exact=True).click()
        page.context.set_offline(False)
        fit()
        print(width,"founder summary, six retired downloads and offline duplicate-name photo ZIP passed")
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
        def challenge():
            exercise=page.locator("#lesson section").filter(has=page.get_by_role("heading",name="Practice challenge",exact=False))
            for step in range(3):
                for candidate in exercise.get_by_role("button").all():
                    if candidate.inner_text()=="Practise again": continue
                    candidate.click()
                    if exercise.locator("li").count()==step+1: break
                assert exercise.locator("li").count()==step+1
        assert main.locator("#completion").count()==0
        challenge()
        button("RAM").click()
        main.get_by_text("Review the example",exact=False).wait_for()
        button("A drive").click()
        main.get_by_text("1 / 12 passed",exact=True).wait_for()
        page.reload(wait_until="networkidle")
        main.get_by_text("1 / 12 passed",exact=True).wait_for()
        search("What is the median?","Mean or median?")
        challenge()
        lang=main.get_by_label("Language / Langue")
        lang.select_option("fr")
        main.get_by_text("Moyenne ou médiane ?",exact=True).wait_for()
        playback("median","fr")
        button("4").click()
        main.get_by_text("2 / 12 réussies",exact=True).wait_for()
        fit()
        lang.select_option("en")
        search("classification","Teach a machine")
        main.get_by_text("Prediction · grape",exact=True).wait_for()
        playback("machine")
        main.get_by_label("Training melon").press("Home")
        main.get_by_text("Prediction · melon",exact=True).wait_for()
        fit()
        search("conversion","Compare conversion rates")
        main.get_by_label("Visits A").fill("24")
        main.get_by_text("Club A · 50%",exact=True).wait_for()
        main.get_by_label("Visits A").fill("1")
        main.get_by_text("Sign-ups cannot exceed",exact=False).wait_for()
        search("mae","Measure prediction errors")
        main.get_by_label("Prediction A").fill("10")
        main.get_by_text("Mean absolute error · 2",exact=True).wait_for()
        search("recall","Check a classifier")
        main.get_by_label("Spam missed").fill("0")
        main.get_by_text("Recall · 100%",exact=True).wait_for()
        fit()
        if width==1366:
            for term,title,answer in [
              ("programming","Think like a programmer","8"),
              ("phishing","Protect your accounts","Stop and ask a trusted adult"),
              ("classification","Teach a machine","Fruit type"),
              ("fairness","Fair tests for AI","Try unseen bikes of both colours"),
              ("hallucination","Check a generated answer","Consult a reliable independent source"),
              ("spreadsheet","Clean a spreadsheet","Unknown"),
              ("forecasts","From charts to forecasts","An estimate"),
              ("conversion","Compare conversion rates","30%"),
              ("mae","Measure prediction errors","3"),
              ("recall","Check a classifier","Recall")]:
                search(term,title)
                assert main.locator("#completion").count()==0
                challenge()
                button(answer).click()
            main.get_by_text("You completed all four paths!",exact=True).wait_for()
            button("Download certificate · PNG").wait_for()
            assert button("Download certificate · PNG").is_disabled()
            main.get_by_label("Certificate name").fill("Léo Test")
            with page.expect_download() as cert:
                button("Download certificate · PNG").click()
            content=cert.value.path().read_bytes()
            assert content.startswith(b"\x89PNG") and int.from_bytes(content[16:20],"big")==1800
            assert not page.evaluate("JSON.stringify(localStorage).includes('Léo Test')")
            if not live:
                open("/tmp/academy-preview31.png","wb").write(content)
            page.reload(wait_until="networkidle")
            main.get_by_label("Certificate name").wait_for()
            assert main.get_by_label("Certificate name").input_value()==""
            page.once("dialog",lambda dialog:dialog.accept())
            button("Clear progress").click()
            assert main.locator("#completion").count()==0
            print("Certificate unlocked after 12 challenges and 12 quizzes, downloaded and reset")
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
