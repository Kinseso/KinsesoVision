"""Exercises public planning tools with synthetic inputs and no server writes."""
import json, csv, os, secrets, subprocess, sys, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3472"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3472"],
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)
try:
 with sync_playwright() as pw:
    proxy=os.getenv("HTTPS_PROXY") if live else None
    executable=os.getenv("CHROMIUM_EXECUTABLE") or ("/usr/bin/chromium" if live else None)
    browser=pw.chromium.launch(**({"executable_path":executable} if executable else {}),proxy={"server":proxy} if proxy else None)
    for width in (390,1366):
        page=browser.new_page(viewport=dict(width=width,height=850),service_workers="block")
        page.set_default_timeout(18000)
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
        def save(name):
            with page.expect_download() as d:button(name).click()
            return {"name":"example.care","mimeType":"application/octet-stream","buffer":d.value.path().read_bytes()}
        def password(p):
            label("File passphrase (12 or more characters)").fill(p)
        def load(file,p):
            password(p)
            label("Open a care file").set_input_files(file)
        def quote(name,rate,total,agency=False):
            label("Agency name").fill(name)
            label("Quoted rate (£)").fill(rate)
            main.get_by_text("Estimated full cost · "+total,exact=True).wait_for()
            if agency:label("I can cover the requested period and have included all fees.").check()
            button("Prepare quote file" if agency else "Add to comparison").click()
        pw1,pw2,pw3=[secrets.token_hex(12) for i in range(3)]
        go("/health")
        assert button("Review care request").is_disabled()
        label("First day").fill("2035-03-01")
        expect(label("Last day included")).to_have_value("2035-03-14",timeout=10000)
        label("Evening").check()
        label("Companionship").check()
        label("Meals and drinks").check()
        main.get_by_text("14 scheduled days · 28 visits · 28 hours",exact=True).wait_for()
        button("Weekdays").click()
        main.get_by_text("10 scheduled days · 20 visits · 20 hours",exact=True).wait_for()
        button("Every day").click()
        check()
        button("Review care request").click()
        main.get_by_text("Care request · Dad",exact=True).wait_for()
        main.get_by_role("combobox",name="Price basis").select_option("Hour")
        quote("Agency One","25","£700.00")
        password(pw1)
        private=save("Save private copy")
        password(pw2)
        assert button("Download agency request").is_disabled()
        label("I have authority and permission to share the selected care needs and dates.").check()
        request=save("Download agency request")
        check()
        go("/health")
        load(request,pw1)
        main.get_by_text("Could not open this file.",exact=False).wait_for()
        load(request,pw2)
        main.get_by_text("Agency · Prepare a quote",exact=True).wait_for()
        assert "Agency One" not in main.inner_text()
        quote("Agency Two","650","£650.00",True)
        password(pw3)
        reply=save("Download agency quote")
        check()
        go("/health")
        load(private,pw1)
        main.get_by_text("Agency One",exact=True).wait_for()
        load(reply,pw3)
        main.get_by_text("Agency Two",exact=True).wait_for()
        label("Budget for all dates (£) · optional").fill("675")
        main.get_by_text("£25.00 over budget",exact=True).wait_for()
        main.get_by_text("£25.00 under budget",exact=True).wait_for()
        main.get_by_text("£50.00 above lowest",exact=False).wait_for()
        check()
        assert main.inner_text().index("Agency Two")<main.inner_text().index("Agency One")
        load(reply,pw3)
        main.get_by_text("This quote is already listed.",exact=True).wait_for()
        button("Edit care request").click()
        main.get_by_role("combobox",name="Care arrangement").select_option("Live-in care")
        assert not label("Evening").count()
        button("Review care request").click()
        load(reply,pw3)
        main.get_by_text("This quote does not match",exact=False).wait_for()
        button("Clear care planner").click()
        assert not label("First day").input_value()
        check()
        print(width,"Care schedule, encrypted family and agency files, quote comparison, invalid files and clearing passed")
        page.close()
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=10)
