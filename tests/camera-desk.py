"""No external apps or real feeds. Use Chromium's built-in fake camera, even on --live."""
import hashlib,os,secrets,subprocess,sys,time,json
from playwright.sync_api import sync_playwright
live="--live" in sys.argv
host="https://www.kinsesogroups.co.uk" if live else "http://localhost:3498"
server=None
if not live:
 env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=host,NEXTAUTH_SECRET=secrets.token_hex(36),DATABASE_URL="postgresql://localhost:55437/unused",VERCEL_ENV="development")
 server=subprocess.Popen(["node_modules/.bin/next","start","-p","3498","-H","127.0.0.1"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 time.sleep(3)
try:
 with sync_playwright() as pw:
  proxy=os.environ.get("HTTPS_PROXY") if live else None
  b=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"],proxy={"server":proxy} if proxy else None)
  for width in (320,390,1366):
   p=b.new_page(viewport={"width":width,"height":820},service_workers="block",reduced_motion="reduce")
   p.set_default_timeout(25000)
   errors=[]
   def guard(r):
    if r.request.method!="GET" or not r.request.url.startswith((host+"/","data:","blob:")):errors.append(r.request.method);r.abort()
    else:r.continue_()
   p.route("**/*",guard)
   p.on("pageerror",lambda e:errors.append(str(e)[:80]))
   assert p.goto(host+"/trust/demo#camera",wait_until="networkidle").ok
   d=p.locator("#camera")
   def button(name):return d.get_by_role("button",name=name,exact=True)
   def fit():assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
   def grab():
    assert button("Open camera").is_disabled()
    d.get_by_label("I have permission",exact=False).check()
    button("Open camera").click()
    d.get_by_text("Live ·",exact=False).wait_for()
   fit()
   assert p.evaluate("!document.querySelector('#camera video').srcObject")
   d.get_by_label("Clip length").select_option("4")
   d.get_by_label("Preferred height").select_option("360")
   if width==390:d.get_by_label("Include microphone sound").check()
   grab();fit()
   assert d.locator("video").evaluate("v=>{window.input=v.srcObject;return input.getAudioTracks().length}")==int(width==390)
   if os.getenv("TC_DESK_OUTPUT"):
    d.screenshot(path=os.path.join(os.environ["TC_DESK_OUTPUT"],f"desk-{width}.png"))
   with p.expect_download() as png:button("Save a photo").click()
   assert png.value.path().read_bytes().startswith(b"\x89PNG")
   button("Record 4 seconds").click()
   p.wait_for_timeout(1400)
   if width==320:button("Stop recording").click()
   if width==1366:p.evaluate("input.getVideoTracks()[0].dispatchEvent(new Event('ended'))")
   button("Save original video").wait_for()
   fit()
   assert p.evaluate("input.getTracks().every(t=>t.readyState==='ended')")
   with p.expect_download() as f:button("Save original video").click()
   raw=f.value.path().read_bytes()
   assert hashlib.sha256(raw).hexdigest()==d.locator("code").inner_text()
   tracks=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries","stream=codec_type","-of","json",str(f.value.path())]))["streams"]
   assert sorted(t["codec_type"]for t in tracks)==(["audio","video"] if width==390 else ["video"])
   d.locator("video").evaluate("v=>v.play()")
   p.wait_for_function("document.querySelector('#camera video').currentTime>0")
   if width==1366:d.get_by_text("Signal interrupted.",exact=False).wait_for()
   button("Clear and start again").click()
   button("Keep reviewing").click()
   button("Clear and start again").click()
   button("Discard local copy").click()
   assert not d.locator("code").count() and not d.get_by_label("Include microphone sound").is_checked()
   grab()
   button("Close camera").click()
   assert not errors,errors
   print(width,"PASS synthetic device consent, photo, original download, tracks, playback, hash, release and clear. No writes.",len(raw))
   p.close()
  b.close()
finally:
 if server:server.terminate();server.wait(timeout=10)
