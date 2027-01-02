"""Local fictional-only UI and disabled boundary. No production access."""
import os, secrets, subprocess, time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
origin="http://localhost:3478"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,
         NEXTAUTH_SECRET=secrets.token_hex(36),VERCEL_ENV="development",
         DATABASE_URL="postgresql://localhost:55437/unused")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3478"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(3)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get("CARE_TEST_CHROMIUM","/usr/bin/chromium"))
  for width in [320,390,1366]:
   context=browser.new_context(viewport={"width":width,"height":850},service_workers="block")
   page=context.new_page();denied=[];feature_calls=[]
   def route(r):
    if "/api/v1/care-staffing" in r.request.url:feature_calls.append(r.request.method)
    if r.request.method!="GET" or not r.request.url.startswith((origin+"/","blob:","data:")):
     denied.append((r.request.method,urlsplit(r.request.url).path));return r.abort()
    r.continue_()
   page.route("**/*",route)
   page.on("pageerror",lambda e:denied.append(str(e)))
   assert page.goto(origin+"/health").status==200
   panel=page.get_by_role("region",name="Care organisations and temporary staffing")
   panel.wait_for();page.wait_for_load_state("networkidle")
   storage=page.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")
   panel.get_by_label("Example organisation type").select_option("Staffing agency")
   panel.get_by_role("button",name="Review sample registration").click()
   panel.get_by_text("Sample draft: Staffing agency",exact=False).wait_for()
   assert panel.get_by_role("button",name="Review sample staffing enquiry").is_disabled()
   panel.get_by_label("Sample staff per shift").select_option("3")
   panel.get_by_label("Sample day 1",exact=True).check()
   panel.get_by_label("Sample day 3",exact=True).check()
   panel.get_by_label("References and appropriate safeguarding checks").check()
   panel.get_by_text("2 sample shifts · 48 hypothetical staff-hours",exact=True).wait_for()
   panel.get_by_role("button",name="Review sample staffing enquiry").click()
   panel.get_by_text("No actual agency notified",exact=False).wait_for()
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
   panel.get_by_role("button",name="Clear staffing examples").click()
   assert panel.get_by_role("button",name="Review sample staffing enquiry").is_disabled()
   assert page.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")==storage
   page.reload()
   assert panel.get_by_label("Example organisation type").input_value()=="Residential care home"
   assert page.get_by_role("button",name="Review care request",exact=True).is_disabled()
   assert not feature_calls,feature_calls
   assert not denied,denied
   context.close()
   print(width,"Fictional provider, staffing enquiry, clearing, reload, old planner and no writes passed",flush=True)
  d=browser.new_context().request
  assert d.get(origin+"/api/v1/care-staffing").json()=={"enabled":False,"mode":"example-only"}
  for method in ["POST","PATCH","DELETE"]:
   assert d.fetch(origin+"/api/v1/care-staffing",method=method,data={"example":True}).status==403
  browser.close()
finally:
 server.terminate();server.wait(timeout=10)
