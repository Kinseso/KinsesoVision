"""Actual built signed-in dashboard; all unrelated account API calls are synthetic.
No emergency call, number, external transport or real account is accessed."""
import os, secrets, subprocess, time, json, hashlib
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
origin="http://localhost:3479"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,NEXTAUTH_SECRET=secrets.token_hex(36),VERCEL_ENV="development",DATABASE_URL="postgresql://localhost:55437/unused")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3479"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
 time.sleep(3)
 with sync_playwright() as pw:
  executable=os.getenv("CHROMIUM_EXECUTABLE")
  browser=pw.chromium.launch(**({"executable_path":executable} if executable else {}))
  for width in (320,390,1366):
   now=int(time.time()*1000)
   dummy_endpoint="https://push.example.invalid/fictional-subscription"
   dummy_id=hashlib.sha256(dummy_endpoint.encode()).hexdigest()
   watch={"checked":now,"cameras":[],"notifications":[],"interruptions":[],"alerts":True,"open":0,"deadlines":[],"warnings":[]}
   api={"maintenance":True,"jobs":True,"account":{"tenant":"synthetic-tenant","limits":{"name":"Synthetic pilot","days":7,"cameras":5},"workspaceBytes":96000000,"usage":0,"cameras":0},"devices":[],"evidence":[],"incidents":[],"settings":{"alerts":True},"notifications":[],"watch":watch,"push":{"publicKey":"","enabled":True,"watchdog":False,"devices":[{"id":dummy_id,"until":now+86400000,"calls":False,"delivery":True,"security":True}]},"push/security-test":{"ok":True},"creators/alerts":{"calls":0,"messages":0,"requests":0},"support":{"count":0}}
   ctx=browser.new_context(viewport={"width":width,"height":844},service_workers="block",reduced_motion="reduce")
   requests=[];errors=[];simulated_test_requests=[]
   def intercept(r):
    u=urlsplit(r.request.url)
    if r.request.url.startswith(("data:","blob:")):r.continue_();return
    if u.scheme+"://"+u.netloc!=origin:r.abort();errors.append("external");return
    if u.path=="/api/auth/session":
     r.fulfill(json={"user":{"name":"Synthetic member","email":"fixture@example.invalid","id":"fixture"},"expires":"2099-01-01T00:00:00.000Z"});return
    if u.path.startswith("/api/v1/"):
     path=u.path.removeprefix("/api/v1/");requests.append((r.request.method,path))
     if r.request.method!="GET" and path in ("push","push/security-test"):
      simulated_test_requests.append((path,r.request.post_data_json))
     if path in api:r.fulfill(json={"data":api[path],"requestId":"fixture"});return
     r.fulfill(status=401,json={"message":"Fixture only"});return
    r.continue_()
   ctx.route("**/*",intercept)
   ctx.add_init_script("Object.defineProperty(Notification,'permission',{get:()=> 'granted'}); navigator.serviceWorker.getRegistration=async()=>({scope:"+json.dumps(origin+"/trust/alerts/")+",pushManager:{getSubscription:async()=>({endpoint:"+json.dumps(dummy_endpoint)+"})}});")
   ctx.add_init_script("""window.__audioCreated=0;const OriginalAudio=window.AudioContext;window.AudioContext=class extends OriginalAudio {constructor(...args){super(...args);window.__audioCreated++}}""")
   page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)));page.set_default_timeout(20000)
   assert page.goto(origin+"/trust/app/dashboard",wait_until="domcontentloaded").ok
   panel=page.get_by_role("region",name="Emergency Assist · manual help and alert practice")
   panel.wait_for()
   page.get_by_text("Background alerts · Connected",exact=False).first.wait_for()
   page.wait_for_load_state("networkidle")
   assert not panel.locator('a[href^="tel:"]').count()
   assert page.get_by_text("Camera alerts",exact=True).count()
   panel.get_by_label("Where are you physically now?").select_option("uk")
   assert panel.locator('a[href="tel:999"]').count()==1  # Inspect only: never activate a call.
   panel.get_by_label("Where are you physically now?").select_option("elsewhere")
   assert not panel.locator('a[href^="tel:"]').count()
   panel.get_by_text("Try owner alert preferences",exact=False).click()
   assert page.evaluate("window.__audioCreated")==0
   before=page.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")
   offset=len(requests)
   panel.get_by_label("Sample user-reported concern").select_option("Fire")
   panel.get_by_label("Sample owner alert preference").select_option("Text and sound example")
   panel.get_by_role("button",name="Prepare local test alert").click()
   panel.get_by_text("Draft only · not sent",exact=True).wait_for()
   assert page.evaluate("window.__audioCreated")==0
   panel.get_by_role("button",name="Play quiet TEST tone").click()
   panel.get_by_text("Local test finished. No alert sent.",exact=True).wait_for()
   assert page.evaluate("window.__audioCreated")==1
   panel.get_by_role("button",name="Stop / silence TEST tone").click()
   panel.get_by_text("Test sound silent.",exact=True).wait_for()
   panel.get_by_role("button",name="Clear local alert example").click()
   assert not panel.get_by_text("Draft only · not sent",exact=True).count()
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
   assert page.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")==before
   assert not [p for m,p in requests[offset:] if p not in ("watch","creators/alerts","support")],requests[offset:]
   assert not errors,errors
   # Delivery receipts are independent local practice; real test controls remain.
   bg=page.locator("details").filter(has=page.get_by_text("Background alerts · Connected",exact=False)).first
   bg.locator("summary").first.click()
   bg.get_by_role("heading",name="Alert delivery & receipt · preview").wait_for()
   pre_receipt=len(requests)
   receipt=bg.locator("div").filter(has=bg.get_by_role("heading",name="Alert delivery & receipt · preview")).filter(has=bg.get_by_role("button",name="Simulate queue",exact=True)).last
   # Scoped to the existing opt-in panel; no push or SMS request is triggered.
   assert bg.get_by_role("button",name="Test background alert",exact=True).is_enabled()
   assert bg.get_by_role("button",name="Send test security notification",exact=True).is_enabled()
   assert bg.get_by_role("button",name="Confirm receipt (demo)").is_disabled()
   bg.get_by_role("button",name="Simulate viewed").click()
   assert bg.get_by_role("button",name="Confirm receipt (demo)").is_disabled()
   bg.get_by_role("button",name="Simulate queue").click()
   bg.get_by_role("button",name="Simulate provider acceptance").click()
   bg.get_by_text("Accepted by provider only — not proof of device delivery",exact=True).wait_for()
   bg.get_by_role("button",name="Confirm receipt (demo)").click()
   bg.get_by_text("Owner explicitly confirmed receipt in this preview",exact=True).wait_for()
   bg.get_by_text("Future trusted-contact sharing (not available)").click()
   bg.get_by_label("Practise reviewing a fictional share (not a consent record)").check()
   bg.get_by_text("Example reviewed. No recipient selected",exact=False).wait_for()
   bg.get_by_role("button",name="Reset preview").click()
   for end in ("Simulate failure","Simulate unknown result","Simulate cancellation"):
    bg.get_by_role("button",name="Simulate queue").click()
    bg.get_by_role("button",name=end).click()
    assert bg.get_by_role("button",name="Confirm receipt (demo)").is_disabled()
    bg.get_by_role("button",name="Reset preview").click()
   assert not simulated_test_requests,simulated_test_requests
   assert not [p for m,p in requests[pre_receipt:] if p not in ("watch","creators/alerts","support")],requests[pre_receipt:]
   assert page.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")==before
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
   # Exercise preserved confirmation path locally: cancel leaves no request.
   page.once("dialog",lambda d:d.dismiss())
   bg.get_by_role("button",name="Send test security notification",exact=True).click()
   assert not simulated_test_requests,simulated_test_requests
   # The following test only reaches the fabricated browser route above;
   # no real server transport or push provider is connected.
   page.once("dialog",lambda d:d.accept())
   bg.get_by_role("button",name="Send test security notification",exact=True).click()
   bg.get_by_text("Security TEST requested.",exact=False).wait_for()
   assert simulated_test_requests==[("push/security-test",{"id":dummy_id,"consent":True})],simulated_test_requests
   bg.get_by_role("button",name="Test background alert",exact=True).click()
   bg.get_by_text("Test requested. Look for a TrustCloud notification.",exact=False).wait_for()
   assert simulated_test_requests[-1]==("push",{"action":"test","id":dummy_id}),simulated_test_requests
   assert not errors,errors
   ctx.close();print(width,"Manual guidance, owner example, quiet tone, receipt stages, confirmation/cancel and fabricated existing test requests; no actual delivery passed",flush=True)
  # Actual signed-out route: no private panel or call link.
  guest=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
  g=guest.new_page()
  g.route("**/*",lambda r:r.fulfill(json={}) if r.request.url==origin+"/api/auth/session" else r.continue_() if r.request.url.startswith((origin+"/","blob:","data:")) else r.abort())
  assert g.goto(origin+"/trust/app/dashboard").ok
  g.get_by_text("Sign in to open your private workspace.",exact=True).wait_for()
  assert not g.get_by_role("region",name="Emergency Assist · manual help and alert practice").count()
  guest.close()
  # Local disabled actual route; no recipient/number/URL supplied.
  req=browser.new_context().request
  assert req.get(origin+"/api/v1/emergency-assist").json()["delivery"]=="not-sent"
  for method in ("POST","PATCH","DELETE"):assert req.fetch(origin+"/api/v1/emergency-assist",method=method,data={"test":True}).status==403
  browser.close()
finally:
 server.terminate();server.wait(timeout=12)
