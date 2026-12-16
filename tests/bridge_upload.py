"""Real FFmpeg and disposable server, synthetic source and directory picker."""
import base64, hashlib, subprocess, sys, tempfile
from pathlib import Path

def check_bridge(ctx, outsider, origin):
    assert origin == "http://localhost:3456"
    page = ctx.new_page()
    page.set_default_timeout(20000)
    assert page.goto(origin+"/trust/app/live",wait_until="networkidle").ok
    with tempfile.TemporaryDirectory() as folder:
        stream = subprocess.check_output(["ffmpeg","-v","error","-f","lavfi","-i",
            "testsrc2=s=160x120:r=15","-t","12","-c:v","mpeg2video","-f","mpegts","-"])
        subprocess.run([sys.executable,"scripts/camera-bridge.py",folder,"--clips","3"],input=stream,check=True)
        files = sorted(Path(folder).glob("KTC-*.webm"))
        assert len(files) == 3
        clips = {p.name:p.read_bytes() for p in files}
    page.evaluate("""items=>{window.showDirectoryPicker=async()=>({
        async *values(){for(const [name,bytes] of items)yield {name,kind:'file',
        getFile:async()=>new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],name)}}
    })}""",[[k,base64.b64encode(v).decode()] for k,v in reversed(clips.items())])
    page.get_by_role("button",name="Watch RTSP bridge folder").click()
    digests = {hashlib.sha256(v).hexdigest() for v in clips.values()}
    assert len(digests)==3
    for _ in range(32):
        page.wait_for_timeout(500)
        records = ctx.request.get(origin+"/api/v1/evidence").json()["data"]
        if digests == {r["sha256"] for r in records}:break
    assert len(records)==3 and digests=={r["sha256"] for r in records}
    page.get_by_role("button",name="Stop and disconnect").click()
    for rec in records:
        path = origin+"/api/v1/evidence/"+rec["id"]+"/playback"
        assert outsider.request.post(path,headers={"origin":origin},data={}).status in (403,404)
        link=ctx.request.post(path,headers={"origin":origin},data={}).json()["data"]["url"]
        assert link.startswith("/api/v1/evidence/")
        assert hashlib.sha256(ctx.request.get(origin+link).body()).hexdigest()==rec["sha256"]
    print("Synthetic bridge, simulated folder, authenticated upload, isolation and playback of all three clips passed.")
    page.close()
