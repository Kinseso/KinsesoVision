"""Local-only combined public example flows, without real providers, requests or storage."""
import os,secrets,subprocess,time,sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
if len(sys.argv)!=1 or os.getenv("TRUSTCLOUD_SYNTHETIC_BROWSER")!="yes":
    raise SystemExit("Explicit local synthetic browser required; no live mode")
if not Path(".next/BUILD_ID").is_file():raise SystemExit("Build exact local candidate first")
origin="http://localhost:3506"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,NEXTAUTH_SECRET=secrets.token_hex(36),
         VERCEL_ENV="development",DATABASE_URL="postgresql://fixture:fixture@127.0.0.1:65431/no_remote_access")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3506"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
    time.sleep(3)
    with sync_playwright() as pw:
        executable=os.getenv("CHROMIUM_EXECUTABLE")
        browser=pw.chromium.launch(**({"executable_path":executable} if executable else {}),args=["--no-sandbox","--disable-dev-shm-usage"])
        for width in (320,390,768,1366):
            ctx=browser.new_context(viewport={"width":width,"height":844},service_workers="block")
            page=ctx.new_page();page.set_default_timeout(18000)
            denied=[];errors=[];feature_calls=[]
            def route_handler(route):
                req=route.request;url=req.url
                if any(part in url for part in ["/api/v1/care-staffing","/api/v1/care-operations"]):feature_calls.append((req.method,urlsplit(url).path))
                if req.method!="GET" or not url.startswith((origin+"/","blob:","data:")):
                    denied.append((req.method,urlsplit(url).path));return route.abort()
                route.continue_()
            ctx.route("**/*",route_handler)
            page.on("pageerror",lambda e:errors.append(str(e)))
            assert page.goto(origin+"/health").ok
            page.wait_for_load_state("networkidle")
            storage=page.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")
            family=page.get_by_role("region",name="Family care enquiry planner (fictional preview)")
            staff=page.get_by_role("region",name="Care organisations and temporary staffing")
            expect(page.get_by_role("button",name="Review care request",exact=True)).to_be_disabled()
            expect(page.get_by_role("link",name="Open Care Operations Hub",exact=True)).to_have_attribute("href","/health/care-operations")
            family.get_by_role("radio",name="Home visits").check()
            family.get_by_role("button",name="Continue",exact=True).click()
            family.get_by_label("Meal preparation",exact=True).check()
            family.get_by_label("Minutes per visit",exact=True).select_option("90")
            family.get_by_label("Visits per week",exact=True).select_option("5")
            family.get_by_text("Illustrative weekly visiting hours: 7.5",exact=True).wait_for()
            family.get_by_role("button",name="Continue",exact=True).click()
            family.get_by_role("radio",name="Example home visiting provider B",exact=False).check()
            family.get_by_role("button",name="Continue",exact=True).click()
            family.get_by_text("90 minutes per visit · 5 visits per week · 7.5 weekly hours",exact=False).wait_for()
            family.get_by_text("Example home visiting provider B",exact=True).wait_for()
            family.get_by_role("button",name="Edit preferences",exact=True).click()
            family.get_by_label("Example UK region",exact=True).select_option("London")
            family.get_by_label("Routine support",exact=True).check()
            family.get_by_role("button",name="Continue",exact=True).click()
            family.get_by_text("No fictional matches.",exact=False).wait_for()
            family.get_by_role("button",name="Continue",exact=True).click()
            family.get_by_text("None selected",exact=True).wait_for()
            family.get_by_role("button",name="Cancel and clear",exact=True).click()
            family.get_by_role("radio",name="Residential care",exact=True).check()
            family.get_by_role("button",name="Continue",exact=True).click()
            family.get_by_label("Companionship",exact=True).check()
            family.get_by_label("Daily living support",exact=True).check()
            family.get_by_label("Residential placement duration",exact=True).select_option("Long-term placement")
            family.get_by_role("button",name="Continue",exact=True).click()
            family.get_by_role("radio",name="Example residential provider A",exact=False).check()
            family.get_by_role("button",name="Continue",exact=True).click()
            family.get_by_text("Long-term placement",exact=False).wait_for()
            family.get_by_text("Example residential provider A",exact=True).wait_for()
            family.get_by_role("button",name="Cancel and clear",exact=True).click()
            staff.get_by_label("Example organisation type").select_option("Staffing agency")
            staff.get_by_role("button",name="Review sample registration",exact=True).click()
            staff.get_by_text("Sample draft: Staffing agency",exact=False).wait_for()
            expect(staff.get_by_role("button",name="Review sample staffing enquiry",exact=True)).to_be_disabled()
            staff.get_by_label("Example staffing site").select_option("Domiciliary care company")
            staff.get_by_label("Sample staff per shift").select_option("3")
            staff.get_by_label("Sample day 1",exact=True).check()
            staff.get_by_label("Sample day 3",exact=True).check()
            staff.get_by_label("References and appropriate safeguarding checks").check()
            staff.get_by_text("2 sample shifts · 48 hypothetical staff-hours",exact=True).wait_for()
            staff.get_by_role("button",name="Review sample staffing enquiry",exact=True).click()
            staff.get_by_text("No actual agency notified",exact=False).wait_for()
            staff.get_by_role("button",name="Clear staffing examples",exact=True).click()
            expect(staff.get_by_role("button",name="Review sample staffing enquiry",exact=True)).to_be_disabled()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
            assert page.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")==storage
            page.reload();family.get_by_text("Choose a care setting",exact=True).wait_for()
            expect(family.get_by_role("radio",name="Home visits",exact=True)).to_be_checked()
            expect(staff.get_by_label("Example organisation type")).to_have_value("Residential care home")
            expect(page.get_by_role("button",name="Review care request",exact=True)).to_be_disabled()
            assert not feature_calls and not denied and not errors,(feature_calls,denied,errors)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
            ctx.close()
            print(width,"combined fictional family residential/home and staffing registration/enquiry, reset, no requests/storage/overflow passed",flush=True)
        check=browser.new_context().request
        response=check.get(origin+"/api/v1/care-staffing")
        assert response.json()=={"enabled":False,"mode":"example-only"} and "no-store" in response.headers.get("cache-control","")
        for method in ("POST","PATCH","DELETE"):
            assert check.fetch(origin+"/api/v1/care-staffing",method=method,data={"example":True}).status==403
        assert check.get(origin+"/api/v1/care-operations?mode=residential").status==401
        assert check.get(origin+"/api/v1/care-operations?mode=home-visit").status==401
        assert check.get(origin+"/api/v1/care").json()=={"enabled":False}
        browser.close()
finally:
    server.terminate()
    try:server.wait(timeout=12)
    except subprocess.TimeoutExpired:server.kill();server.wait()
