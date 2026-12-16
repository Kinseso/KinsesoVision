"""Isolated production build smoke test with synthetic inputs and no hosted access."""
import os, secrets, subprocess, time, json, base64
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
base="http://localhost:3458"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=base,NEXTAUTH_SECRET=secrets.token_hex(36),
         VERCEL_ENV="development",VERCEL_GIT_COMMIT_REF="main",DATABASE_URL="postgresql://"+"localhost:55437/unused")
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3458"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(3)
 with sync_playwright() as driver:
  b=driver.chromium.launch(executable_path="/usr/bin/chromium")
  page=b.new_context(viewport={"width":390,"height":844},reduced_motion="reduce").new_page()
  page.set_default_timeout(11000)
  writes=[]
  errors=[]
  page.on("pageerror",lambda e:errors.append(type(e).__name__))
  page.on("response",lambda r:errors.append((r.status,urlsplit(r.url).path[:100])) if r.status>=400 else None)
  page.on("console",lambda m:print("console",m.type,m.text[:80]) if m.type=="error" else None)
  page.on("request",lambda r:writes.append(urlsplit(r.url).path) if r.method not in ("GET","HEAD") else None)
  page.route("**/*",lambda route:route.continue_() if route.request.url.startswith((base+"/","blob:","data:")) else route.abort())
  for path in ["/","/admin","/pricing","/releases","/analytics","/trust/creators?view=design","/studio/local"]:
   assert page.goto(base+path).status==200,path
   page.wait_for_timeout(380)
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),path
   if path=="/":
    page.wait_for_timeout(1800)
    box=page.locator(".kv-dir:has(.kv-intro) input[type=search]")
    box.fill("storyboard")
    print("entered",box.input_value(),page.locator(".kv-dir:has(.kv-intro) [role=status]").all_text_contents())
    page.wait_for_timeout(400)
    print("search matches",page.locator(".kv-dir:has(.kv-intro) .kv-grid a").count(),page.locator(".kv-dir:has(.kv-intro) .kv-grid a").first.get_attribute("href"),errors)
    assert page.locator(".kv-dir:has(.kv-intro) .kv-grid a").count()==1
    assert page.locator(".kv-dir:has(.kv-intro) .kv-grid a").first.get_attribute("href")=="/studio/local"
   if path=="/analytics":
    page.get_by_role("button",name="Retail example").click()
    page.get_by_text("2 rows · 130",exact=True).wait_for()
    writes.clear()
    page.locator('main input[type=file]').set_input_files(dict(name="sample.csv",mimeType="text/csv",buffer=b"Name,Amount\nDemo,12.00\nDemo,3.15\nMissing,invalid"))
    page.get_by_text("2 valid rows · 1 excluded · 1 group",exact=True).wait_for()
    with page.expect_download() as summary:
     page.get_by_role("button",name="Download grouped CSV").click()
    assert '"Demo",2,15.15' in summary.value.path().read_text()
    assert not writes
   if path.startswith("/trust/creators"):
    page.get_by_text("Sign in to join",exact=True).wait_for()
    assert page.locator("main a[href='/studio/local']").count()==1
   if path=="/admin":assert "Staff access required" in page.inner_text("body")
   if path=="/pricing":
    assert "Current plan details are temporarily unavailable" in page.inner_text("body")
    assert "checkout is not yet available" in page.inner_text("body")
    assert not page.locator('main form,main section').count()
   print(path,"mobile passed")
  assert page.request.get(base+"/api/v1/control").status==403
  assert page.request.post(base+"/api/billing/checkout").status==401
  assert page.request.get(base+"/api/v1/release").json()["localStudio"]
  editor=page.locator("#studio")
  btn=lambda name:editor.get_by_role("button",name=name,exact=True)
  writes.clear()
  editor.get_by_role("checkbox").check()
  btn("Cut scene").click()
  btn("Cut scene").click()
  editor.get_by_label("Headline").fill("Local preview")
  editor.get_by_role("slider").press("Home")
  png=base64.b64decode(page.evaluate("document.querySelector('#studio canvas').toDataURL().split(',')[1]"))
  editor.locator("input[accept*='jpeg']").set_input_files(dict(name="test.png",mimeType="image/png",buffer=png))
  btn("Remove visual").wait_for()
  import wave,io,math,struct
  audio=io.BytesIO()
  with wave.open(audio,"wb") as f:
   f.setparams((1,2,16000,0,"NONE",""))
   f.writeframes(b"".join(struct.pack("<h",int(8000*math.sin(k/6))) for k in range(16000)))
  editor.get_by_label("Narration script").fill("Example script")
  editor.get_by_label("Caption",exact=True).fill("")
  editor.get_by_label("Scene narration").set_input_files(dict(name="sample.wav",mimeType="audio/wav",buffer=audio.getvalue()))
  btn("Duplicate scene").click()
  btn("Remove narration").click()
  btn("Remove visual").click()
  btn("Move earlier").click()
  btn("Move later").click()
  btn("Cut scene").click()
  btn("Remove narration").wait_for()
  btn("Remove visual").wait_for()
  # Preserve both attachments through encrypted download and browser recovery.
  page.on("dialog",lambda dialog:dialog.accept())
  def unlock():
   editor.get_by_text("Encrypted backup & recovery",exact=True).click()
  def password(value="Testing on loopback only"):
   editor.get_by_label("Backup passphrase").fill(value)
  unlock()
  password()
  with page.expect_download() as backup:btn("Download encrypted project").click()
  ciphertext=backup.value.path().read_bytes()
  assert b"Local preview" not in ciphertext
  restored=dict(name="project.kcp",mimeType="application/octet-stream",buffer=ciphertext)
  editor.get_by_label("Headline").fill("Testing restore")
  password("Wrong test phrase")
  editor.get_by_label("Open encrypted project").set_input_files(restored)
  editor.get_by_text("Could not open this copy",exact=False).wait_for()
  assert editor.get_by_label("Headline").input_value()=="Testing restore"
  password()
  editor.get_by_label("Open encrypted project").set_input_files(restored)
  editor.get_by_text("Project restored.",exact=False).wait_for()
  assert editor.get_by_label("Headline").input_value()=="Local preview"
  assert btn("Render WebM").is_disabled()
  password()
  btn("Start autosave").click()
  editor.get_by_label("Headline").fill("Restored media")
  editor.get_by_text("Encrypted recovery saved",exact=False).wait_for()
  page.reload()
  page.wait_for_function("document.querySelector('#studio canvas')?.width===720")
  editor.get_by_role("checkbox").check()
  unlock()
  assert not editor.get_by_label("Backup passphrase").input_value()
  password()
  btn("Start autosave").click()
  editor.get_by_text("Autosave stopped.",exact=False).wait_for()
  password()
  btn("Recover last save").click()
  editor.get_by_text("Project restored.",exact=False).wait_for()
  assert editor.get_by_label("Headline").input_value()=="Restored media"
  btn("Remove narration").wait_for()
  btn("Remove visual").wait_for()
  btn("Delete recovery copy").click()
  editor.get_by_text("Recovery copy deleted.",exact=False).wait_for()
  password()
  btn("Recover last save").click()
  editor.get_by_text("No recovery copy",exact=False).wait_for()
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  print("Encrypted backup, wrong password, overwrite protection, reload, recovery and deletion passed.")
  btn("Approve scene").click()
  with page.expect_download() as srt:btn("Save SRT").click()
  assert "00:00:00,000 --> 00:00:01,000" in srt.value.path().read_text()
  assert "Example script" in srt.value.path().read_text()
  with page.expect_download() as image:btn("Save PNG").click()
  assert image.value.path().read_bytes().startswith(b"\x89PNG")
  with page.expect_download() as file:btn("Save storyboard").click()
  project=json.loads(file.value.path().read_text())
  assert project["scenes"][0]["media"] is None
  with page.expect_download() as captions:btn("Captions").click()
  assert "WEBVTT" in captions.value.path().read_text()
  holder=page.context.new_page()
  holder.route("**/*",lambda route:route.fulfill(status=200,content_type="text/html",body="<title>Local lock fixture</title>"))
  holder.goto(base+"/releases",wait_until="domcontentloaded")
  holder.evaluate("""() => {navigator.locks.request('kinseso-video-export',()=>new Promise(resolve=>{window.release=resolve}))}""")
  holder.wait_for_function("typeof window.release==='function'")
  page.bring_to_front()
  btn("Render WebM").click()
  editor.get_by_text("Another video is rendering.",exact=False).wait_for()
  holder.evaluate("window.release()")
  holder.close()
  print("Concurrent export blocked and lock released")
  btn("Render WebM").click()
  with page.expect_download() as clip:editor.get_by_text("Download video").click()
  assert clip.value.path().stat().st_size>1000
  subprocess.run(["ffprobe","-v","error","-show_entries","stream=codec_type",str(clip.value.path())],check=True)
  samples=subprocess.check_output(["ffmpeg","-v","error","-i",str(clip.value.path()),"-map","0:a:0","-f","s16le","-"])
  assert any(samples)
  page.set_viewport_size({"width":1366,"height":900})
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  assert not writes,writes
  assert not errors,errors
  print("Export, control restrictions, zero media writes and desktop layout passed.")
  b.close()
finally:
 server.terminate()
 server.wait(timeout=12)
