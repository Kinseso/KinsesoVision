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
    outbound, errors = [], []
    def intercept(route):
        req = route.request
        parts = urlsplit(req.url)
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
        assert button("Google").get_attribute("aria-pressed")=="true"
        assert button("Search").is_disabled()
    def check_layout():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
    def arrived(params):
        page.get_by_role("heading",name="Test destination reached").wait_for()
        assert len(context.pages)==1 and page.url.startswith("https://www.google.com/search?")
        assert outbound==[("www.google.com","/search",params,None)],outbound
        outbound.clear()
        check_layout()
    start()
    for invalid in ("  ", "javascript:void(0)", "http://example.org", "https://a:b@example.org"):
        box.fill(invalid)
        assert button("Search").is_disabled()
        box.press("Enter")
    box.fill("  café & C++ #1  ")
    check_layout()
    assert not outbound
    box.press("Enter")
    arrived({"q":["café & C++ #1"]})
    page.go_back(wait_until="load")
    box.wait_for()
    assert page.url==origin+"/browser"
    box.fill("nearest electric vehicle charging stations")
    assert not outbound
    if mobile:
        button("Search").tap()
    else:
        button("Search").click()
    arrived({"q":["nearest electric vehicle charging stations"]})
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
    button("Google").click()
    main.locator("summary").filter(has_text="Google search options").click()
    button("Images").click()
    button("Exact phrase").click()
    check_layout()
    assert not outbound
    button("Search").click()
    arrived({"q":['"unique synthetic test phrase"'],"tbm":["isch"]})
    start()
    box.fill("example.org/path")
    box.press("Enter")
    assert not outbound
    main.get_by_role("link",name="Open here instead").click()
    page.get_by_role("heading",name="Test destination reached").wait_for()
    assert outbound==[("example.org","/path",{},None)] and len(context.pages)==1
    check_layout()
    context.close()
    print(width,"signed-out Search, Enter, Back, site-only filters, exact images, address fallback, no pre-submit traffic passed (intercepted destinations)")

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
