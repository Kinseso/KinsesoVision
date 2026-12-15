"""Authenticated loopback camera test with Chromium synthetic input only."""
from hashlib import sha256
from time import monotonic

def check_continuous(ctx, outsider, origin):
    assert origin == "http://localhost:3456"
    page = ctx.new_page()
    page.set_default_timeout(25000)
    page.add_init_script("""window.fixtureDigests=[];
    const record = MediaRecorder.prototype.start
    MediaRecorder.prototype.start = function(...args) {
      const t=Date.now()
      this.addEventListener("dataavailable",async e=>{
        if(e.data.size && Date.now()-t>=500) {
          const hash=await crypto.subtle.digest("SHA-256",await e.data.arrayBuffer())
          fixtureDigests.push([...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join(''))
        }
      })
      return record.apply(this,args)
    }""")
    assert page.goto(origin+"/trust/app/live",wait_until="networkidle").ok
    def button(name):return page.get_by_role("button",name=name,exact=True)
    button("Find connected cameras").click()
    page.locator("label").filter(has_text="Video input").locator("select").wait_for()
    button("Record continuously").click()
    page.get_by_text("Cloud verified",exact=False).first.wait_for()
    start=monotonic()
    for _ in range(2):
        ctx.set_offline(True)
        try:
            page.wait_for_function("!navigator.onLine && document.body.innerText.includes('3 queued')")
            assert button("Retry uploads").is_disabled()
        finally:
            ctx.set_offline(False)
        page.wait_for_function("navigator.onLine && document.body.innerText.includes('0 queued')")
    page.wait_for_function("fixtureDigests.length>=18",timeout=90000)
    page.wait_for_timeout(1200)
    page.evaluate("""() => {
      const v=Array.from(document.querySelectorAll('video')).find(v=>v.srcObject)
      const track=v.srcObject.getVideoTracks()[0]
      track.stop()
      track.dispatchEvent(new Event('ended'))
    }""")
    page.get_by_text("Feed interrupted.",exact=False).first.wait_for()
    button("Record continuously").wait_for()
    page.wait_for_timeout(1500)
    page.wait_for_function("document.body.innerText.includes('0 queued')")
    expected=page.evaluate("fixtureDigests")
    assert len(set(expected))==len(expected)>=18
    base=origin+"/api/v1/evidence"
    rows=ctx.request.get(base).json()["data"]
    assert sorted(r["sha256"] for r in rows)==sorted(expected),(len(rows),len(expected))
    for row in rows:
        path=base+"/"+row["id"]+"/playback"
        opts=dict(headers={"origin":origin},data={})
        if row==rows[0]:
            assert outsider.request.post(path,**opts).status in (403,404)
        grant=ctx.request.post(path,**opts).json()["data"]["url"]
        assert grant.startswith("/api/v1/evidence/")
        assert sha256(ctx.request.get(origin+grant).body()).hexdigest()==row["sha256"]
    print("Synthetic camera, two outages, simulated track end, access isolation and all playback digests passed",len(rows),"clips",round(monotonic()-start),"seconds after first upload")
    page.close()
