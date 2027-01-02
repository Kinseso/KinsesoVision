"""Built private Vault/CaseBoard with fabricated accounts and solid-colour clips only.
No real footage, hosted account, upload, police contact, external sharing or incident.
Existing export/playback read grants are intercepted wholly inside the browser.
"""
import base64, hashlib, io, json, os, re, secrets, subprocess, tempfile, time, zipfile
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
if os.getenv("TRUSTCLOUD_SYNTHETIC_BROWSER")!="yes":
 raise SystemExit("Explicitly synthetic loopback browser required")
origin="http://localhost:3493"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,NEXTAUTH_SECRET=secrets.token_hex(36),VERCEL_ENV="development",DATABASE_URL="postgresql://localhost:55437/unused")
source=Path("trust/lib/recovery-rehearsal.ts").read_text()
blue=base64.b64decode(re.search(r'originalBase64="([^"]+)"',source)[1])
expected=re.search(r'exampleFingerprint="([a-f0-9]{64})"',source)[1]
assert hashlib.sha256(blue).hexdigest()==expected
with tempfile.TemporaryDirectory() as tmp:
 redpath=Path(tmp)/"red.webm"
 subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-f","lavfi","-i","color=c=red:s=32x32:r=4:d=1","-an","-c:v","libvpx","-threads","1","-map_metadata","-1","-y",str(redpath)],check=True)
 red=redpath.read_bytes()
now=int(time.time()*1000)
first=now-10000
ids=["11111111-1111-4111-8111-111111111111","33333333-3333-4333-8333-333333333333"]
caseid="44444444-4444-4444-8444-444444444444"
videos=dict(zip(ids,[blue,red]))
def clip(i):
 b=videos[ids[i]]
 return {"id":ids[i],"device":"fixture-camera","source":"Synthetic colour","capture":first+2000*i,"until":now+86400000,"verified":now,"bytes":len(b),"sha256":hashlib.sha256(b).hexdigest(),"saved":False,"status":"Verified","view":"Front"}
clips=[clip(0),clip(1)]
def stamp(c):
 return {k:c[k] for k in ("capture","bytes","sha256","view")}
