"""Check guest menu links, rendering and private requests on mobile and desktop. GET only."""
import os,sys,json,asyncio
from urllib.parse import urlsplit
from playwright.async_api import async_playwright
import secrets,subprocess,time
live="--live" in sys.argv
host="https://www.kinsesogroups.co.uk" if live else "http://localhost:3466"
compact="--compact" in sys.argv
widths=(320,1024) if compact else (390,1366)
height=568 if compact else 850
regional={"locale":"de-DE","timezone_id":"Asia/Kolkata"} if compact else {}
failures=[]
paths=json.load(open('scripts/public-menu.json'))
extra=['/','/test-centre','/login','/register','/access','/admin','/blog/first-clip','/blog/recording-check','/blog/compare-cover','/blog/first-order','/trust/arrival-id','/trust/gateway','/trust/app/billing','/trust/app','/trust','/health/care-operations','/health/staff-shifts']
async def run():
 async with async_playwright() as pw:
  proxy=os.getenv('HTTPS_PROXY') if live else None
  executable=os.getenv('CHROMIUM_EXECUTABLE') or ('/usr/bin/chromium' if live else None)
  b=await pw.chromium.launch(**({'executable_path':executable} if executable else {}),proxy={'server':proxy} if proxy else None)
  ctx=await b.new_context(viewport={'width':widths[0],'height':height},**regional,service_workers='block',reduced_motion="reduce")
  async def allow(r):
   req=r.request
   if req.method=='GET' and req.url.startswith((host+'/','blob:','data:')):await r.continue_()
   else: await r.abort()
  await ctx.route("**/*",allow)
  async def visit(path):
   page=await ctx.new_page()
   page.set_default_timeout(16000)
   errors=set()
   out={'path':path}
   def private_request(req):
    if req.url.startswith(host+'/api/v1/') and urlsplit(req.url).path.split('/')[3] in {'account','maintenance','jobs','incidents','local','creators','devices','notifications','shop','care-operations','care-staffing','staff-shifts'}:
     errors.add("private request "+urlsplit(req.url).path)
   page.on("request",private_request)
   page.on("pageerror",lambda e:errors.add('js:'+str(e)[:90]))
   page.on("response",lambda r:errors.add(str(r.status)+' '+urlsplit(r.url).path) if r.status>=400 else None)
   page.on("requestfailed",lambda r:errors.add('network '+urlsplit(r.url).path) if r.url.startswith(host+'/') and r.failure!='net::ERR_ABORTED' else None)
   page.on("console",lambda m:errors.add('console '+m.text[:70]) if m.type=='error' and not m.text.startswith("Failed to load resource:") else None)
   try:
    resp=await page.goto(host+path,wait_until='domcontentloaded',timeout=30000)
    out['status']=resp.status
    await page.locator('header.kv-top a[href="/login"]').first.wait_for(state='attached')
    if path.startswith('/trust/app/') or path in ['/ai','/stats','/report','/logistics']:
     await page.locator('main a[href="/login"]').first.wait_for(state="visible",timeout=5000)
    await page.wait_for_timeout(500)
    if path in paths:
     await page.locator("main h1").first.wait_for(state="visible",timeout=6000)
     await page.wait_for_function("document.title.length>0 && document.title!=='Kinseso Vision'",timeout=6000)
     out["tab"]=await page.title()
    for w in widths:
     if w!=widths[0]: await page.set_viewport_size({'width':w,'height':height})
     await page.wait_for_timeout(170)
     state=await page.evaluate('''()=>{const nodes=[...document.querySelectorAll('h1,h2,main h3')].filter(x=>x.getClientRects().length&&x.innerText.trim())
     return {overflow:document.documentElement.scrollWidth-innerWidth,title:nodes[0]?.innerText.slice(0,65),bad:/Application error|Internal Server Error|Something went wrong|Page not found|This page could not be found/i.test(document.body.innerText),links:[...new Set([...document.links].filter(a=>a.origin===location.origin&&a.getClientRects().length&&!a.pathname.startsWith('/api/')).map(a=>a.pathname))],images:[...document.images].filter(i=>i.complete&&!i.naturalWidth&&i.getClientRects().length).length}}''')
     if state['overflow']>1:errors.add(str(w)+' overflow '+str(state['overflow']))
     if state['bad']:errors.add('error message')
     if state['images']:errors.add('image')
     if path in paths and await page.title()!=out["tab"]:errors.add("unstable tab title")
     out['title']=state.get('title')
     out['other']=[x for x in state["links"] if x not in paths+extra]
     if not await page.locator('header.kv-top > a.kv-browser-link[href="/browser"]').is_visible():errors.add('missing browser link')
     menu=page.locator('.kv-launch')
     await menu.locator('summary').click()
     links=await menu.locator('.kv-grid a').evaluate_all("nodes=>nodes.map(n=>n.getAttribute('href'))")
     if sorted(links)!=sorted(paths):errors.add('unexpected menu links')
     if await menu.locator('.kv-grid a .kv-kind').count()!=len(paths):errors.add('missing service types')
     if path in paths:
      item=menu.locator(f'.kv-grid a[href="{path}"]')
      hint=await item.locator('.kv-hint').inner_text()
      kind=await item.locator('.kv-kind').inner_text()
      note=await page.locator('.kv-use-note').inner_text()
      if not hint or not kind or hint not in note or kind not in note:errors.add("service notice mismatch")
     if await menu.evaluate("e=>e.querySelector(':scope > div').scrollWidth>innerWidth+1"):errors.add(str(w)+' menu overflow')
     await page.keyboard.press('Escape')
     if await menu.get_attribute('open')!=None:errors.add('escape')
   except Exception as e:errors.add(type(e).__name__+' '+str(e).splitlines()[0][:88])
   out['errors']=sorted(errors)
   if errors or out.get("status")!=200:failures.append(path)
   print(json.dumps(out),flush=True)
   await page.close()
  todo=extra+paths
  for i in range(0,len(todo),3):await asyncio.gather(*(visit(p) for p in todo[i:i+3]))
  await b.close()
server=None
try:
 if not live:
  env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=host,NEXTAUTH_SECRET=secrets.token_hex(36),VERCEL_ENV="development",DATABASE_URL="postgresql://localhost:55437/unused")
  server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3466"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  time.sleep(3)
 asyncio.run(run())
 if failures:sys.exit("Check failed on "+", ".join(failures))
finally:
 if server:
  server.terminate()
  server.wait()
