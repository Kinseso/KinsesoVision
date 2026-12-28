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
        go("/browser")
        button("Kinseso").click()
        box=main.get_by_role("searchbox")
        box.fill("renewal")
        box.press("Enter")
        button("Apps").click()
        main.locator('a[href="/insurance"]').wait_for()
        button("Articles").click()
        main.locator('a[href="/blog/compare-cover"]').wait_for()
        button("Bookmark").click()
        button("＋ New tab").click()
        assert not box.input_value()
        page.evaluate("() => {window.open=(...args)=>window.opened=args}")
        for invalid in ["https://user@example.org","javascript:void(0)","http://example.org"]:
            box.fill(invalid)
            box.press("Enter")
            main.get_by_role("alert").wait_for()
            assert not page.evaluate("window.opened")
        box.fill("example.org/path")
        box.press("Enter")
        assert page.evaluate("window.opened")==["https://example.org/path","_blank","noopener,noreferrer"]
        button("Back").click()
        assert not box.input_value()
        button("Forward").click()
        assert box.input_value()=="example.org/path"
        button("Close tab").click()
        assert box.input_value()=="renewal"
        check()
        go("/browser")
        main.locator("summary").filter(has_text="Bookmarks").click()
        button("renewal").click()
        button("Remove").click()
        button("Clear tab history").click()
        assert not box.input_value() and button("Back").is_disabled()
        check()
        print(width,"search filters, tabs, navigation, bookmarks and address validation passed")
        go("/insurance")
        label("Provider").first.fill("=Synthetic")
        label("Annual premium (£)").first.fill("389.99")
        label("Other fees (£)").first.fill("10.01")
        with page.expect_download() as quote:button("Download quote A CSV").click()
        with quote.value.path().open(encoding="utf-8-sig") as handle:single=dict(csv.reader(handle))
        assert single["Quote reference"]==main.locator("article .kv-reference b").first.inner_text()
        assert single["Total for the year (GBP)"]=="400.00" and single["Provider"]=="'=Synthetic"
        assert single["Planning only"]=="No cover issued" and "Payments left" not in single
        main.get_by_role("combobox",name="Payment schedule").nth(1).select_option("monthly")
        label("Initial payment (£)").fill("100")
        label("Payments left").fill("11")
        label("Each payment (£)").fill("32.50")
        label("Other fees (£)").nth(1).fill("10")
        main.get_by_text("£67.50 above lowest").wait_for()
        with page.expect_download() as sheet:button("Download comparison CSV").click()
        with sheet.value.path().open(encoding="utf-8-sig") as handle:rows=list(csv.reader(handle))
        assert len(rows)==3 and rows[1][2]=="'=Synthetic" and rows[2][3:5]==["467.50","67.50"]
        refs=main.locator("article .kv-reference b").all_inner_texts()
        assert len(set(refs))==2 and all(r.startswith("INS-") for r in refs)
        assert [row[-1] for row in rows[1:]]==refs
        with page.expect_download() as quote:button("Download quote B CSV").click()
        with quote.value.path().open(encoding="utf-8-sig") as handle:single=dict(csv.reader(handle))
        assert single["Quote reference"]==refs[1] and single["Payments left"]=="11"
        assert single["Total for the year (GBP)"]=="467.50" and "Annual premium (£)" not in single
        check()
        main.get_by_role("combobox",name="Cover type").select_option("Home")
        assert not main.get_by_text("Yearly cost comparison").count()
        main.get_by_role("combobox",name="Cover type").select_option("Car")
        assert main.locator("article .kv-reference b").all_inner_texts()==refs
        label("Limits and exclusions").first.fill("Sample terms")
        assert main.locator("article .kv-reference b").all_inner_texts()==refs
        label("Annual premium (£)").first.fill("399")
        updated=main.locator("article .kv-reference b").all_inner_texts()
        assert updated[0]!=refs[0] and updated[1]==refs[1]
        button("Clear all entries").click()
        assert main.locator(".kv-reference").count()==0
        assert not main.get_by_text("Yearly cost comparison").count()
        button("Renewal").click()
        main.get_by_text("Before renewal").wait_for()
        button("Claim preparation").click()
        main.locator('a[href="/report"]').wait_for()
        button("Change vehicle").click()
        main.get_by_text("1. Replacement details").wait_for()
        for field,value in [("Current vehicle","Test car"),("Replacement make, model and year","Sample vehicle"),
                            ("Effective date and time","2027-03-09T10:30"),("Annual mileage","5000"),("Other changes","None")]:
            label(field).fill(value)
        main.get_by_role("combobox",name="Vehicle use").select_option("Delivery")
        label("Provider or sample quote label").fill("Test provider")
        main.get_by_role("combobox",name="Premium adjustment").select_option("credit")
        label("Adjustment before fees (£)").fill("75")
        label("Separate admin fee (£) · enter 0 if none").fill("20")
        vehicle_ref=main.locator(".kv-reference b").inner_text()
        assert vehicle_ref.startswith("INS-") and vehicle_ref not in refs
        button("Review change").click()
        assert main.locator(".kv-reference b").inner_text()==vehicle_ref
        label("Annual mileage").fill("6000")
        assert main.locator(".kv-reference").count()==0
        check()
        print(width,"quote costs, separation, clearing and planning tools passed")
        go("/arrival-partners")
        for n in ["0","1","2"]:
            main.get_by_role("combobox",name="Partner type").select_option(n)
            label("alias").check()
            button("Preview selected fields").click()
            main.get_by_text("Sample 01",exact=True).wait_for()
            assert not main.get_by_text("Unverified",exact=True).count()
            with page.expect_download() as sample:button("Download synthetic JSON").click()
            reply=json.loads(sample.value.path().read_text())
            assert reply["sandbox"] and reply["transmission"]=="none" and reply["fields"]=={"alias":"Sample 01"}
            assert reply["recipient"]==["Demo airline","Demo airport","Demo seaport"][int(n)]
            assert not any(reply[k] for k in ("identityVerified","checkIn","borderClearance"))
            button("Clear preview").click()
            assert not button("Download synthetic JSON").count()
            assert not main.get_by_text("Sample 01",exact=True).count()
        check()
        print(width,"synthetic travel preview passed")
        main=page.locator("#studio")
        go("/studio/local")
        main.get_by_text("Build a storyboard from a brief or script").click()
        label("Project brief").fill("60 second clothing launch for YouTube")
        main.get_by_text("16:9 · 4 scenes · 60 seconds").wait_for()
        main.get_by_role("combobox",name="Starting point").select_option("script")
        label("Script lines").fill("Line\n"*9)
        assert button("Use this storyboard").count()==0
        label("Script lines").fill("First line\nSecond line")
        button("Use this storyboard").click()
        assert main.get_by_role("textbox",name="Caption",exact=True).input_value()=="First line"
        label("Shot direction").fill("Sunlit window")
        with page.expect_download() as file:button("Save storyboard").click()
        draft=json.loads(file.value.path().read_text())
        assert draft["scenes"][0]["visual"]=="Sunlit window"
        assert draft["scenes"][1]["narration"]=="Second line"
        assert not any(x["approved"] for x in draft["scenes"])
        check()
        print(width,"safe CSV, scoped JSON, local template and edited script export passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
