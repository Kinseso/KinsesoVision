"""Disposable account only. Insert a synthetic offline clip, verify recovery then retry."""
import hashlib,json,zipfile,subprocess
from pathlib import Path

def check_queue(ctx,url,output=None):
    assert url=="http://localhost:3456"
    page=ctx.new_page()
    page.set_default_timeout(18000)
    assert page.goto(url+"/trust/app/live",wait_until="networkidle").ok
    page.get_by_text("Record test scene",exact=True).wait_for()
    device=page.get_by_role("combobox",name="Device",exact=True).input_value()
    tenant=ctx.request.get(url+"/api/v1/account").json()["data"]["tenant"]
    original=Path("tests/test.webm").read_bytes()
    clips=[original]+[subprocess.check_output(["ffmpeg","-v","error","-i","tests/test.webm",
        "-c","copy","-metadata",f"title=segment-{i}","-f","webm","pipe:1"]) for i in range(1,24)]
    checksums={hashlib.sha256(clip).hexdigest() for clip in clips}
    assert len(checksums)==len(clips)
    key="kinseso-pending-"+tenant+"-"+device
    page.evaluate("""([name,data])=>new Promise((ok,fail)=>{
      const req=indexedDB.open(name,1)
      req.onerror=()=>fail()
      req.onsuccess=()=>{
        const db=req.result
        const tx=db.transaction("segments","readwrite")
        tx.oncomplete=()=>{db.close();ok()}
        tx.onabort=()=>fail()
        const start=Date.now()-data.length*2000
        data.forEach((clip,i)=>tx.objectStore("segments").add({capture:start+2000*i,motion:0,data:new Blob([new Uint8Array(clip)],{type:"video/webm"})}))
      }
    })""",[key,list(map(list,clips))])
    # A second camera must not pick up this queue, even when listed first.
    def register(label):
        r=ctx.request.post(url+"/api/v1/devices",headers={"origin":url},data={"label":label})
        assert r.ok
        return r.json()["data"]["id"]
    spare=register("Spare camera")
    panel=page.get_by_role("region",name="Local recording recovery")
    page.goto(url+"/trust/app/dashboard",wait_until="networkidle")
    panel.get_by_text("Queue fixture · 24 clips",exact=True).wait_for()
    assert not panel.get_by_text("Spare camera").count()
    assert "kinseso-pending-"+tenant+"-"+spare not in page.evaluate("async ()=>(await indexedDB.databases()).map(d=>d.name)")
    if output:panel.screenshot(path=str(output/"pending.png"))
    panel.get_by_role("link",name="Recover clips from Queue fixture").click()
    page.get_by_text("Recover pending clips",exact=True).wait_for()
    assert page.get_by_role("combobox",name="Device",exact=True).input_value()==device
    print("Dashboard detected 24 pending clips and opened only the correct camera")
    page.get_by_text("Recover pending clips",exact=True).click()
    ctx.set_offline(True)
    try:
        page.wait_for_function("!navigator.onLine")
        assert page.get_by_role("button",name="Retry uploads").is_disabled()
        with page.expect_download() as group:
            page.get_by_role("button",name="Save group 1 of 1").click()
        page.get_by_text(hashlib.sha256(group.value.path().read_bytes()).hexdigest(),exact=True).wait_for()
        with zipfile.ZipFile(group.value.path()) as archive:
            rows=json.loads(archive.read("manifest.json"))
            assert rows["status"]=="unverified-local-copy"
            assert len(rows["clips"])==len(clips)
            for record,expected in zip(rows["clips"],clips):
                assert archive.read(record["file"])==expected
                assert record["bytes"]==len(expected)
                assert record["sha256"]==hashlib.sha256(expected).hexdigest()
        print("Offline 24-clip ZIP, manifest, order and all hashes passed")
        with page.expect_download() as backup:
            page.get_by_role("button",name="Save local copy").first.click()
        with zipfile.ZipFile(backup.value.path()) as archive:
            assert archive.read("pending.webm")==original
            manifest=json.loads(archive.read("local-copy.json"))
            assert manifest["status"]=="unverified-local-copy"
            assert manifest["sha256"]==hashlib.sha256(original).hexdigest()
        assert page.get_by_role("button",name="Save local copy").count()==len(clips)
    finally:
        ctx.set_offline(False)
    # Local fixtures only. Damage the returned receipt without changing stored bytes.
    assert url.startswith("http://localhost:")
    def mismatch(route):
        res=route.fetch()
        assert res.ok
        obj=res.json()
        obj["data"]["sha256"]="0"*64
        route.fulfill(response=res,json=obj)
    page.route("**/uploads/*/complete",mismatch,times=1)
    page.get_by_role("button",name="Retry uploads").click()
    page.get_by_text("Cloud receipt did not match",exact=False).first.wait_for()
    assert page.get_by_role("button",name="Save local copy").count()==len(clips)
    # Lose one response after verification. The automatic retry must recover
    # via the server's existing receipt without a second copy or another click.
    def lost(route):
        assert route.fetch().ok
        route.abort()
    page.route("**/uploads/*/complete",lost,times=1)
    page.get_by_role("button",name="Retry uploads").click()
    page.get_by_text("Upload unconfirmed. Retrying",exact=False).first.wait_for()
    print("Mismatched receipt retained the local queue and lost response triggered automatic retry")
    page.get_by_text("Recover pending clips",exact=True).wait_for(state="detached",timeout=120000)
    page.get_by_text("Cloud verified",exact=False).first.wait_for()
    page.reload(wait_until="networkidle")
    page.get_by_text("Record test scene",exact=True).wait_for()
    assert not page.get_by_text("Recover pending clips",exact=True).count()
    evidence=ctx.request.get(url+"/api/v1/evidence")
    assert evidence.ok and all(digest in evidence.text() for digest in checksums)
    records=[rec for rec in evidence.json()["data"] if rec["sha256"] in checksums]
    assert len(records)==len(checksums)==24
    for rec in records:
        base=url+"/api/v1/evidence/"+rec["id"]
        playback=ctx.request.post(base+"/playback",headers={"origin":url},data={})
        assert playback.ok,playback.status
        path=playback.json()["data"]["url"]
        assert path.startswith("/api/v1/evidence/"+rec["id"]+"/media?token=")
        clip=ctx.request.get(url+path)
        assert clip.ok and hashlib.sha256(clip.body()).hexdigest()==rec["sha256"]
        if rec==records[0]:
            assert ctx.request.get(base+"/media?token=invalid").status in (403,404)
            partial=ctx.request.get(url+path,headers={"Range":"bytes=0-99"})
            assert partial.status==206 and partial.body()==clip.body()[:100]
    print("24 authenticated playback downloads, rejected invalid token and ranged seek passed")
    from incident_review import check_incident
    check_incident(ctx,url,sorted(records,key=lambda row: row["capture"])[10],output)
    # Force a local write failure on a synthetic scene. The original must
    # remain downloadable without being marked as safely stored.
    page.evaluate("""()=>{
      const add=IDBObjectStore.prototype.add
      IDBObjectStore.prototype.add=function(...args){
        if(this.name==='segments')throw new DOMException('fixture','QuotaExceededError')
        return add.apply(this,args)
      }
    }""")
    page.get_by_text("Record test scene",exact=True).click()
    alert=page.get_by_role("alert").filter(has_text="only in memory")
    alert.get_by_text("Recover pending clips").click()
    with page.expect_download() as download:
        alert.get_by_role("button",name="Save local copy").first.click()
    with zipfile.ZipFile(download.value.path()) as z:
        body=z.read("pending.webm")
        info=json.loads(z.read("local-copy.json"))
        assert info["status"]=="unverified-local-copy" and len(body)>0
        assert info["sha256"]==hashlib.sha256(body).hexdigest()
    assert len(ctx.request.get(url+"/api/v1/evidence").json()["data"])==len(evidence.json()["data"])
    print("Storage exhaustion preserved an unverified downloadable copy without a false cloud record")
    page.goto(url+"/trust/app/evidence",wait_until="networkidle")
    assert not panel.count()
    # Revocation allows local export only. Never fall back to another camera.
    page.goto(url+"/trust/app/live?device="+spare,wait_until="networkidle")
    page.get_by_text("Record test scene",exact=True).wait_for()
    page.evaluate("""([key,clip])=>new Promise((resolve,reject)=>{
      const r=indexedDB.open(key)
      r.onerror=()=>reject(r.error)
      r.onsuccess=()=>{
        const db=r.result,tx=db.transaction("segments","readwrite")
        tx.objectStore("segments").add({capture:Date.now(),motion:0,data:new Blob([new Uint8Array(clip)])})
        tx.oncomplete=()=>{db.close();resolve()}
        tx.onabort=()=>reject(tx.error)
      }
    })""",["kinseso-pending-"+tenant+"-"+spare,list(original)])
    assert ctx.request.post(url+"/api/v1/devices/"+spare+"/revoke",headers={"origin":url},data={}).ok
    page.reload(wait_until="networkidle")
    page.get_by_text("This camera is unavailable.",exact=False).wait_for()
    assert not page.get_by_text("Record test scene",exact=True).count()
    page.goto(url+"/trust/app/devices",wait_until="networkidle")
    panel.get_by_text("Spare camera · 1 clip",exact=True).wait_for()
    assert not panel.get_by_role("link").count()
    panel.get_by_role("button",name="Prepare local backup").click()
    panel.get_by_text("Recover pending clips").click()
    with page.expect_download() as local:
        panel.get_by_role("button",name="Save local copy").click()
    with zipfile.ZipFile(local.value.path()) as backup:
        assert backup.read("pending.webm")==original
    assert len(ctx.request.get(url+"/api/v1/evidence").json()["data"])==len(records)
    print("Cleared queue, revoked-device backup and invalid capture selection passed")
    page.close()
    print("Offline backup, unchanged bytes, retained queue, 24 verified uploads and vault checksums passed")
