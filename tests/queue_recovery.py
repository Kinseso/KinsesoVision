"""Disposable account only. Insert a synthetic offline clip, verify recovery then retry."""
import hashlib,json,zipfile
from pathlib import Path

def check_queue(ctx,url):
    page=ctx.new_page()
    page.set_default_timeout(18000)
    assert page.goto(url+"/trust/app/live",wait_until="networkidle").ok
    page.get_by_text("Record test scene",exact=True).wait_for()
    device=page.get_by_role("combobox",name="Device",exact=True).input_value()
    tenant=ctx.request.get(url+"/api/v1/account").json()["data"]["tenant"]
    original=Path("tests/test.webm").read_bytes()
    key="kinseso-pending-"+tenant+"-"+device
    page.evaluate("""([name,data])=>new Promise((ok,fail)=>{
      const req=indexedDB.open(name,1)
      req.onerror=()=>fail()
      req.onsuccess=()=>{
        const db=req.result
        const tx=db.transaction("segments","readwrite")
        tx.oncomplete=()=>{db.close();ok()}
        tx.onabort=()=>fail()
        tx.objectStore("segments").add({capture:Date.now(),motion:0,data:new Blob([new Uint8Array(data)],{type:"video/webm"})})
      }
    })""",[key,list(original)])
    page.reload(wait_until="networkidle")
    page.get_by_text("Recover pending clips",exact=True).click()
    ctx.set_offline(True)
    try:
        page.wait_for_function("!navigator.onLine")
        assert page.get_by_role("button",name="Retry uploads").is_disabled()
        with page.expect_download() as backup:
            page.get_by_role("button",name="Save local copy").click()
        with zipfile.ZipFile(backup.value.path()) as archive:
            assert archive.read("pending.webm")==original
            manifest=json.loads(archive.read("local-copy.json"))
            assert manifest["status"]=="unverified-local-copy"
            assert manifest["sha256"]==hashlib.sha256(original).hexdigest()
        assert page.get_by_role("button",name="Save local copy").count()==1
    finally:
        ctx.set_offline(False)
    page.get_by_role("button",name="Retry uploads").click()
    page.get_by_text("Cloud verified",exact=False).first.wait_for()
    page.reload(wait_until="networkidle")
    page.get_by_text("Record test scene",exact=True).wait_for()
    assert not page.get_by_text("Recover pending clips",exact=True).count()
    assert manifest["sha256"] in ctx.request.get(url+"/api/v1/evidence").text()
    page.close()
    print("Offline backup, unchanged bytes, retained queue, verified upload and vault checksum passed")
