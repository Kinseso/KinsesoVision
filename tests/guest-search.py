"""Signed-out search on a built or hosted site. Intercept all outbound destinations locally."""
import os, secrets, subprocess, sys, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3496"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next", "start", "-H", "127.0.0.1", "-p", "3496"],
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)

def check(browser, width):
    mobile = width < 768
    context = browser.new_context(viewport=dict(width=width,height=820), is_mobile=mobile,
                                  has_touch=mobile, service_workers="block")
    outbound, errors, queries = [], [], []
    def intercept(route):
        req = route.request
        parts = urlsplit(req.url)
        if req.method=="POST" and req.url==origin+"/api/v1/search":
            item=req.post_data_json
            queries.append(item)
            assert "cookie" not in req.all_headers()
            if item["q"]=="failure":
                return route.fulfill(status=503)
            return route.fulfill(json={"failed":[],"hits":[{"title":"Sample "+item["mode"],
              "source":"Wikipedia","snippet":"A library catalogue contains a detailed list of the available books and documents.",
              "url":"https://en.wikipedia.org/wiki/Library"}]})
        if req.method == "GET":
            if req.url.startswith(origin + "/"):
                return route.continue_()
            if parts.scheme == "https" and parts.hostname in {"www.google.com","example.org"} and req.is_navigation_request():
                outbound.append((parts.hostname,parts.path,parse_qs(parts.query),req.headers.get("referer")))
                return route.fulfill(status=200, content_type="text/html", body="<h1>Test destination reached</h1>")
        errors.append((req.method,parts.hostname))
        route.abort()
    context.route("**/*",intercept)
    context.add_init_script("""window.open = () => null
        Object.defineProperty(window, "localStorage", {get(){throw new Error("Storage disabled")}})""")
    page = context.new_page()
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_default_timeout(15000)
    main = page.locator("main.suite")
    box = main.get_by_role("searchbox")
    def button(name):
        return main.get_by_role("button",name=name,exact=True)
    def start():
        response=page.goto(origin+"/browser", wait_until="load")
        assert response.status==200 and page.url==origin+"/browser"
        main.get_by_text("Saved bookmarks unavailable on this device.").wait_for()
        assert button("Web").get_attribute("aria-pressed")=="true"
        assert button("Search").is_disabled()
    def check_layout():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
    start()
    for invalid in ("  ", "javascript:void(0)", "http://example.org", "https://a:b@example.org"):
        box.fill(invalid)
        assert button("Search").is_disabled()
        box.press("Enter")
    box.fill("  café & C++ #1  ")
    check_layout()
    google=main.get_by_role("group",name="Optional search engines").get_by_role("link",name="Google",exact=False)
    assert google.is_visible() and parse_qs(urlsplit(google.get_attribute("href")).query)["q"]==["café & C++ #1"]
    assert not outbound and not queries
    box.press("Enter")
    main.get_by_text("Sample Web",exact=True).wait_for()
    assert queries==[{"mode":"Web","q":"café & C++ #1","exact":False}]
    assert page.url==origin+"/browser" and len(context.pages)==1 and not outbound
    box.fill("British Library")
    button("Exact phrase").click()
    if mobile:
        button("Search").tap()
    else:
        button("Search").click()
    main.get_by_text("KSEE highlights").wait_for()
    for kind in ("Images","Videos","News","Web"):
        main.get_by_role("group",name="Result type").get_by_role("button",name=kind,exact=True).click()
        main.get_by_text("Sample "+kind,exact=True).wait_for()
        assert queries[-1]=={"q":"British Library","mode":kind,"exact":True}
        check_layout()
    button("＋ New tab").click()
    box.fill("failure")
    box.press("Enter")
    button("Try again").wait_for()
    button("Close tab").click()
    main.get_by_text("Sample Web",exact=True).wait_for()
    assert len(queries)==7
    button("Private").click()
    assert not box.input_value() and not button("Bookmark").count()
    box.fill("innovator founder")
    box.press("Enter")
    main.locator('a[href="https://www.gov.uk/innovator-founder-visa"]').wait_for()
    assert button("Back").is_disabled()
    assert not main.locator('a[href^="https://www.google.com"]').count()
    button("Exit private").click()
    assert box.input_value()=="British Library"
    main.get_by_text("Sample Web",exact=True).wait_for()
    check_layout()
    start()
    button("Kinseso").click()
    box.fill("renewal")
    box.press("Enter")
    main.locator('a[href="/insurance"]').wait_for()
    assert page.evaluate("document.activeElement.tagName")=="H2"
    button("Apps").click()
    button("Search").click()
    assert not main.locator('a[href="/blog/compare-cover"]').count()
    button("Articles").click()
    button("Search").click()
    main.locator('a[href="/blog/compare-cover"]').wait_for()
    box.fill("unique synthetic test phrase")
    box.press("Enter")
    main.get_by_text("0 Kinseso results",exact=True).wait_for()
    assert not outbound and page.url==origin+"/browser"
    assert len(queries)==7 and not outbound
    start()
    box.fill("example.org/path")
    box.press("Enter")
    assert not outbound
    main.get_by_role("link",name="Open here instead").click()
    page.get_by_role("heading",name="Test destination reached").wait_for()
    assert outbound==[("example.org","/path",{},None)] and len(context.pages)==1
    check_layout()
    context.close()
    print(width,"signed-out Web, Enter, touch, media/news, KSEE, tabs, offline index, private, filters, fallback passed (simulated sources)")

try:
    with sync_playwright() as pw:
        proxy=os.getenv("HTTPS_PROXY") if live else None
        browser=pw.chromium.launch(executable_path="/usr/bin/chromium", proxy={"server":proxy} if proxy else None)
        for width in (320,390,1366):
            check(browser,width)
        browser.close()
finally:
    if server:
        server.terminate()
        server.wait(timeout=10)
