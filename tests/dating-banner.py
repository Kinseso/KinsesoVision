"""Guest-only Dating banner checks with no account or profile writes."""
import csv, os, secrets, subprocess, sys, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3471"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3471"],
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)
try:
 with sync_playwright() as pw:
    proxy=os.getenv("HTTPS_PROXY") if live else None
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
    context=browser.new_context(service_workers="block",reduced_motion="reduce")
    context.route("**/*",lambda route:route.continue_() if route.request.method=="GET" and route.request.url.startswith(origin+"/") else route.abort())
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(type(e).__name__))
    for path in ["/dating","/match"]:
        assert page.goto(origin+path,wait_until="domcontentloaded").ok
        page.locator('header.kv-top a[href="/login"]').first.wait_for(state='attached')
        cover=page.locator('.kd-cover')
        cover.wait_for()
        cover.locator('img').evaluate('i=>i.decode()')
        assert cover.locator('img').evaluate('i=>i.naturalWidth===1536')
        assert cover.locator('figcaption').inner_text()=='AI-generated portraits · Fictional people'
        assert page.locator('.kd-card img[src="/dating-editorial.webp"]').count()==0
        for w in (320,390,768,900,901,1024,1366):
            page.set_viewport_size(dict(width=w,height=844))
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),(path,w)
            assert cover.evaluate("""el=>{
              const r=el.querySelector('img').getBoundingClientRect()
              const c=el.querySelector('figcaption').getBoundingClientRect()
              return r.width/r.height>=1.45 && c.bottom<=r.bottom+1 && c.top>=r.top
            }"""),(path,w)
            if not live and path=='/dating' and w in (320,901,1366):
                cover.screenshot(path='/tmp/dating-check-'+str(w)+'.png')
        page.locator('.kd nav').get_by_text('My profile',exact=True).click()
        assert not page.locator('img[src="/dating-editorial.webp"]').count()
        page.locator('.kd nav').get_by_text('Discover',exact=True).click()
        cover.wait_for()
        print(path,"banner, disclosure, seven widths and tab separation passed")
    assert not errors,errors
    browser.close()
finally:
    if server:
        server.terminate()
        server.wait(timeout=10)
