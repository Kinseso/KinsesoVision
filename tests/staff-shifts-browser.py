"""Local-only UI smoke with intercepted synthetic session/API; not real auth or persistence."""
import json,os,secrets,subprocess,time,sys
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright,expect
if len(sys.argv)!=1 or os.getenv("TRUSTCLOUD_SYNTHETIC_BROWSER")!="yes":
    raise SystemExit("Set TRUSTCLOUD_SYNTHETIC_BROWSER=yes; no live mode")
if not Path(".next/BUILD_ID").is_file():raise SystemExit("Build exact candidate first")
origin="http://localhost:3502"; endpoint=origin+"/api/v1/staff-shifts"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,
         NEXTAUTH_SECRET=secrets.token_hex(36),VERCEL_ENV="development",
         DATABASE_URL="postgresql://fixture:fixture@127.0.0.1:65431/no_remote_access")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3502"],env=env,
                        stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
    time.sleep(3)
    with sync_playwright() as pw:
        executable=os.getenv("CHROMIUM_EXECUTABLE")
        browser=pw.chromium.launch(**({"executable_path":executable} if executable else {}),args=["--no-sandbox","--disable-dev-shm-usage"])
        # Real guest UI and anonymous HTTP; never a real account or database.
        guest=browser.new_context(viewport={"width":320,"height":844},service_workers="block")
        guest.route("**/*",lambda r:r.continue_() if r.request.url.startswith((origin+"/","blob:","data:")) else r.abort())
        assert guest.request.get(endpoint+"?from=2027-01-04&to=2027-01-05").status==401
        page=guest.new_page();assert page.goto(origin+"/health/staff-shifts").ok
        page.get_by_text("Sign in to keep your own rota and worked-time records.",exact=True).wait_for()
        guest.close()
        for width in (320,390,768,1366):
            ctx=browser.new_context(viewport={"width":width,"height":844},service_workers="block",accept_downloads=True)
            ctx.add_init_script("window.localStorage.clear()")
            # Mock session/API only. Targeted unit route tests separately execute actual auth/owner checks with mocked Prisma.
            owner="fictional-"+str(width); rows=[]; requests=[]; session_changed=False
            def route_handler(route):
                req=route.request;url=req.url
                if not url.startswith((origin+"/","blob:","data:")):return route.abort()
                if url.startswith(origin+"/api/auth/session"):
                    return route.fulfill(json={"user":{"id":owner,"name":"Fictional worker","email":owner+"@example.invalid"},"expires":"2099-01-01T00:00:00Z"})
                if not url.startswith(endpoint):return route.continue_()
                assert req.headers.get("x-kv-shift-session")==owner
                if session_changed:return route.fulfill(status=409,json={"message":"Your session changed. Reload before continuing."})
                if req.method=="GET":
                    q=parse_qs(urlsplit(url).query); period={"from":q["from"][0],"to":q["to"][0]}
                    if q.get("format")==["csv"]:
                        return route.fulfill(content_type="text/csv",body="Synthetic export,Earlier revision\r\n")
                    approved=rows[0]["data"]["approved"] if rows else None
                    totals=dict(scheduled=660 if rows else 0,actual=720 if rows else 0,
                                approved=approved or 0,actualWithApproval=720 if approved is not None else 0,
                                approvedCount=int(approved is not None),extra=0,unrecorded=0,
                                rotaDifference=60 if rows else 0,approvalDifference=720-approved if approved is not None else None)
                    return route.fulfill(json={"entries":rows,"totals":totals,"period":period})
                assert req.method=="POST"
                body=req.post_data_json;requests.append(body)
                if body["action"]=="create":
                    assert body["data"]["zone"]=="Europe/London"
                    assert body["data"]["scheduled"]["paidBreak"]==30
                    assert body["data"]["scheduled"]["unpaidBreak"]==60
                    assert body["data"]["actual"]["end"]=={"local":"2027-01-05T09:00","offset":"+00:00"}
                    assert body["data"]["approved"]==660
                    row={"id":body["id"],"data":body["data"],"revision":1,"history":[],"changed":"2027-01-02T12:00:00.000Z"};rows.append(row)
                    return route.fulfill(json={"entry":row})
                assert body["id"]==rows[0]["id"]
                if body["action"]=="edit":
                    assert body["revision"]==1 and body["data"]["approved"]==600
                    old=rows[0];rows[0]={**old,"data":body["data"],"revision":2,
                        "history":[{k:old[k] for k in ("revision","changed","data")}], "changed":"2027-01-02T12:01:00.000Z"}
                    return route.fulfill(json={"entry":rows[0]})
                assert body["action"]=="delete" and body["revision"]==2
                rows.clear()
                return route.fulfill(json={"deleted":True})
            ctx.route("**/*",route_handler)
            page=ctx.new_page();page.set_default_timeout(15000);errors=[]
            page.on("pageerror",lambda error:errors.append(str(error)))
            assert page.goto(origin+"/health/staff-shifts").ok
            ledger=page.get_by_role("region",name="My private rota and worked hours")
            ledger.get_by_text("No shifts in this period.",exact=True).wait_for()
            expect(ledger.get_by_role("button",name="Save shift",exact=True)).to_be_disabled()
            ledger.get_by_label("IANA time zone").fill("Europe/London")
            ledger.get_by_label("From date",exact=True).fill("2027-01-04")
            ledger.get_by_label("To date (inclusive)",exact=True).fill("2027-01-05")
            ledger.get_by_role("button",name="Review period").click()
            ledger.get_by_text("Showing 2027-01-04 to 2027-01-05.",exact=False).wait_for()
            for prefix,end in [("Scheduled","08:00"),("Actual","09:00")]:
                ledger.get_by_label(prefix+" start local date and time").fill("2027-01-04T20:00")
                ledger.get_by_label(prefix+" end local date and time").fill("2027-01-05T"+end)
                ledger.get_by_label(prefix+" unpaid break minutes").fill("60")
                ledger.get_by_label(prefix+" paid break minutes").fill("30")
                expect(ledger.get_by_label(prefix+" end UTC offset")).to_have_value("+00:00")
            ledger.get_by_label("Approved minutes",exact=False).fill("660")
            ledger.get_by_role("button",name="Save shift",exact=True).click()
            ledger.get_by_text("Shift · 2027-01-04 · revision 1",exact=True).wait_for()
            expect(ledger.get_by_text("Net 12 h 00 min",exact=False)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
            ledger.get_by_role("button",name="Amend shift").click()
            ledger.get_by_label("Approved minutes",exact=False).fill("600")
            ledger.get_by_role("button",name="Save amendment").click()
            ledger.get_by_text("Shift · 2027-01-04 · revision 2",exact=True).wait_for()
            ledger.get_by_text("Earlier revisions (1)",exact=True).click()
            ledger.get_by_text("Self-entered approved: 11 h 00 min",exact=False).wait_for()
            with page.expect_download() as download:
                ledger.get_by_role("button",name="Download my records and revisions (CSV)").click()
            assert download.value.suggested_filename=="private-shift-ledger.csv"
            assert "Earlier revision" in download.value.path().read_text()
            saved=rows[0]
            page.once("dialog",lambda d:d.dismiss())
            ledger.get_by_role("button",name="Delete shift").click();assert len(requests)==2
            page.once("dialog",lambda d:d.accept())
            ledger.get_by_role("button",name="Delete shift").click()
            ledger.get_by_text("No shifts in this period.",exact=True).wait_for()
            assert len(requests)==3 and not rows
            # Simulate a stale tab with a loaded old report; when the session-bound read is rejected, clear all private report/draft UI.
            rows.append(saved)
            ledger.get_by_role("button",name="Review period").click()
            ledger.get_by_text("Shift · 2027-01-04 · revision 2",exact=True).wait_for()
            session_changed=True
            ledger.get_by_role("button",name="Review period").click()
            page.get_by_text("Your account session changed. Private information has been cleared from this view. Reload before continuing.",exact=True).wait_for()
            assert not ledger.count() and not page.get_by_text("Shift · 2027-01-04 · revision 2",exact=True).count()
            assert not errors,errors
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
            print(width,"actual Chromium synthetic fixture UI create/amend/download/delete, stale-session clearing and reflow passed",flush=True)
            ctx.close()
        browser.close()
finally:
    server.terminate()
    try:server.wait(timeout=10)
    except subprocess.TimeoutExpired:server.kill();server.wait()
