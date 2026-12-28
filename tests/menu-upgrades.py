"""Exercises public planning tools with synthetic inputs and no server writes."""
import csv, os, secrets, subprocess, sys, time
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
        context=browser.new_context(viewport=dict(width=width,height=850),service_workers="block")
        page=context.new_page()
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
        assert page.goto(origin+"/",wait_until="networkidle").ok
        home=page.locator(".kv-dir:has(.kv-intro)")
        box=home.get_by_role("searchbox")
        box.fill("temporary")
        home.get_by_role("button",name="Clear",exact=True).click()
        assert box.evaluate("node=>node===document.activeElement")
        box.fill("pilot-créative")
        assert home.locator(".kv-grid a").count()==1
        home.get_by_label("Service category").select_option("Explore")
        home.get_by_role("button",name="Clear search",exact=True).click()
        assert home.locator(".kv-grid a").count()==56
        home.get_by_role("button",name="Pin Fashion",exact=True).press("Space")
        shortcuts=home.locator(".kv-pinned a")
        assert shortcuts.first.get_attribute("href")=="/fashion"
        for name in ["Food","Salon","Beauty","Orders","Marketplace"]:
            home.get_by_role("button",name="Pin "+name,exact=True).click()
        assert home.get_by_role("button",name="Pin Dashboard",exact=True).is_disabled()
        assert shortcuts.count()==6
        check()
        page.reload(wait_until="networkidle")
        shortcuts.first.wait_for()
        assert shortcuts.count()==6
        page.locator(".kv-launch summary").click()
        menu=page.locator(".kv-launch .kv-dir")
        assert menu.locator(".kv-pinned a").count()==6
        menu.get_by_role("button",name="Clear shortcuts").click()
        assert shortcuts.count()==0
        page.keyboard.press("Escape")
        assert not menu.is_visible()
        check()
        go("/test-centre")
        other=page.context.new_page()
        other.route("**/*",intercept)
        other.set_default_timeout(12000)
        assert other.goto(origin+"/test-centre",wait_until="networkidle").ok
        def synced(tab,title,result):
            tab.wait_for_function("([label,value])=>document.querySelector('select[aria-label='+JSON.stringify(label)+']')?.value===value",arg=[title+" result",result])
        label("Fashion result").select_option("Needs work")
        synced(other,"Fashion","Needs work")
        other.get_by_label("Social Hub result",exact=True).select_option("Needs work")
        synced(page,"Social Hub","Needs work")
        label("Food result").select_option("Passed")
        synced(other,"Food","Passed")
        page.reload(wait_until="networkidle")
        main.get_by_role("combobox",name="Show results",exact=True).select_option("Needs work")
        assert main.locator("article").count()==2
        main.get_by_role("combobox",name="Service group",exact=True).select_option("Explore")
        assert main.locator("article").count()==1
        rows=list(csv.reader(download("Download visible checks (1)").splitlines()))
        assert len(rows)==2 and rows[1][:4]==["Explore","Fashion","/fashion","Needs work"]
        button("Clear filters").click()
        button("Hide passed tests").click()
        assert main.locator("article").count()==55
        button("Reset results").click()
        synced(other,"Food","Untested")
        synced(other,"Social Hub","Untested")
        other.close()
        assert main.locator("article").count()==56
        check()
        print(width,"directory, category, shortcut persistence and filtered checks passed")
        go("/health")
        for activity,hours,energy in [("Walk","8","High"),("Cycle","6","Moderate")]:
            label("Activity (required)").fill(activity)
            label("Sleep hours (required)").fill(hours)
            main.get_by_role("combobox",name="Energy level",exact=True).select_option(energy)
            button("Add entry").click()
        main.get_by_text("7.0 h",exact=True).wait_for()
        label("Filter by Energy level").select_option("High")
        button("Edit entry").click()
        label("Sleep hours (required)").fill("7.5")
        button("Save changes").click()
        label("Search entries").fill("walk")
        report=download("Download CSV")
        assert "Walk" in report and "7.5" in report and "Cycle" not in report
        check()
        button("Clear all").click()
        assert not button("Download CSV").count()
        go("/roadmap")
        label("Milestone (required)").fill("=demo")
        label("Owner role (required)").fill("Reviewer")
        main.get_by_role("combobox",name="Status",exact=True).select_option("Blocked")
        button("Add entry").click()
        label("Filter by Status").select_option("Blocked")
        assert "'=demo" in download("Download CSV")
        check()
        button("Remove entry").click()
        print(width,"health and roadmap passed")
        go("/map")
        label("Starting place").fill("Start & station")
        label("Destination").fill("Finish")
        for i in (1,2):
            button("Add stop").click()
            label("Stop "+str(i)).fill("Park "+str(i))
        button("Move stop 2 earlier").click()
        button("Reverse route").click()
        href=main.locator('a[href^="https://www.google.com/maps/"]').get_attribute("href")
        query=parse_qs(urlsplit(href).query)
        assert query["origin"]==["Finish"] and query["destination"]==["Start & station"]
        assert query["waypoints"]==["Park 1|Park 2"]
        assert "Park 2" in download("Download itinerary")
        check()
        go("/browser")
        button("Kinseso").click()
        main.get_by_role("searchbox").fill("renewal")
        main.get_by_role("searchbox").press("Enter")
        button("Apps").click()
        main.locator('a[href="/insurance"]').wait_for()
        button("Articles").click()
        main.locator('a[href="/blog/compare-cover"]').wait_for()
        assert not main.locator('a[href="/insurance"]').count()
        button("Exact phrase").click()
        check()
        print(width,"maps and local search passed")
        for route in ("food","beauty","salon","fashion","marketplace"):
            go("/"+route)
            button("Add to plan").first.click()
            button("Review plan").click()
            main.locator('select[aria-label^="Quantity for"]').select_option("2")
            label("Spending limit (£)").fill("1")
            main.locator("output").filter(has_text="Estimated total").filter(has_text="over budget").wait_for()
            assert not button("Place test order").count() and "Place test order" not in main.inner_text()
            estimate=download("Download estimate")
            assert "Estimated total" in estimate
            if route=="food":
                assert "17.50" in estimate
                button("Continue browsing").click()
                label("Category").select_option("Fashion")
                button("Add to plan").first.click()
                button("Review plan").click()
                assert "81.50" in download("Download estimate")
            check()
            button("Clear selections").click()
            assert not button("Download estimate").count()
            print(width,route,"guest estimate passed")
        check()
        context.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
