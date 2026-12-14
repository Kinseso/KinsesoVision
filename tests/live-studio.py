from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import os
origin='https://www.kinsesogroups.co.uk'
proxy=os.getenv('HTTPS_PROXY')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',proxy={"server":proxy} if proxy else None)
 for w in (390,1366):
  page=b.new_page(viewport=dict(width=w,height=860),service_workers='block')
  writes=[]
  def local(r):
   u=urlsplit(r.request.url)
   if r.request.method!='GET': writes.append(u.path)
   if u.scheme in ['data','blob'] or (u.netloc=='www.kinsesogroups.co.uk' and r.request.method=='GET' and (u.path.startswith('/_next/static/') or u.path in ['/studio/local','/favicon.ico','/api/auth/session'])): r.continue_()
   else:r.abort()
  page.route("**/*",local)
  assert page.goto(origin+'/studio/local',wait_until="domcontentloaded").status==200
  page.set_default_timeout(12000)
  e=page.locator('#studio')
  page.wait_for_function("document.querySelector('#studio canvas')?.width===720")
  e.get_by_label("Narration script").fill("Sample narration")
  e.get_by_role("button",name="Duplicate scene",exact=True).click()
  e.get_by_text('Scene 2 of 4',exact=True).wait_for()
  assert e.get_by_label("Narration script").input_value()=="Sample narration"
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  assert not writes,writes
  print(w,"live duplicate, narration, layout, no writes passed")
  page.close()
 b.close()
