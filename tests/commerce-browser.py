"""Exercises public planning tools with synthetic inputs and no server writes."""
import json, csv, os, secrets, subprocess, sys, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3460"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3460"],
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)
try:
 with sync_playwright() as pw:
    proxy=os.getenv("HTTPS_PROXY") if live else None
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
    for width in (390,1366):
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
        def label(name):return main.get_by_label(name,exact=True)
        def go(path):
            assert page.goto(origin+path,wait_until="load").status==200,path
            main.wait_for()
            page.wait_for_load_state("networkidle")
        def check():
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),page.url
            assert not errors,errors
        def download(name):
            with page.expect_download() as d:button(name).click()
            return d.value.path().read_text(encoding="utf-8-sig")
        go("/fashion")
        button("Pine").click()
        main.get_by_role("combobox",name="Jacket size").select_option("L · 108 cm")
        main.get_by_role("combobox",name="Tote colour").select_option("Sand")
        button("Show inches").click()
        main.get_by_text("Sample chest · 42.5 in").wait_for()
        svg=download("Save look SVG")
        assert "Pine" in svg and "Sand" in svg and "<script" not in svg
        button("Add look to plan").click()
        button("Review plan").click()
        estimate=download("Download estimate")
        def read_estimate():
            rows=list(csv.reader(download("Download estimate").splitlines()))
            ref=main.locator(".kv-reference b").first.inner_text()
            assert ref.startswith("MKT-") and rows[0][-1]=="Quote reference"
            assert all(r[-1]==ref for r in rows[1:])
            return [r[:-1] for r in rows],ref
        contents,original_ref=read_estimate()
        assert "83.50" in estimate and "108 cm" in estimate and "Sand" in estimate
        main.get_by_text("Save or reopen a plan",exact=True).click()
        saved=download("Save plan file")
        plan=json.loads(saved)
        assert set(plan)=={"format","lines"} and len(plan["lines"])==2
        assert all(set(line)=={"id","qty","option"} for line in plan["lines"])
        def upload(raw):
            label("Open plan file").set_input_files({"name":"plan.json","mimeType":"application/json","buffer":raw.encode()})
        upload('{"format":"kinseso-plan-v1","lines":[]}')
        main.get_by_role("alert").wait_for()
        assert download("Download estimate")==estimate
        upload(saved)
        button("Discard preview").click()
        label("Spending limit (£)").fill("85")
        main.get_by_text("Compare example network fees",exact=True).click()
        main.get_by_text("£0.50 over budget after fees",exact=True).wait_for()
        label("BTC fee (£)").fill("1001")
        main.get_by_role("alert").wait_for()
        label("BTC fee (£)").fill("0.01")
        main.get_by_text("£1.49 remaining after fees",exact=True).wait_for()
        def review():
            main.get_by_text("Crypto payment simulator",exact=False).click()
            button("Review simulated quote").click()
        review()
        btc=main.locator("details .kv-reference b").inner_text()
        assert btc.startswith("PAY-")
        main.get_by_text("0.00149107 BTC",exact=False).wait_for()
        main.get_by_role("combobox",name="Demo currency").select_option("ETH")
        assert not button("Confirm simulation").count()
        button("Review simulated quote").click()
        assert main.locator("details .kv-reference b").inner_text()!=btc
        button("Confirm simulation").click()
        main.get_by_text("Simulation finished.",exact=False).wait_for()
        main.locator('select[aria-label^="Quantity for jacket"]').select_option("2")
        assert not button("Confirm simulation").count()
        check()
        go("/marketplace")
        main.get_by_role("button",name="My plan").click()
        main.get_by_text("Save or reopen a plan",exact=True).click()
        upload(saved)
        button("Use imported choices").click()
        reopened,new_ref=read_estimate()
        assert reopened==contents and new_ref!=original_ref
        main.locator('select[aria-label^="Quantity for jacket"]').select_option("2")
        upload(saved)
        button("Replace current selections").click()
        replaced,last_ref=read_estimate()
        assert replaced==contents and last_ref!=new_ref
        button("Clear selections").click()
        button("Browse the catalogue").click()
        label("Category").select_option("Services")
        button("Add to plan").first.click()
        button("Review plan").click()
        review()
        button("Cancel quote").click()
        assert not button("Confirm simulation").count()
        check()
        print(width,"fashion design, export and goods and service simulations passed")
        go("/crypto")
        main.get_by_role("combobox",name="Price path").select_option("Flat")
        assert main.get_by_text("£599.40",exact=True).count()==2
        data=download("Download scenario CSV")
        assert len(data.splitlines())==14 and list(csv.reader(data.splitlines()))[-1]==["Flat","12","100","600","599.4","599.4"]
        label("Monthly amount (£)").fill("-100")
        assert not button("Download scenario CSV").count()
        assert not page.locator("iframe#paper").count()
        check()
        go("/kinseso-token")
        button("A cash deposit").click()
        assert button("Use 25 points for gold").is_disabled()
        button("Nothing of monetary value").click()
        button("The badge on this page").click()
        button("Use 25 points for gold").click()
        main.get_by_text("Gold edition unlocked",exact=False).wait_for()
        button("Reset demo").click()
        assert button("Use 25 points for gold").is_disabled()
        check()
        go("/arrival-partners")
        for n in ["0","1","2"]:
            main.get_by_role("combobox",name="Partner type").select_option(n)
            label("alias").check()
            button("Preview selected fields").click()
            main.get_by_text("Sample 01",exact=True).wait_for()
            assert not main.get_by_text("Unverified",exact=True).count()
            button("Clear preview").click()
            assert not main.get_by_text("Sample 01",exact=True).count()
        check()
        print(width,"scenarios, token and synthetic travel preview passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
