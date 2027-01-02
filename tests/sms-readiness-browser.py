"""Local production browser fixture. No real account, provider, phone or POST to server."""
import os,secrets,subprocess,time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect

if os.environ.get("TRUSTCLOUD_SYNTHETIC_BROWSER")!="yes":
 raise SystemExit("Requires explicitly synthetic browser fixture")
origin="http://localhost:3486"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,
 NEXTAUTH_SECRET=secrets.token_hex(36),VERCEL_ENV="development",DATABASE_URL="postgresql://fixture:fixture@127.0.0.1:65431/no_remote_access")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3486"],env=env,
 stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(3)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE","/usr/bin/chromium"))
  for width in (320,390,1366):
   page=browser.new_page(viewport={"width":width,"height":850},service_workers="block")
   page.set_default_timeout(18000)
   bad=[]
   page.on("pageerror",lambda e:bad.append(str(e)[:120]))
   def fixture(route):
    req=route.request
    path=urlsplit(req.url).path
    if not req.url.startswith(origin+"/"):
     bad.append("external URL"); return route.abort()
    if path=="/api/auth/session":
     return route.fulfill(json={"user":{"name":"Fixture","email":"fictional@example.invalid","id":"fixture"},"expires":"2099-01-01T00:00:00.000Z"})
    if path.startswith("/api/v1/"):
     data={
      "maintenance":{},"jobs":{},"account":{"tenant":"fictional-tenant","limits":{"name":"Fixture","cameras":5},"workspaceBytes":96000000,"usage":0},
      "devices":[],"evidence":[],"incidents":[],"settings":{"alerts":True},"notifications":[],
      "watch":{"alerts":True,"checked":1700000000000,"cameras":[],"notifications":[],"interruptions":[],"deadlines":[],"open":0},
      "push":{"publicKey":"","enabled":False,"watchdog":False,"devices":[]},
      "creators/alerts":{},"support":{},
     }
     key=path.removeprefix("/api/v1/")
     if key in data and (req.method=="GET" or key in ("watch","maintenance","jobs")):
      return route.fulfill(json={"data":data[key]})
     bad.append("unexpected API "+key); return route.abort()
    if req.method!="GET":
     bad.append("unexpected write"); return route.abort()
    route.continue_()
   page.route("**/*",fixture)
   assert page.goto(origin+"/trust/app/dashboard#monitor-heading",wait_until="networkidle").ok
   panel=page.locator("details").filter(has=page.locator("summary",has_text="Background alerts")).first
   panel.locator("summary").first.click()
   assert panel.get_by_text("Alert delivery & receipt · preview",exact=True).is_visible()
   lab=panel.locator("details").filter(has=page.locator("summary",has_text="SMS delivery readiness")).first
   lab.locator("summary").press("Enter")
   def button(name):return lab.get_by_role("button",name=name,exact=True)
   def status(fragment):expect(lab.get_by_role("status")).to_contain_text(fragment)
   assert lab.get_by_text("Real text alerts are disabled and not connected.").is_visible()
   assert lab.locator("input").count()==0
   button("Rehearse example send").click();status("Blocked")
   button("Enable rehearsal").press("Enter");status("Fictional rehearsal enabled")
   button("Mock verification approved").click()
   button("Rehearse example send").click();status("Blocked")
   button("Opt in to example security SMS").click()
   lab.get_by_label("Mock transport result").select_option("unknown")
   button("Rehearse example send").click();status("Mock unknown acceptance")
   button("Advance example clock 1 minute").click()
   button("Rehearse example send").click();status("duplicate event")
   lab.get_by_label("Example warning").select_option("example-upload-mismatch")
   lab.get_by_label("Mock transport result").select_option("failed")
   button("Rehearse example send").click();status("Mock failure")
   button("Simulate STOP").click();status("STOP recorded")
   button("Rehearse example send").click();status("Blocked")
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
   button("Reset SMS exercise").click();status("Real SMS is unavailable")
   assert lab.get_by_text("0 / 4 fictional units reserved",exact=True).is_visible()
   page.reload(wait_until="networkidle")
   panel.locator("summary").first.click()
   lab.locator("summary").click()
   assert lab.get_by_text("0 / 4 fictional units reserved",exact=True).is_visible()
   assert not bad,bad
   print(width,"PASS dashboard real UI, keyboard, disabled/verification/consent, unknown/fail/dedupe, STOP, reset, reload isolation; no external requests or actual writes")
   page.close()
  browser.close()
finally:
 server.terminate();server.wait(timeout=10)
