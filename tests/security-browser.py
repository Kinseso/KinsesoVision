"""Check production-build headers locally. Staff session and enrolment are browser fixtures."""
import os,secrets,subprocess,time
from playwright.sync_api import sync_playwright
origin="http://localhost:3495"
env=dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
         NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
         DATABASE_URL="postgresql://localhost:55437/unused")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3495"],
                        env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(3)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path="/usr/bin/chromium")
  for width in (320,1366):
   page=browser.new_page(viewport=dict(width=width,height=890),service_workers="block")
   page.set_default_timeout(18000)
   leaks=[]
   def route(r):
    req=r.request
    if not req.url.startswith(origin+"/"):
     return r.abort()
    if req.url==origin+"/api/auth/session":
     return r.fulfill(json={"user":{"name":"Fixture","id":"test"},"expires":"2099-01-01T00:00:00.000Z"})
    if req.url==origin+"/api/v1/staff-setup" and req.method=="POST":
     assert req.post_data_json["action"]=="start"
     return r.fulfill(json={"message":"Synthetic key","key":"SYNTHETIC-ONLY"})
    if req.method!="GET":
     return r.abort()
    if "SYNTHETIC" in req.url:leaks.append(True)
    r.continue_()
   page.route("**/*",route)
   page.clock.install()
   res=page.goto(origin+"/staff-setup",wait_until="domcontentloaded")
   h=res.headers
   assert res.ok and h["x-frame-options"]=="DENY" and h["referrer-policy"]=="no-referrer"
   assert "no-store" in h.get("cache-control",""),h.get("cache-control")
   assert "x-powered-by" not in h
   password=page.get_by_label("Current Kinseso password")
   for method in ("immediate","timeout","leaving"):
    password.fill("SYNTHETIC")
    assert password.evaluate("el=>el.form.method")== "post"
    page.get_by_role("button",name="Show private setup key").click()
    page.get_by_text("SYNTHETIC-ONLY",exact=True).wait_for()
    page.get_by_label("Six-digit code").fill("123456")
    if method=="immediate":page.get_by_role("button",name="Clear setup details").click()
    if method=="timeout":page.clock.fast_forward(301000)
    if method=="leaving":page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    page.get_by_text("SYNTHETIC-ONLY",exact=True).wait_for(state="detached")
    assert not password.input_value() and not page.locator("input[name=otp]").count()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth") and not leaks
   page.close()
   print(width,"headers, POST, immediate, timer and page departure clearing passed")
  browser.close()
finally:
 server.terminate()
 server.wait(timeout=10)
