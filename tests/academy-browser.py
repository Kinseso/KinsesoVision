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
        assert page.goto(origin+"/academy",wait_until="networkidle").ok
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
        button("4").click()
        main.get_by_text("2 / 9 réussies",exact=True).wait_for()
        fit()
        lang.select_option("en")
        search("classification","Teach a machine")
        main.get_by_text("Prediction · grape",exact=True).wait_for()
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
        print(width,"tutor, progress, language, classifier, forecast, validation and download passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
