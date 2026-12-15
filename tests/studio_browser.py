import base64, io, wave, subprocess, json
from pathlib import Path

def check_studio(paid, free, url):
    page=paid.new_page()
    page.set_default_timeout(12000)
    api=url+'/api/v1/studio'
    def button(label):
        return page.get_by_role("button",name=label,exact=True)
    def save(ctx,body):
        return ctx.request.post(api,data=body,headers={"origin":url})
    def stored():
        return paid.request.get(api).json()["projects"][0]
    assert page.goto(url+"/studio").status==200
    page.get_by_label("Project name").wait_for()
    page.on("dialog",lambda d:d.accept())
    page.get_by_label("Project name").fill("QA reel")
    page.get_by_label("Describe your idea").fill("A 4 second clothing advert")
    button("Build local storyboard").click()
    page.get_by_text("Scene 1 / 4",exact=True).wait_for()
    page.wait_for_function("document.querySelector('main output').textContent.includes('Saved privately')")
    assert page.evaluate("document.documentElement.scrollWidth-innerWidth")==0
    data=stored()
    assert len(data["body"]["scenes"])==4
    assert save(free,data).status==403
    assert save(paid,dict(data,revision=data["revision"]+2)).status==409
    assert paid.request.post(api,data=data,headers={"origin":"https://example.invalid"}).status==403
    assert free.request.get(api).json()["projects"]==[]
    assert paid.request.put(api,data=b"<svg/>",headers={"origin":url,"content-type":"image/png","x-media-rights":"confirmed"}).status==400
    png=base64.b64decode(page.evaluate("document.querySelector('main canvas').toDataURL().split(',')[1]"))
    page.locator("main input[type=file]").set_input_files(dict(name="frame.png",mimeType="image/png",buffer=png))
    page.get_by_text("Added to private media",exact=False).wait_for()
    page.get_by_role("button",name="Upload",exact=False).first.click()
    page.get_by_text("Detach visual",exact=True).wait_for()
    page.wait_for_timeout(1400)
    item=stored()["body"]["scenes"][0]["media"]
    assert item and free.request.get(api+"?asset="+item).status==404
    assert paid.request.delete(api+"?asset="+item,headers={"origin":url}).status==409
    buf=io.BytesIO()
    with wave.open(buf,"wb") as wav:
        wav.setparams((1,2,8000,0,"NONE","NONE"))
        wav.writeframes(b"\x00\x10\x00\xf0"*4000)
    page.locator("main input[type=file]").set_input_files(dict(name="sound.wav",mimeType="audio/wav",buffer=buf.getvalue()))
    page.get_by_role("button",name="WAV Upload",exact=False).first.click()
    page.wait_for_timeout(1500)
    assert stored()["body"]["scenes"][0]["voice"]
    page.reload()
    assert page.get_by_label("Project name").input_value()=="QA reel"
    page.get_by_text("Review caption timing",exact=True).click()
    assert button("Save timed transcript").is_disabled()
    page.get_by_role("button",name="Edit scene 2 · ",exact=False).click()
    page.wait_for_function("document.activeElement.id==='scene-caption'")
    page.locator("#scene-caption").fill("Fresh look · 你好")
    page.get_by_role("button",name="Edit scene 1 · ",exact=False).click()
    for i in range(4):
        if i:
            page.get_by_role("button",name=str(i+1)+" · 1s",exact=False).first.click()
        button("Approve scene").click()
    with page.expect_download() as pngfile:
        button("Save PNG").click()
    assert pngfile.value.path().read_bytes().startswith(b"\x89PNG")
    with page.expect_download() as captions:
        button("Captions").click()
    assert "00:00:04.000" in captions.value.path().read_text()
    for action,stamp in [("Save SRT","00:00:01,000"),("Save timed transcript","00:01 – 00:02")]:
        with page.expect_download() as saved:
            button(action).click()
        result=saved.value.path().read_text()
        assert stamp in result and "Fresh look · 你好" in result
    print("Authenticated timeline navigation, multilingual transcript and SRT approval gates passed.")
    button("Render WebM").click()
    with page.expect_download(timeout=25000) as video:
        page.get_by_text("Download video",exact=True).click(timeout=22000)
    path=video.value.path()
    streams=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",str(path)]))["streams"]
    assert {s["codec_type"] for s in streams}=={"audio","video"}
    frames=json.loads(subprocess.check_output(["ffprobe","-v","error","-select_streams","v","-show_entries","frame=pts_time","-of","json",str(path)]))["frames"]
    assert len(frames)>5 and float(frames[-1]["pts_time"])>=3
    page.get_by_label("Social Hub draft").fill("Private QA copy")
    button("Approve text for Social Hub").click()
    page.get_by_text("Saved to Social Hub",exact=False).wait_for()
    assert "Private QA copy" in paid.request.get(url+"/api/v1/creative").json()["data"]["draft"]["caption"]
    page.wait_for_function("!Array.from(document.querySelectorAll('main button')).find(b=>b.textContent==='Duplicate').disabled")
    button("Duplicate").click()
    page.wait_for_timeout(1400)
    assert len(paid.request.get(api).json()["projects"])==2
    page.set_viewport_size({"width":1280,"height":840})
    assert page.evaluate("document.documentElement.scrollWidth-innerWidth")==0
    page.close()
    print("Studio ownership, plan access, recovery, approvals, PNG, VTT, WebM audio/video, Social draft, duplication and layouts passed.")