notes="Fictional timing discrepancy: camera-reported timestamp differs from illustrative reviewer recollection by 120 seconds. Expected middle clip unavailable. Actual scene time unknown."
case={"id":caseid,"title":"Synthetic provenance case","created":now,"capture":first,"clip":ids[0],"recording":stamp(clips[0]),"context":[dict(stamp(clips[1]),id=ids[1])],"rev":0,"status":"Review","severity":"Medium","reviewer":"Account owner","notes":notes,"moments":[{"clip":ids[1],"ms":500,"note":"Synthetic marked moment"}],"history":[]}
api={"maintenance":True,"jobs":True,"account":{"tenant":"synthetic-tenant","limits":{"name":"Synthetic pilot","days":7,"cameras":5},"workspaceBytes":96000000,"usage":len(blue)+len(red),"cameras":1},"devices":[{"id":"fixture-camera","label":"Fictional camera"}],"evidence":clips,"incidents":[case],"settings":{"alerts":True},"shares":[],"creators/alerts":{"calls":0,"messages":0,"requests":0},"support":{"count":0},"incidents/"+caseid:case}
for c in clips:
 api["evidence/"+c["id"]]=c
 api["evidence/"+c["id"]+"/playback"]={"url":"/fixture-media/"+c["id"]}
 api["evidence/"+c["id"]+"/export"]=c
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3493"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
 time.sleep(3)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/usr/bin/chromium"))
  for width in (320,390,1366):
   ctx=browser.new_context(viewport={"width":width,"height":850},service_workers="block",timezone_id="UTC")
   calls=[];errors=[];unavailable=set()
   def route(r):
    u=urlsplit(r.request.url);method=r.request.method
    if r.request.url.startswith(("data:","blob:")):r.continue_();return
    if u.scheme+"://"+u.netloc!=origin:errors.append("external");r.abort();return
    if u.path=="/api/auth/session":
     r.fulfill(json={"user":{"name":"Synthetic member","email":"fixture@example.invalid","id":"fixture"},"expires":"2099-01-01T00:00:00.000Z"});return
    if u.path.startswith("/fixture-media/"):
     id=u.path.rsplit("/",1)[-1]
     if id in unavailable:r.fulfill(status=404,body="Synthetic unavailable");return
     r.fulfill(status=200,body=videos[id],content_type="video/webm");return
    if u.path.startswith("/api/v1/"):
     path=u.path.removeprefix("/api/v1/");calls.append((method,path))
     if path in ["maintenance","jobs"] or path.endswith(("/playback","/export")) or method=="GET":
      if path in api:r.fulfill(json={"data":api[path],"requestId":"fixture"});return
     r.fulfill(status=401,json={"message":"Synthetic fixture only"});return
    if method=="GET":r.continue_();return
    errors.append(("mutation",method,u.path));r.abort()
   ctx.route("**/*",route)
   p=ctx.new_page();p.set_default_timeout(20000);p.on("pageerror",lambda e:errors.append(str(e)))
   assert p.goto(origin+"/trust/app/evidence").ok
   panel=p.get_by_role("region",name="Synthetic recovery readiness rehearsal")
   panel.wait_for();p.wait_for_load_state("networkidle")
   panel.get_by_text("Recovery readiness rehearsal · private synthetic sample",exact=True).click()
   before=p.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")
   offset=len(calls);ctx.set_offline(True)
   panel.get_by_role("button",name="Run synthetic rehearsal").click()
   panel.get_by_text("Unchanged sample clip: checksum matched.",exact=True).wait_for()
   panel.get_by_text("Changed sample clip: checksum mismatch detected.",exact=True).wait_for()
   panel.get_by_text("Missing sample clip: not checked; no bytes available.",exact=True).wait_for()
   panel.get_by_text("Estimated gap · 1.00 s.",exact=True).wait_for()
   panel.get_by_text("The recollection is 120 seconds later",exact=False).wait_for()
   assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
   assert p.evaluate("JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)])")==before
   assert not [path for m,path in calls[offset:] if path not in ("creators/alerts","support")]
   ctx.set_offline(False)
   p.get_by_label("Search verified clips").fill(clips[1]["sha256"])
   p.get_by_text("1 matching loaded clips",exact=False).wait_for()
   row=p.locator("#clip-"+ids[1]);assert row.is_visible()
   assert not p.locator("#clip-"+ids[0]).count()
   with p.expect_download() as d:row.get_by_role("button",name="Download original",exact=True).click()
   assert d.value.path().read_bytes()==red
   p.get_by_text("Download hash verified",exact=True).wait_for()
   row.get_by_role("link",name="Open case · Synthetic provenance case").click()
   p.get_by_role("heading",name="Case timeline · 2 clips").wait_for()
   p.get_by_role("group",name="Case timeline").get_by_role("button").first.click()
   p.get_by_text("Estimated gap · 1.00 s",exact=True).wait_for()
   p.get_by_label("Find an incident").fill("Synthetic marked moment")
   assert p.get_by_role("button",name=re.compile("Synthetic provenance case")).count()==1
   p.get_by_label("Review notes").wait_for()
   assert p.get_by_label("Review notes").input_value()==notes
   export=p.get_by_role("button",name="Download case and all clips",exact=True)
   with p.expect_download() as dl:export.click()
   with zipfile.ZipFile(io.BytesIO(dl.value.path().read_bytes())) as z:
    manifest=json.loads(z.read("manifest.json"));saved=json.loads(z.read("case.json"))
    assert saved["notes"]==notes and saved["moments"][0]["note"]=="Synthetic marked moment"
    for ref in manifest["clips"]:
     assert z.read(ref["file"])==videos[ref["id"]]
     assert hashlib.sha256(z.read(ref["file"])).hexdigest()==ref["sha256"]
   # A linked original becoming unavailable must stop the entire export.
   unavailable.add(ids[1]);downloads=[]
   p.on("download",lambda d:downloads.append(d.suggested_filename))
   export.click()
   p.get_by_text("could not be retrieved. No partial ZIP was created",exact=False).wait_for()
   assert not downloads,downloads
   assert not errors,errors
   ctx.close()
   print(width,"offline rehearsal/hash/gap, quick private checksum and marked moment search, original-byte download/ZIP, and missing-linked-clip rejection passed",flush=True)
  for staff in (False,True):
   ctx=browser.new_context(viewport={"width":390,"height":850},service_workers="block")
   p=ctx.new_page()
   def guard(r):
    u=urlsplit(r.request.url)
    if u.scheme+"://"+u.netloc!=origin:return r.abort()
    if u.path=="/api/auth/session":
     return r.fulfill(json={"user":{"id":"staff-fixture","name":"Fictional staff","staffVerified":True},"expires":"2099-01-01T00:00:00.000Z"} if staff else {})
    if staff and u.path.startswith("/api/v1/"):
     path=u.path.removeprefix("/api/v1/")
     if path in api:return r.fulfill(json={"data":api[path],"requestId":"fixture"})
     return r.fulfill(status=401,json={"message":"Fixture only"})
    if r.request.method=="GET":r.continue_();return
    r.abort()
   ctx.route("**/*",guard)
   assert p.goto(origin+"/trust/app/evidence").ok
   if staff:p.get_by_role("heading",name="Recording library").wait_for()
   else:p.get_by_text("Sign in to open your private workspace.",exact=True).wait_for()
   assert not p.get_by_role("region",name="Synthetic recovery readiness rehearsal").count()
   ctx.close()
  guest=browser.new_context().request
  assert guest.get(origin+"/api/v1/evidence/"+ids[0]).status==401
  print("Signed-out actual API denied; private exercise hidden for guest and synthetic staff.",flush=True)
  browser.close()
finally:
 server.terminate();server.wait(timeout=12)
