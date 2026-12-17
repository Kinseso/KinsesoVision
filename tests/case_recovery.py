"""Two isolated browsers, fake media and disposable local records only."""
import hashlib,time,re
from pathlib import Path

def check_recovery(url,camera,observer,other,post,get,output=None):
 assert url=="http://localhost:3456"
 errors=[]
 def data(r):
  assert r.ok,(r.status,r.text()[:80])
  return r.json()["data"]
 def take(p,name):
  if output:p.screenshot(path=str(Path(output)/(name+".png")))
 device=data(post(camera,"devices",{"label":"Front dashcam"}))["id"]
 p=camera.new_page()
 dash=observer.new_page()
 for page in (p,dash):
  page.set_default_timeout(20000)
  page.on("pageerror",lambda err:errors.append(str(err)[:120]))
 def button(locator,name):
  return locator.get_by_role("button",name=name,exact=True)
 assert p.goto(url+"/trust/app/live",wait_until="networkidle").ok
 button(p,"Find connected cameras").click()
 p.locator("label").filter(has_text="Video input").locator("select").wait_for()
 button(p,"Record continuously").click()
 p.get_by_text("Cloud verified",exact=False).first.wait_for()
 assert dash.goto(url+"/trust/app/dashboard",wait_until="networkidle").ok
 dash.get_by_text("Signal received",exact=True).wait_for()
 notice=dash.get_by_role("link",name="Connection lost • Front dashcam")
 print("Separate recorder and monitoring browser connected")
 camera.set_offline(True)
 try:
  notice.wait_for(timeout=58000)
  assert button(p,"Retry uploads").is_disabled()
  assert "queued" in p.locator("main").inner_text()
  incident=notice.get_attribute("href").split("#case-")[1]
  print("Signal lost and incident opened")
 finally:
  camera.set_offline(False)
 dash.get_by_text("Signal back",exact=True).wait_for(timeout=30000)
 p.get_by_text(re.compile(r"(?<![0-9])0 queued")).first.wait_for()
 button(p,"Stop and disconnect").click()
 button(p,"Record continuously").wait_for()
 path="incidents/"+incident
 info=data(get(observer,path+"/recovery"))
 assert info["endReason"]=="return" and len(info["clips"])>=2
 assert get(other,path+"/recovery").status==404
 original=data(get(observer,path))
 assert original["clip"] and original["clip"] not in [c["id"] for c in info["clips"]]
 assert all(c["device"]==device for c in info["clips"])
 print("PASS same-camera search, first return and cross-account denial",len(info["clips"]),"matching clips")
 notice.click()
 panel=dash.get_by_role("group",name="Recordings around signal loss")
 button(panel,"Find related clips").click()
 panel.get_by_text("Signal returned",exact=True).wait_for()
 boxes=panel.get_by_role("checkbox")
 assert boxes.count()==len(info["clips"])
 preview=button(panel,"Preview clip "+info["clips"][0]["id"][-6:])
 preview.hover()
 dash.wait_for_timeout(350)
 assert preview.evaluate("b=>getComputedStyle(b).color")=="rgb(0, 78, 73)"
 preview.click()
 video=panel.locator("video")
 video.wait_for()
 for _ in range(50):
  if video.evaluate("v=>v.readyState>=1"):break
  dash.wait_for_timeout(150)
 assert video.evaluate("v=>v.videoWidth>0")
 grant=data(post(observer,"evidence/"+info["clips"][0]["id"]+"/playback",{}))
 assert hashlib.sha256(observer.request.get(url+grant["url"]).body()).hexdigest()==info["clips"][0]["sha256"]
 panel.evaluate("e=>e.scrollIntoView({block:'start'})")
 take(dash,"preview")
 button(panel,"Close preview "+info["clips"][0]["id"][-6:]).click()
 boxes.first.check()
 assert button(panel,"Search again").is_disabled()
 button(panel,"Clear selection").click()
 assert not boxes.first.is_checked()
 boxes.first.check()
 boxes.nth(1).check()
 for width in (320,390,1024,1366):
  dash.set_viewport_size(dict(width=width,height=850))
  panel.evaluate("e=>window.scrollBy(0,e.getBoundingClientRect().top-85)")
  dash.wait_for_timeout(400)
  assert dash.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
  if width in (390,1366):take(dash,"matches-"+str(width))
 print("PASS preview hash, selection reset and four screen widths")
 button(panel,"Add to timeline").click()
 dash.get_by_role("heading",name="Case timeline · 3 clips").wait_for()
 saved=data(get(observer,path))
 assert saved["clip"]==original["clip"] and saved["rev"]==original["rev"]+1
 assert [c["id"] for c in saved["context"]]==[c["id"] for c in info["clips"][:2]]
 button(dash,"Check recordings").click()
 dash.get_by_text("All fingerprints matched").wait_for()
 for row in info["clips"][:2]:
  assert data(get(observer,"evidence/"+row["id"]))["until"]==row["until"]
 dash.reload(wait_until="networkidle")
 dash.get_by_role("heading",name="Case timeline · 3 clips").wait_for()
 assert not errors,errors
 print("PASS timeline kept main clip, matched three fingerprints, unchanged expiry and persistence after reload")
 p.close()
 dash.close()

