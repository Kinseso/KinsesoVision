"""Read-only route and discovery tests with simulated device positions only."""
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
    executable=os.getenv("CHROMIUM_EXECUTABLE") or ("/usr/bin/chromium" if live else None)
    browser=pw.chromium.launch(**({"executable_path":executable} if executable else {}),proxy={"server":proxy} if proxy else None)
    from xml.etree import ElementTree
    canonical="https://www.kinsesogroups.co.uk"
    for width,locale,tz in [(320,"ar-EG","Africa/Cairo"),(1366,"ja-JP","Asia/Tokyo")]:
        context=browser.new_context(locale=locale,timezone_id=tz,viewport={"width":width,"height":700},service_workers="block")
        leaks=[]
        def guard(route):
            req=route.request
            if '35.681' in req.url or '139.767' in req.url or 'google.com/maps' in req.url:
                leaks.append("position or directions request")
                return route.abort()
            if req.method=="GET" and req.url.startswith(origin+'/'):return route.continue_()
            route.abort()
        context.route("**/*",guard)
        page=context.new_page()
        page.set_default_timeout(15000)
        page.add_init_script("""window.calls=0;Object.defineProperty(navigator,'geolocation',{value:{
          getCurrentPosition(ok,err){window.calls++;window.fix=(accuracy)=>ok({coords:{latitude:35.68123,longitude:139.76712,accuracy}});window.deny=()=>err({code:1})}
        }})""")
        assert page.goto(origin+"/").ok
        for path,heading in [("/trust/about","What you can try"),("/trust/privacy","Your choices and requests")]:
            assert page.locator('a[href="'+path+'"]').count()
            assert page.goto(origin+path).ok
            page.get_by_role("heading",name=heading).wait_for()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert page.goto(origin+"/").ok
        if width==320:
            robots=page.request.get(origin+"/robots.txt")
            assert robots.ok and "text/plain" in robots.headers["content-type"]
            assert ("Sitemap: "+canonical+"/sitemap.xml" if live else "Disallow: /") in robots.text()
            for path in ["/admin","/login","/trust/app/settings","/health/care-operations"]:
                res=page.request.get(origin+path)
                assert "noindex" in res.headers["x-robots-tag"] and "no-store" in res.headers["cache-control"]
            print("Public links, crawler rules and protected pages passed")
            assert page.goto(origin+"/sitemap.xml").ok
            xml=page.request.get(origin+"/sitemap.xml").body()
            pages=[e.text for e in ElementTree.fromstring(xml).findall(".//{*}loc")]
            assert sorted(pages)==sorted(canonical+p for p in ["/","/map","/blog","/fashion","/releases","/founder","/trust/about","/trust/privacy",
                "/trust","/trust/connect","/trust/demo","/trust/evidence-vault","/trust/faq","/trust/ksee","/trust/pricing","/trust/securestream",
                "/blog/compare-cover","/blog/first-clip","/blog/first-order","/blog/recording-check"])
            assert len(pages)==20 and len(set(pages))==20
            assert all(not urlsplit(url).path.startswith("/health") for url in pages)
            titles=set()
            for url in pages:
                response=page.goto(origin+urlsplit(url).path)
                assert response.status==200 and response.request.redirected_from is None
                assert "noindex" not in response.headers.get("x-robots-tag","").lower()
                assert not page.locator('meta[name="robots" i][content*="noindex" i],meta[name="googlebot" i][content*="noindex" i]').count()
                assert page.locator('link[rel=canonical]').get_attribute('href')==url
                assert page.locator('meta[property="og:url"]').get_attribute('content')==url
                titles.add(page.title())
            assert len(titles)==len(pages)
            for old,new in [("/cloud/files","/trust/app/evidence"),("/social/feed","/trust/creators"),("/ai/device/list","/trust/app/devices")]:
                response=page.request.get(origin+old+"?sample=1",headers={"accept":"text/html"},max_redirects=0)
                assert response.status==308 and response.headers["location"] in (new, origin+new)
                target=page.request.get(origin+new,max_redirects=0)
                assert target.status==200 and "noindex" in target.headers.get("x-robots-tag","")
            assert page.request.get(origin+"/ai/device/list",headers={"accept":"application/json"}).status==410
            if not live:
                for path in ["/trust/missing-page","/blog/missing-post","/missing-page"]:
                    assert page.request.get(origin+path).status==404, path
            print('Sitemap, distinct titles, canonical and social metadata passed')
        # The map can retain unrelated background requests. Wait for document and actual planner readiness,
        # preserving the same bounded timeout and every functional/permission assertion below.
        assert page.goto(origin+"/map",wait_until="domcontentloaded").ok
        main=page.locator("main").filter(has_text="Route planner").first
        start=main.get_by_label("Starting place",exact=True)
        start.wait_for(state="visible")
        main.get_by_label("Destination",exact=True).wait_for(state="visible")
        main.get_by_role("button",name="Check my location",exact=True).wait_for(state="visible")
        def click(label):main.get_by_role('button',name=label,exact=True).click()
        assert page.evaluate("window.calls")==0
        start.fill("大阪駅")
        main.get_by_label("Destination",exact=True).fill("محطة القاهرة")
        for action,message in [('deny()','permission denied'),('fix(2000)','too uncertain')]:
            click("Check my location")
            page.evaluate(action)
            main.get_by_text(message,exact=False).first.wait_for()
            assert start.input_value()=="大阪駅"
        click("Check my location")
        click("Cancel")
        page.evaluate("fix(5)")
        assert not main.get_by_text("Use as starting place").count()
        click("Check my location")
        page.evaluate("fix(18)")
        main.get_by_text("35.681, 139.767",exact=True).wait_for()
        assert start.input_value()=="大阪駅"
        click("Use as starting place")
        assert start.input_value()=="35.681, 139.767"
        href=main.locator('a[href^="https://www.google.com/maps/"]').get_attribute("href")
        query=parse_qs(urlsplit(href).query)
        assert query['origin']==['35.681, 139.767'] and query['destination']==['محطة القاهرة']
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        click("Clear all")
        assert start.input_value()=="" and not main.locator('a[href^="https://www.google.com/maps/"]').count()
        assert not leaks
        print(width,locale,tz,'denial, accuracy, cancellation, preview, Unicode directions and clearing passed')
        context.close()
    browser.close()
finally:
    if server:
        server.terminate()
        server.wait(timeout=10)
