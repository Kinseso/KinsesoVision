"""Public read-only release checks. No relay issuance, Stripe interaction or user login."""
import os
from playwright.sync_api import sync_playwright
base="https://www.kinsesogroups.co.uk"
with sync_playwright() as pw:
 proxy=os.getenv("HTTPS_PROXY")
 browser=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
 for width in [320,390,1366]:
  page=browser.new_page(viewport={"width":width,"height":850},service_workers="block")
  page.set_default_timeout(16000)
  errors=[]
  page.on("pageerror",lambda e:errors.append(type(e).__name__))
  def route(r):
   if r.request.method!="GET" or not r.request.url.startswith(base+"/"):return r.abort()
   r.continue_()
  page.route("**/*",route)
  assert page.goto(base+"/releases").ok
  assert page.get_by_role("link",name="Open recording",exact=True).get_attribute("href")=="/trust/app/live"
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  assert page.goto(base+"/admin").ok
  page.get_by_text("Staff access required",exact=True).wait_for()
  assert "Rewards and payment checks" not in page.locator("main").inner_text()
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  assert page.goto(base+"/payments").ok
  page.get_by_text("Card payments are currently unavailable",exact=False).wait_for()
  assert not page.locator('a[href*="buy.stripe.com"]').count()
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth") and not errors,errors
  page.close()
  print(width,"recording release link, staff gate, layout and payment hold passed")
 api=browser.new_context().request
 for path in ["admin/recognition","creators/recognition"]:
  res=api.get(base+"/api/v1/"+path)
  assert res.status==401,(path,res.status)
  print(path,"denied to guests")
 browser.close()