def check_first_clip(url,owner,post,get,output=None):
 """No earlier recording exists when the alert arrives."""
 assert url=="http://localhost:3456"
 def data(r):
  assert r.ok,r.status
  return r.json()["data"]
 device=data(post(owner,"devices",{"label":"Cabin camera"}))["id"]
 root="devices/"+device+"/"
 key=data(post(owner,root+"pair",{}))["key"]
 data(post(owner,root+"heartbeat",dict(key=key)))
 capture=int(time.time()*1000)
 assert data(post(owner,root+"interruption",dict(key=key)))
 alert=next(row for row in data(post(owner,"watch",{})) if row.get("device")==device)
 path="incidents/"+alert["id"]
 assert not alert.get("clip")
 p=owner.new_page()
 p.set_default_timeout(12000)
 assert p.goto(url+"/trust/app/incidents#case-"+alert["id"],wait_until="networkidle").ok
 panel=p.get_by_role("group",name="Recordings around signal loss")
 panel.get_by_role("button",name="Find related clips").click()
 panel.get_by_text("No new clips found.",exact=False).wait_for()
 data(post(owner,root+"heartbeat",dict(key=key)))
 blob=Path("public/trustcloud/cabin.webm").read_bytes()
 sha=hashlib.sha256(blob).hexdigest()
 item=data(post(owner,"uploads/init",dict(device=device,key=key,sequence=1,capture=capture,bytes=len(blob),sha256=sha)))
 upload="uploads/"+item["id"]
 assert owner.request.put(url+"/api/v1/"+upload+"/bytes",headers={"origin":url,"content-type":"video/webm","x-ticket":item["ticket"],"x-device":key},data=blob).ok
 data(post(owner,upload+"/complete",dict(key=key)))
 panel.get_by_role("button",name="Search again").click()
 panel.get_by_role("radio").check()
 assert p.get_by_label("Review notes").is_disabled()
 panel.get_by_role("button",name="Preview clip "+item["id"][-6:]).click()
 player=panel.locator("video")
 player.wait_for()
 for _ in range(40):
  if player.evaluate("v=>v.readyState>=1"):break
  p.wait_for_timeout(150)
 assert player.evaluate("v=>v.videoWidth>0")
 player.evaluate("v=>{v.pause(); v.currentTime=3.5; v.scrollIntoView({block:'center'})}")
 p.wait_for_timeout(800)
 if output:p.screenshot(path=str(Path(output)/"first-clip.png"))
 panel.get_by_role("button",name="Link as main recording").click()
 p.get_by_role("button",name="Check recordings").wait_for()
 assert data(get(owner,path))["clip"]==item["id"]
 assert data(get(owner,path+"/recovery"))["clips"]==[]
 print("PASS no original clip, empty state, search again after upload, preview, permanent main link and no duplicate")
 p.close()
