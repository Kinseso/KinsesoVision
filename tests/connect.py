"""No hardware, real recordings, writes to the service or real NFC tags."""
import os,secrets,subprocess,sys,time
from playwright.sync_api import sync_playwright
live="--live" in sys.argv
host="https://www.kinsesogroups.co.uk" if live else "http://localhost:3481"
server=None
if not live:
 env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=host,NEXTAUTH_SECRET=secrets.token_hex(36),DATABASE_URL="postgresql://localhost:55437/unused",VERCEL_ENV="development")
 server=subprocess.Popen(["node_modules/.bin/next","start","-p","3481","-H","127.0.0.1"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 time.sleep(3)
try:
 with sync_playwright() as pw:
  proxy=os.environ.get("HTTPS_PROXY") if live else None
  b=pw.chromium.launch(executable_path="/usr/bin/chromium",proxy={"server":proxy} if proxy else None)
  for width in (320,390,1366):
   p=b.new_page(viewport={"width":width,"height":850},service_workers="block",reduced_motion="reduce")
   p.set_default_timeout(14000)
   errors=[]
   def guard(r):
    if r.request.method!="GET" or not r.request.url.startswith((host+"/","data:","blob:")):errors.append(r.request.method);r.abort()
    else:r.continue_()
   p.route("**/*",guard)
   p.on("pageerror",lambda e:errors.append(str(e)[:90]))
   p.add_init_script("""window.calls=0;window.writes=[];
    navigator.mediaDevices.getUserMedia=()=>{window.calls++; throw Error("unexpected camera")}
    window.NDEFReader=undefined;""")
   if width==320:p.add_init_script("window.MediaRecorder=undefined")
   assert p.goto(host+"/trust/connect",wait_until="networkidle").ok
   d=p.get_by_role("main").filter(has=p.get_by_role("heading",name="Connect a device")).last
   def button(name):return d.get_by_role("button",name=name,exact=True)
   def fit():assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
   def snap(label):
    if os.environ.get("TAP_SHOTS"):p.screenshot(path=os.environ["TAP_SHOTS"]+"/"+label+str(width)+".png",full_page=True)
   d.get_by_text("Continuous capture unavailable" if width==320 else "Camera and WebM features",exact=False).wait_for()
   fit();snap("phone")
   for name,path in [("This phone","/trust/app/live"),("Wi-Fi camera","/trust/demo#camera-fit"),("Card or file","/trust/app/evidence#import")]:
    button(name).click()
    assert button(name).get_attribute("aria-pressed")=="true"
    assert d.locator('section[aria-live] a').first.get_attribute("href")==path
    fit()
   button("NFC & QR").click()
   d.get_by_text("Tag writing is unavailable",exact=False).wait_for();fit()
   assert d.get_by_role("img",name="QR code",exact=False).evaluate("async img=>{await img.decode();return img.naturalWidth}")>0
   snap("qr")
   assert p.evaluate("calls===0 && writes.length===0")
   p.evaluate("""window.NDEFReader=class{
     write(data,opts){window.writes.push([data,opts.overwrite]);return Promise.resolve()}
     scan(opts){window.check=this;window.cancel=opts.signal;return Promise.resolve()}
   };window.emit=v=>check.onreading({message:{records:[{recordType:'url',data:new DataView(new TextEncoder().encode(v).buffer)}]}});undefined""")
   button("This phone").click();button("NFC & QR").click()
   write=button("Write blank tag");assert write.is_disabled()
   d.get_by_role("checkbox").check();write.click()
   d.get_by_text("Your phone reported",exact=False).wait_for()
   target="https://www.kinsesogroups.co.uk/trust/connect"
   assert p.evaluate("writes")==[[{"records":[{"recordType":"url","data":target}]},False]]
   assert not d.get_by_role("checkbox").is_checked()
   for value,outcome in [(target,"exact Kinseso setup link"),(target+"?untrusted=1","No link was opened")]:
    button("Check tag").click();p.evaluate("v=>emit(v)",value)
    d.get_by_text(outcome,exact=False).wait_for()
    assert p.evaluate("cancel.aborted")
   button("Check tag").click();button("Cancel NFC").click()
   assert p.evaluate("cancel.aborted && check.onreading===null")
   button("Check tag").click();button("Card or file").click()
   p.wait_for_function("cancel.aborted")
   assert p.url==host+"/trust/connect" and p.evaluate("calls===0") and not errors,errors
   print(width,"PASS routes, browser capability, QR, simulated blank-tag request, exact check, rejected changed link, cancel, cleanup and zero camera or service writes")
   p.close()
  b.close()
finally:
 if server:server.terminate();server.wait()
