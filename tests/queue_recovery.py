"""Disposable account only. Insert a synthetic offline clip, verify recovery then retry."""
import hashlib,json,zipfile,subprocess
from pathlib import Path

def check_queue(ctx,url):
    page=ctx.new_page()
    page.set_default_timeout(18000)
    assert page.goto(url+"/trust/app/live",wait_until="networkidle").ok
    page.get_by_text("Record test scene",exact=True).wait_for()
    device=page.get_by_role("combobox",name="Device",exact=True).input_value()
    tenant=ctx.request.get(url+"/api/v1/account").json()["data"]["tenant"]
    original=Path("tests/test.webm").read_bytes()
    clips=[original]+[subprocess.check_output(["ffmpeg","-v","error","-i","tests/test.webm",
        "-c","copy","-metadata",f"title=segment-{i}","-f","webm","pipe:1"]) for i in range(1,6)]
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
    page.reload(wait_until="networkidle")
    page.get_by_text("Recover pending clips",exact=True).click()
    ctx.set_offline(True)
    try:
        page.wait_for_function("!navigator.onLine")
        assert page.get_by_role("button",name="Retry uploads").is_disabled()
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
    page.get_by_role("button",name="Retry uploads").click()
    page.get_by_text("Recover pending clips",exact=True).wait_for(state="detached",timeout=60000)
    page.get_by_text("Cloud verified",exact=False).first.wait_for()
    page.reload(wait_until="networkidle")
    page.get_by_text("Record test scene",exact=True).wait_for()
    assert not page.get_by_text("Recover pending clips",exact=True).count()
    evidence=ctx.request.get(url+"/api/v1/evidence")
    assert evidence.ok and all(digest in evidence.text() for digest in checksums)
    page.close()
    print("Offline backup, unchanged bytes, retained queue, six verified uploads and vault checksums passed")
