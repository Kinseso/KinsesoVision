"""Opt-in public metadata queries using synthetic, non-personal terms. No authentication."""
import os,secrets,sys,subprocess,time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
live="--live" in sys.argv
origin="https://www.kinsesogroups.co.uk" if live else "http://localhost:3497"
server=None
if not live:
    env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,
             NEXTAUTH_SECRET=secrets.token_hex(36),DATABASE_URL="postgresql://localhost:55437/unused",
             VERCEL_ENV="development",NODE_USE_ENV_PROXY="1",NO_PROXY="localhost,127.0.0.1")
    if os.getenv("NODE_EXTRA_CA_CERTS"):
        env.update(NODE_EXTRA_CA_CERTS=os.environ["NODE_EXTRA_CA_CERTS"])
    if os.getenv("HTTPS_PROXY"):
        env.update(HTTPS_PROXY=os.environ["HTTPS_PROXY"],HTTP_PROXY=os.environ["HTTPS_PROXY"])
    server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3497"],env=env)
    time.sleep(3)
try:
 with sync_playwright() as pw:
    proxy=os.getenv("HTTPS_PROXY") if live else None
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
    p=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,service_workers="block")
    p.set_default_timeout(15000)
    def guard(r):
        req=r.request
        if (req.method=="GET" and req.url.startswith(origin+"/")) or (req.method=="POST" and req.url==origin+"/api/v1/search"):
            return r.continue_()
        r.abort()
    p.route("**/*",guard)
    assert p.goto(origin+"/browser",wait_until="networkidle").status==200
    main=p.locator("main.suite")
    box=main.get_by_role("searchbox")
    def button(n):
        return main.get_by_role("button",name=n,exact=True)
    misses=[]
    for kind in ("Web","Images","Videos","News"):
        if kind=="Web":
            box.fill("London")
        with p.expect_response(origin+"/api/v1/search") as event:
            button("Search" if kind=="Web" else kind).tap()
        response=event.value
        assert response.status==200,(kind,response.status)
        data=response.json()
        print(kind,len(data["hits"]),"live hits",set(h["source"] for h in data["hits"]),"failed",data["failed"])
        if data["failed"] or not data["hits"]:
            misses.append(kind)
        else:
            link=data["hits"][0]["url"]
            assert urlsplit(link).hostname in ("www.gov.uk","en.wikipedia.org","commons.wikimedia.org")
            main.locator('ol a').filter(has_text=data["hits"][0]["title"]).first.wait_for()
        assert p.url==origin+"/browser" and len(p.context.pages)==1
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if os.getenv("QA_CAPTURE"):
            p.screenshot(path=os.path.join(os.environ["QA_CAPTURE"],kind+".png"))
    print("Navigation remained on Kinseso")
    assert not misses,misses
    browser.close()
finally:
 if server:
    server.terminate()
    server.wait(timeout=8)
