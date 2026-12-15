from playwright.sync_api import sync_playwright
import os
base='https://www.kinsesogroups.co.uk'
with sync_playwright() as pw:
 proxy=os.getenv("HTTPS_PROXY")
 b=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
 for width in [320,390,1366]:
  p=b.new_page(viewport={"width":width,"height":850},service_workers='block')
  p.set_default_timeout(15000)
  errors=[]
  p.on('pageerror',lambda e: errors.append(type(e).__name__))
  def route(r):
   if r.request.method!="GET" or not r.request.url.startswith(base+"/"):return r.abort()
   r.continue_()
  p.route("**/*",route)
  assert p.goto(base+'/releases').ok
  a=p.get_by_role('link',name="View my helpful replies",exact=True)
  assert a.get_attribute('href')=='/trust/creators?view=earnings'
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
  a.click()
  p.get_by_text("Sign in to join",exact=True).wait_for()
  assert not p.get_by_role('button',name="Download summary").count()
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth") and not errors,errors
  r=p.request.get(base+"/api/v1/creators/recognition?days=30")
  assert r.status==401 and 'authors' not in r.text(),r.status
  print(width,'release link, signed-out privacy, layout, recognition API 401 passed')
  p.close()
 b.close()
