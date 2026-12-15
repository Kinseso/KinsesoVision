"""Read-only guest access and sign-in return checks for introduction links."""
import csv, os, secrets, subprocess, sys, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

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
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
    context=browser.new_context(service_workers="block",reduced_motion="reduce")
    writes=[]
    def guard(route):
        req=route.request
        if req.method!='GET':writes.append(urlsplit(req.url).path)
        if req.method=='GET' and req.url.startswith(origin+'/'):route.continue_()
        else:route.abort()
    context.route("**/*",guard)
    page=context.new_page()
    for path in ["/dating","/match","/trust/creators"]:
        page.set_viewport_size(dict(width=320,height=740))
        assert page.goto(origin+path,wait_until="domcontentloaded").ok
        page.locator('a[href="/matchmaking"]').first.click()
        page.wait_for_url(origin+'/matchmaking')
        page.get_by_text("Sign in to request matchmaking",exact=True).wait_for()
        assert not page.locator('form.kd-panel').count()
        for width in [320,1366]:
            page.set_viewport_size(dict(width=width,height=740))
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        print(path,"guest link, sign-in boundary and mobile/desktop layout passed")
    page.get_by_text("Sign in to request matchmaking",exact=True).click()
    page.wait_for_url(origin+'/login')
    assert page.evaluate("JSON.parse(sessionStorage.getItem('kv.return')).path")=="/matchmaking"
    assert '/api/v1/matchmaking' not in writes
    response=context.request.get(origin+'/matchmaking')
    assert response.ok and "noindex" in response.headers.get("x-robots-tag","") and "no-store" in response.headers.get("cache-control","")
    print("Private page cache and indexing controls, safe sign-in return and no guest writes passed")
    browser.close()
finally:
    if server:
        server.terminate()
        server.wait(timeout=10)
