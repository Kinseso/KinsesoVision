"""Actual local Chromium, intercepted fictional sessions/API; never real account/PG."""
import os,secrets,subprocess,time,sys
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright,expect
if len(sys.argv)!=1 or os.getenv("TRUSTCLOUD_SYNTHETIC_BROWSER")!="yes":
    raise SystemExit("Explicit local synthetic browser required")
if not Path(".next/BUILD_ID").is_file():raise SystemExit("Build local release candidate first")
origin="http://localhost:3504";endpoint=origin+"/api/v1/care-operations"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,
         NEXTAUTH_SECRET=secrets.token_hex(36),VERCEL_ENV="development",
         DATABASE_URL="postgresql://fixture:fixture@127.0.0.1:65431/no_remote_access")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3504"],env=env,
                        stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
    time.sleep(3)
    with sync_playwright() as pw:
        executable=os.getenv("CHROMIUM_EXECUTABLE")
        browser=pw.chromium.launch(**({"executable_path":executable} if executable else {}),args=["--no-sandbox","--disable-dev-shm-usage"])
        guest=browser.new_context(viewport={"width":320,"height":844},service_workers="block")
        guest.route("**/*",lambda r:r.continue_() if r.request.url.startswith((origin+"/","blob:","data:")) else r.abort())
        assert guest.request.get(endpoint+"?mode=residential").status==401
        page=guest.new_page();assert page.goto(origin+"/health/care-operations").ok
        page.get_by_text("Sign in to practise privately").wait_for();guest.close()
        modes=[("residential",["residential-day","residential-evening","residential-night"],[[1,3],[0,4],[2,5]],"kinseso-fictional-residential-handover.txt"),
               ("home-visit",["home-day","home-evening","home-night"],[[1,5],[3,4],[2,3,5]],"kinseso-fictional-home-visit-handover.txt")]
        for width in (320,390,768,1366):
            ctx=browser.new_context(viewport={"width":width,"height":844},service_workers="block",accept_downloads=True)
            owner="fictional-care-"+str(width);boards={};writes=[]
            def route_handler(route):
                req=route.request;url=req.url
                if not url.startswith((origin+"/","blob:","data:")):return route.abort()
                if url.startswith(origin+"/api/auth/session"):
                    return route.fulfill(json={"user":{"id":owner,"name":"Fictional care member","email":owner+"@example.invalid"},"expires":"2099-01-01T00:00:00Z"})
                if not url.startswith(endpoint):return route.continue_()
                assert req.headers.get("x-kv-care-session")==owner
                q=parse_qs(urlsplit(url).query);mode=q["mode"][0];assert mode in ("home-visit","residential")
                if req.method=="GET":return route.fulfill(json={"data":boards.get(mode)})
                writes.append((mode,req.method))
                if req.method=="PUT":
                    body=req.post_data_json
                    assert set(body)=={"accepted","shift","checks","baseRev"}
                    assert len(body["checks"])==6 and body["accepted"] is True
                    assert body["baseRev"]==(boards.get(mode,{}).get("revision"))
                    row={"accepted":True,"shift":body["shift"],"checks":body["checks"],
                         "revision":boards.get(mode,{}).get("revision",0)+1,"savedAt":1798880000000,"expiresAt":1801472000000}
                    boards[mode]=row;return route.fulfill(json={"data":row})
                assert req.method=="DELETE" and q["revision"]==[str(boards[mode]["revision"])]
                del boards[mode];return route.fulfill(json={"data":{"deleted":True}})
            ctx.route("**/*",route_handler)
            page=ctx.new_page();page.set_default_timeout(18000);errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("dialog",lambda d:d.accept())
            assert page.goto(origin+"/health/care-operations").ok
            setting=page.get_by_label("Fictional care setting")
            for mode,cases,followups,filename in modes:
                if mode=="home-visit":setting.select_option(mode)
                panel=page.get_by_role("region",name="Personal fictional shift rehearsal")
                panel.get_by_role("checkbox").check()
                before=len(writes)
                for case,follow in zip(cases,followups):
                    panel.get_by_label("Guided practice case").select_option(case)
                    choices=panel.locator('select[aria-label$=" status"]')
                    assert choices.count()==6
                    expect(panel.get_by_role("button",name="Compare fictional choices")).to_be_disabled()
                    expect(panel.get_by_role("button",name="Download fictional practice summary")).to_be_disabled()
                    for i in range(6):choices.nth(i).select_option("follow-up" if i in follow else "ready")
                    panel.get_by_role("button",name="Compare fictional choices").click()
                    panel.get_by_text("6 of 6 choices match",exact=False).wait_for()
                panel.get_by_text("3 of 3 reviewed",exact=False).wait_for()
                assert len(writes)==before
                with page.expect_download() as downloaded:
                    panel.get_by_role("button",name="Download fictional practice summary").click()
                raw=downloaded.value.path().read_text()
                assert downloaded.value.suggested_filename==filename
                assert raw.count("FICTIONAL TRAINING ONLY")==2 and "No real people" in raw and owner not in raw
                panel.get_by_role("button",name="Save fictional rehearsal").click()
                panel.get_by_text("Fictional rehearsal saved in your personal account.",exact=True).wait_for()
                assert mode in boards
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
            assert set(boards)=={"residential","home-visit"}
            panel.get_by_role("button",name="Clear saved rehearsal").click()
            panel.get_by_text("Saved rehearsal cleared.",exact=False).wait_for()
            assert set(boards)=={"residential"}
            setting.select_option("residential")
            panel.get_by_role("button",name="Clear saved rehearsal").click()
            panel.get_by_text("Saved rehearsal cleared.",exact=False).wait_for()
            assert boards=={} and not errors,errors
            print(width,"real Chromium fictional 6 cases, local export, isolated setting save/clear and reflow passed",flush=True)
            ctx.close()
        browser.close()
finally:
    server.terminate()
    try:server.wait(timeout=10)
    except subprocess.TimeoutExpired:server.kill();server.wait()
