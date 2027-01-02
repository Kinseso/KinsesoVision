"""Loopback-only public insurance worksheet test. Synthetic inputs; no real providers."""
import os,secrets,subprocess,time,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
if len(sys.argv)!=1 or os.getenv("TRUSTCLOUD_SYNTHETIC_BROWSER")!="yes":
    raise SystemExit("Explicit local synthetic browser required; no live mode")
if not Path(".next/BUILD_ID").is_file():raise SystemExit("Build exact local candidate first")
origin="http://localhost:3477"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,NEXTAUTH_SECRET=secrets.token_hex(36),
         VERCEL_ENV="development",DATABASE_URL="postgresql://fixture:fixture@127.0.0.1:65431/no_remote_access")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3477"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
    time.sleep(3)
    with sync_playwright() as pw:
        executable=os.getenv("CHROMIUM_EXECUTABLE")
        browser=pw.chromium.launch(**({"executable_path":executable} if executable else {}),args=["--no-sandbox","--disable-dev-shm-usage"])
        for width in (320,390,1366):
            context=browser.new_context(viewport={"width":width,"height":850},service_workers="block")
            unexpected=[]
            def guard(route):
                if route.request.method=="GET" and route.request.url==origin+"/api/auth/session":return route.fulfill(json={})
                if route.request.method=="GET" and route.request.url.startswith(origin+"/api/v1/support"):return route.fulfill(json={"tickets":[],"staff":False,"signedIn":False,"ready":True,"count":0})
                if route.request.url.startswith(origin+"/api/v1/"):
                    unexpected.append(("blocked API",route.request.url.split("?")[0]));return route.abort()
                if route.request.url.startswith((origin+"/","data:","blob:")) and route.request.method=="GET":return route.continue_()
                unexpected.append((route.request.method,route.request.url.split("?")[0]))
                route.abort()
            context.route("**/*",guard)
            page=context.new_page()
            page.set_default_timeout(18000)
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            assert page.goto(origin+"/insurance").ok
            main=page.locator("main.suite")
            old=main.locator("article").filter(has=page.get_by_role("heading",name="Quote A",exact=True))
            old.get_by_label("Annual premium (£)",exact=True).fill("120")
            old.get_by_label("Other fees (£)",exact=True).fill("0")
            expect(old.get_by_text("Total for the year · £120.00",exact=True)).to_be_visible()
            main.get_by_role("button",name="Renewal",exact=True).click()
            main.get_by_label("Renewal date").fill("2035-02-01")
            expect(main.get_by_role("button",name="Save calendar reminder")).to_be_visible()
            main.get_by_role("button",name="Compare",exact=True).click()
            expect(old.get_by_label("Annual premium (£)",exact=True)).to_have_value("120")
            main.get_by_role("button",name="International comparison",exact=True).click()
            sheet=main.get_by_role("region",name="International like-for-like comparison · Car")
            storage=page.evaluate("JSON.stringify(localStorage)")
            def quote(letter,currency,premium):
                q=sheet.get_by_role("article",name="International quote "+letter)
                q.get_by_label("Policy issuing country or territory").select_option("GB")
                q.get_by_label("Policy currency").select_option(currency)
                q.get_by_label("Policy term start date").fill("2035-02-01")
                q.get_by_label("Policy term end date").fill("2036-02-01")
                q.get_by_label("Price source (entered by you)").select_option("Written quote")
                q.get_by_label("Quote expiry date (as shown in document)").fill("2035-01-31")
                q.get_by_label("Premium for the whole term").fill(premium)
                q.get_by_label("Separate fees / taxes for this term (enter 0 if none)").fill("0.05")
                return q
            a=quote("A","GBP","100.05")
            b=quote("B","GBP","100.15")
            c=quote("C","USD","50")
            group=sheet.get_by_role("article",name="Comparable price groups")
            expect(group.get_by_text("Quote B: GBP 100.20 · difference from lowest entered amount GBP 0.10",exact=False)).to_be_visible()
            assert "Quote C:" not in group.inner_text()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            page.once("dialog",lambda dialog:dialog.dismiss())
            b.get_by_label("Policy currency").select_option("USD")
            expect(b.get_by_label("Policy currency")).to_have_value("GBP")
            page.once("dialog",lambda dialog:dialog.accept())
            b.get_by_label("Policy currency").select_option("USD")
            expect(b.get_by_label("Premium for the whole term")).to_have_value("")
            expect(group.get_by_text("No two entries currently share all comparison conditions.",exact=False)).to_be_visible()
            a.locator("summary",has_text="Cover and document questions").click()
            a.get_by_label("Total excess per claim",exact=False).fill("0")
            a.get_by_label("Waiting period in days",exact=False).fill("0")
            benefit=a.get_by_role("group",name="Third-party liability")
            benefit.get_by_label("Coverage status").select_option("included")
            benefit.get_by_label("Monetary limit").select_option("amount")
            benefit.get_by_label("Limit amount").fill("0")
            with page.expect_download() as file:
                sheet.get_by_role("button",name="Download entered comparison CSV").click()
            csv=file.value.path().read_text(encoding="utf-8-sig")
            assert "GBP 100.10" in csv and "USD 50.05" in csv and "Not compared" in csv and "Manual planning only" in csv
            assert page.evaluate("JSON.stringify(localStorage)")==storage
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            page.once("dialog",lambda dialog:dialog.accept())
            main.get_by_role("button",name="Clear all entries").click()
            expect(a.get_by_label("Premium for the whole term")).to_have_value("")
            main.get_by_role("button",name="Compare",exact=True).click()
            expect(old.get_by_label("Annual premium (£)",exact=True)).to_have_value("")
            assert not errors,errors
            assert not unexpected,unexpected
            context.close()
            print(width,"legacy tabs, exact international price, mixed currency, explicit clearing, cover questions, CSV, privacy and responsive view passed",flush=True)
        browser.close()
finally:
    server.terminate();server.wait(timeout=12)
