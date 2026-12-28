"""Exercise plan comparison. Local runs need a disposable qa cluster on port 55437. Hosted mode is GET only."""
import os, secrets, subprocess, sys, time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3467"
server = None
if not live:
    if os.environ.get("TRUSTCLOUD_DISPOSABLE_POSTGRES")!="yes":
        raise SystemExit("Local plan comparison needs a disposable qa PostgreSQL cluster on port 55437")
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://qa@127.0.0.1:55437/qa_"+secrets.token_hex(12))
    # The pricing page deliberately withholds offers if BusinessConfig cannot be read.
    for args in [("push","--skip-generate"),("execute","--schema","prisma/schema.prisma","--file","scripts/configuration.sql")]:
        subprocess.run(["node_modules/.bin/prisma","db",*args],env=env,check=True,stdout=subprocess.DEVNULL)
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3467"],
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
        main=page.locator("main")
        def button(name):return main.get_by_role("button",name=name,exact=True)
        def label(name):return main.get_by_label(name,exact=True)
        def go(path):
            assert page.goto(origin+path,wait_until="load").status==200,path
            main.wait_for()
            page.wait_for_load_state("networkidle")
        def check():
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),page.url
            assert not errors,errors
        go("/pricing")
        main.get_by_text("Subscription checkout is not yet available.").wait_for()
        assert not main.locator('form[action*="checkout"]').count()
        calc=main.locator("#recording")
        calc.get_by_text("Within the storage estimate.",exact=True).wait_for()
        main.get_by_role("combobox",name="Capture schedule",exact=True).select_option("continuous")
        calc.get_by_text("75.6 GB recorded",exact=False).wait_for()
        main.get_by_role("combobox",name="Recording plan",exact=True).select_option(label="Business")
        calc.get_by_text("9,720 GB recorded",exact=False).wait_for()
        main.get_by_role("combobox",name="Resolution and codec",exact=True).select_option("1080p H.265")
        calc.get_by_text("19,440 GB recorded",exact=False).wait_for()
        label("Hours per camera daily").fill("25")
        calc.get_by_text("Check the figures",exact=False).wait_for()
        main.get_by_role("combobox",name="Capture schedule",exact=True).select_option("events")
        calc.get_by_text("67.5 GB recorded",exact=False).wait_for()
        assert "target margin" not in calc.inner_text()
        check()
        print(width,"event and continuous estimates, presets, limits and rate privacy passed")
        cards=main.locator("section[data-match]")
        assert cards.count()==3
        for i,(name,price) in enumerate([("Personal","4.99"),("Professional","9.99"),("Business","24.99")]):
            body=cards.nth(i).inner_text()
            assert name in body and "£"+price in body and "14 days free for eligible new subscribers." in body and "Renews automatically each month." in body
        def matches(*names):
            found=main.locator('section[data-match="true"] h2').all_inner_texts()
            assert found==list(names),found
            check()
        label("Storage (GB)").fill("10")
        matches("Personal","Professional","Business")
        label("Cameras").fill("2")
        matches("Professional","Business")
        label("Retention (days)").fill("31")
        matches("Business")
        label("Images per month").fill("51")
        matches()
        main.get_by_text("No listed plan",exact=False).wait_for()
        label("Images per month").fill("20.5")
        main.get_by_text("Use whole numbers",exact=False).wait_for()
        matches()
        button("Clear filters").click()
        label("Team seats").fill("5")
        matches("Business")
        label("Team seats").fill("6")
        matches()
        assert main.locator('a[href="/trust/pricing"]').count()
        go("/trust/pricing")
        main.get_by_role("heading",name="Free pilot limits").wait_for()
        assert "96 MB" in main.inner_text() and "256 MB" in main.inner_text()
        assert main.locator('a[href="/pricing"]').count()
        check()
        print(width,"plan values, minimums, invalid input, no match, reset, pilot limits and closed checkout passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
