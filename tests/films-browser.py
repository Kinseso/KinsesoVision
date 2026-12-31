"""Read-only checks for the menu films on the built app or canonical site."""
import csv, os, secrets, subprocess, sys, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

live = "--live" in sys.argv
origin = "https://www.kinsesogroups.co.uk" if live else "http://localhost:3469"
server = None
if not live:
    env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
               NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
               DATABASE_URL="postgresql://localhost:55437/unused")
    server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3469"],
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)
try:
 with sync_playwright() as pw:
    proxy=os.getenv("HTTPS_PROXY") if live else None
    import json
    films=json.load(open("app/tours.json"))
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
    context=browser.new_context(viewport={"width":320,"height":700},service_workers="block",reduced_motion="reduce")
    media=[]
    def guard(route):
        r=route.request
        if r.method=="GET" and r.url.startswith(origin+"/"):
            if "/tours/" in r.url and r.url.endswith(".mp4"):media.append(urlsplit(r.url).path)
            return route.continue_()
        route.abort()
    context.route("**/*",guard)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(type(e).__name__))
    page.set_default_timeout(18000)
    def visit(path):
        assert page.goto(origin+path,wait_until="domcontentloaded",timeout=35000).ok
        page.locator('header.kv-top a[href="/login"]').first.wait_for(state='attached')
        page.wait_for_timeout(300)
    def layout():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert page.locator('.kv-film').evaluate("""e=>{
          const r=e.getBoundingClientRect()
          return getComputedStyle(e).animationName==='none' && [...e.parentElement.querySelectorAll('a,button')].every(a=>{
            const b=a.getBoundingClientRect()
            return a===e||b.left>=r.right||b.right<=r.left||b.bottom<=r.top||b.top>=r.bottom
          })
        }"""),page.viewport_size
    visit("/")
    button=page.locator('.kv-film')
    for width in [320,390,610,768,1024,1051,1366]:
        page.set_viewport_size({"width":width,"height":740})
        layout()
    assert not media
    button.click()
    dialog=page.get_by_role("dialog",name="Creative Pilot")
    dialog.wait_for()
    for i,(name,title,*rest) in enumerate(films):
        if i:page.get_by_role("button",name="Next guide",exact=True).click()
        page.wait_for_function("""id=>{
          const v=document.querySelector('.kv-cinema video')
          return v && v.src.endsWith('/'+id+'.mp4')&&v.currentTime>0&&v.videoWidth===800&&v.duration===12&&v.muted
        }""",arg=name)
        assert page.locator('#kv-film-title').inner_text()==title
        assert page.locator(".kv-cinema video").count()==1
        assert page.locator('.kv-cinema li').count()==3
        narration=page.locator(".kv-cinema input[type=checkbox]")
        assert not narration.is_checked()
        narration.check()
        page.wait_for_function("""id=>{
          const v=document.querySelector('.kv-cinema video')
          return v && v.src.endsWith('/narrated/tours/'+id+'.mp4')&&v.currentTime>0&&v.videoWidth===800&&Math.abs(v.duration-12)<.1&&!v.muted
        }""",arg=name)
        narration.uncheck()
        page.wait_for_function("""id=>{
          const v=document.querySelector('.kv-cinema video')
          return v && v.src.endsWith('/tours/'+id+'.mp4')&&!v.src.includes('/narrated/')&&v.muted
        }""",arg=name)
        print(name,"original and narrated playback and text passed")
    page.keyboard.press("Escape")
    page.locator('.kv-cinema').wait_for(state='detached')
    page.wait_for_function("document.activeElement?.classList.contains('kv-film')")
    assert len(set(media))==24
    page.set_viewport_size({"width":320,"height":640})
    for path,topic in [('/health','care'),('/fashion','fashion'),('/trust/app/live','vault'),('/trust/creators','social'),('/map','travel')]:
        visit(path)
        layout()
        assert button.locator('img').get_attribute('src')=='/tours/'+topic+'.webp'
    button.click()
    page.get_by_label("Choose a guide").select_option("0")
    page.get_by_role("button",name="Previous guide").click()
    page.get_by_text("Read the steps",exact=True).click()
    assert page.locator('.kv-cinema li').first.is_visible()
    assert page.locator('.kv-cinema').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    page.get_by_role("button",name="Close video guide").click()
    # Interrupt just one media request inside this browser. No deployment change.
    page.route("**/tours/travel.mp4",lambda request:request.abort(),times=1)
    button.click()
    retry=page.get_by_role("button",name="Retry video",exact=True)
    retry.wait_for()
    assert page.locator('.kv-cinema li').first.is_visible()
    assert page.locator('.kv-cinema').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    retry.click()
    page.wait_for_function("""()=>{
      const v=document.querySelector('.kv-cinema video')
      return v && v.src.endsWith('/travel.mp4') && v.currentTime>0 && !v.error
    }""")
    assert not retry.count() and page.locator('.kv-cinema li').first.is_visible()
    page.get_by_role("button",name="Next guide").click()
    assert not page.locator('.kv-cinema details:has(ol)').evaluate("el=>el.open")
    page.keyboard.press("Escape")
    print("Interrupted guide, readable steps, same-video retry and guide change passed")
    visit('/login')
    assert not button.count() and not errors,errors
    print("Responsive layout, deferred media, focus, reduced motion, menu selections and form exclusion passed")
    browser.close()
finally:
    if server:
        server.terminate()
        server.wait(timeout=10)
