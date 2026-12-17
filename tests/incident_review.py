"""Two tabs of a disposable account and a verified synthetic recording."""
import hashlib
import json
import zipfile
import secrets


def check_incident(ctx, url, record, output=None):
    assert url == "http://localhost:3456"
    base = url + "/api/v1/incidents"
    vault=ctx.new_page()
    vault.set_default_timeout(12000)
    vault.goto(url + "/trust/app/evidence",wait_until="networkidle")
    vault.locator("#clip-"+record["id"]).get_by_role("link",name="Create case from clip").click()
    vault.get_by_label("Incident title").wait_for()
    vault.wait_for_function("id=>document.querySelector('select[name=clip]').value===id",arg=record["id"])
    vault.get_by_label("Incident title").fill("Parked vehicle test")
    vault.get_by_role("button",name="Create incident").click()
    vault.get_by_role("heading",name="Parked vehicle test",exact=True).wait_for()
    url_case=vault.url
    assert "#case-" in url_case
    case=ctx.request.get(base+"/"+url_case.split("#case-")[1]).json()["data"]
    assert case["recording"]["sha256"]==record["sha256"] and case["clip"]==record["id"]
    vault.get_by_role("button",name="Review clip",exact=True).click()
    vault.wait_for_function("()=>document.querySelector('section video')?.currentTime>0")
    vault.get_by_role("button",name="Close player").click()
    assert vault.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print("Vault preselection, signed-in creation and inline playback passed")
    vault.close()
    tabs = [ctx.new_page(), ctx.new_page()]
    for i, page in enumerate(tabs):
        page.set_default_timeout(13000)
        if i == 0:
            page.set_viewport_size(dict(width=1280, height=850))
        page.goto(url_case, wait_until="networkidle")

    def button(scope, name):
        return scope.get_by_role("button", name=name, exact=True)

    first, second = [page.locator("#case-" + case["id"]) for page in tabs]
    button(first,"Review clip").click()
    player=first.get_by_label("Case recording")
    player.evaluate("async v=>{if(v.readyState<1)await new Promise(done=>v.addEventListener('loadedmetadata',done,{once:true}));v.pause();v.currentTime=.4}")
    button(first,"Mark this moment").click()
    first.get_by_label("Note at 00:00.400").fill("Movement near the window")
    first.get_by_label("Reviewer label").fill("Fleet desk")
    first.get_by_label("Priority").select_option("High")
    first.get_by_label("Review notes").fill("First review of the sample footage.")
    second.get_by_label("Review notes").fill("Draft from the second tab.")
    button(first, "Confirm").click()
    first.get_by_text("Review saved · Confirmed", exact=True).wait_for()
    button(second, "Reject").click()
    second.get_by_text("This case changed.", exact=False).wait_for()
    assert second.get_by_label("Review notes").input_value() == "Draft from the second tab."
    assert "First review of the sample footage." in second.get_by_role("alert").inner_text()
    assert button(second, "Save notes").is_disabled()
    if output:
        second.screenshot(path=str(output / "conflict.png"))
    button(second, "Keep my edits for review").click()
    second.get_by_label("Review notes").fill("First review of the sample footage. Second review added.")
    button(second, "Save notes").click()
    second.get_by_text("Review saved · Confirmed", exact=True).wait_for()
    saved = ctx.request.get(base + "/" + case["id"]).json()["data"]
    assert saved["rev"] == 2 and saved["reviewer"] == "Fleet desk" and saved["severity"] == "High"
    assert len(saved["history"]) == 2 and saved["status"] == "Confirmed"
    assert "Second review" in saved["notes"]
    assert saved["moments"]==[{"ms":400,"note":"Movement near the window"}]
    button(second,"Review clip").click()
    button(second,"00:00.400").click()
    assert abs(second.get_by_label("Case recording").evaluate("v=>v.currentTime")-.4)<.01
    button(second,"Close player").click()
    assert tabs[1].evaluate("document.documentElement.scrollWidth<=innerWidth")
    print("Two-tab conflict kept both drafts visible and prevented a stale decision")

    with tabs[1].expect_download() as download:
        button(second, "Download case and recording").click()
    zip_path = download.value.path()
    with zipfile.ZipFile(zip_path) as archive:
        assert archive.namelist() == ["original.webm", "case.json", "manifest.json"]
        assert json.loads(archive.read("case.json")) == saved
        meta = json.loads(archive.read("manifest.json"))
        assert hashlib.sha256(archive.read("original.webm")).hexdigest() == record["sha256"] == meta["sha256"]
        assert hashlib.sha256(archive.read("case.json")).hexdigest() == meta["caseSHA256"]
    digest = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    second.get_by_text(digest, exact=True).wait_for()
    if output:
        second.screenshot(path=str(output / "case.png"))
    check = tabs[1]
    check.goto(url + "/recording-check", wait_until="networkidle")
    ctx.set_offline(True)
    try:
        picker = check.get_by_label("Single or grouped recording ZIP")
        check.get_by_label("Saved ZIP fingerprint").fill(digest)
        data = zip_path.read_bytes()
        picker.set_input_files(dict(name="case.zip",mimeType="application/zip",buffer=data))
        check.get_by_text("Case file checksum matches", exact=False).wait_for()
        check.get_by_text("ZIP fingerprint and all clip checksums match.", exact=True).wait_for()
        if output:
            check.locator("main section").last.screenshot(path=str(output / "verified.png"))
        changed = data.replace(b"Second review", b"Edited review", 1)
        assert changed != data
        picker.set_input_files(dict(name="case.zip",mimeType="application/zip",buffer=changed))
        check.get_by_text("Check failed.",exact=False).wait_for()
        assert not button(check, "Download check report").count()
    finally:
        ctx.set_offline(False)
    print("Original recording, exported case, manifest and offline comparison passed. Altered notes rejected.")
    tabs[0].goto(url + "/report", wait_until="networkidle")
    tabs[0].get_by_role("searchbox").last.fill("Fleet desk")
    tabs[0].get_by_role("heading", name="Parked vehicle test").wait_for()
    check.goto(url+"/trust/app/incidents",wait_until="networkidle")
    check.get_by_label("Incident title").fill("Missing clip")
    button(check,"Create incident").click()
    check.get_by_role("heading",name="Missing clip",exact=True).wait_for()
    section=check.locator("section[id^=case-]")
    button(section,"Confirm").click()
    section.get_by_text("Review saved · Confirmed", exact=True).wait_for()
    section.get_by_label("Link a verified recording").select_option(record["id"])
    button(section,"Attach recording").click()
    section.get_by_text("Review saved · Review",exact=True).wait_for()
    assert not section.get_by_label("Link a verified recording").count()
    section.get_by_label("Review notes").fill("Private draft")
    check.get_by_label("Find an incident").fill("Fleet desk")
    check.get_by_label("Filter cases by status").select_option("Confirmed")
    target=check.get_by_role("button",name="Parked vehicle test")
    check.once("dialog",lambda dialog: dialog.dismiss())
    target.click()
    assert section.get_by_label("Review notes").input_value()=="Private draft"
    button(section,"Discard edits").click()
    target.click()
    section.get_by_role("heading",name="Parked vehicle test",exact=True).wait_for()
    for width in (320,390,1024,1366):
        check.set_viewport_size(dict(width=width,height=820))
        assert check.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        if output: check.screenshot(path=str(output/f"incident-{width}.png"))
    print("Link after creation, reopened review, protected draft, search, filters and four layouts passed")
    section.get_by_text("Add or manage supporting clips",exact=True).click()
    button(section,"Select previous and next from this camera").click()
    section.get_by_text("3 of 8 clips",exact=False).wait_for()
    assert button(section,"Reject").is_disabled()
    assert section.get_by_label("Review notes").is_disabled()
    button(section,"Reset selection").click()
    assert button(section,"Reject").is_enabled()
    button(section,"Select previous and next from this camera").click()
    button(section,"Save timeline").click()
    section.get_by_text("Timeline saved · Review",exact=True).wait_for()
    read_case=lambda:ctx.request.get(base+"/"+case["id"]).json()["data"]
    saved=read_case()
    assert saved["rev"]==3 and len(saved["context"])==2
    before,after=saved["context"]
    assert before["capture"]<record["capture"]<after["capture"]
    for width in (320,390,1024,1366):
        check.set_viewport_size(dict(width=width,height=820))
        assert check.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    group=section.get_by_role("group",name="Case timeline")
    assert "Main clip" in group.get_by_role("button").nth(1).inner_text()
    assert group.get_by_role("button").evaluate_all("""buttons=>buttons.every(b=>{
        const luminance=color=>color.match(/[0-9.]+/g).slice(0,3).reduce((l,v,i)=>{
            const n=Number(v)/255
            return l+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
        },0)
        const bg=luminance(getComputedStyle(b).backgroundColor)
        const text=luminance(getComputedStyle(b.querySelector('small')).color)
        return (Math.max(bg,text)+.05)/(Math.min(bg,text)+.05)>=4.5
    })""")
    button(section,"Play in order").click()
    section.get_by_text("Timeline finished.",exact=True).wait_for()
    assert group.get_by_text("Estimated gap",exact=False).count()==2
    group.get_by_role("button").first.click()
    video=section.get_by_label("Case recording")
    video.evaluate("async v=>{if(v.readyState<1)await new Promise(done=>v.addEventListener('loadedmetadata',done,{once:true}));v.pause();v.currentTime=.4}")
    button(section,"Mark this moment").click()
    section.get_by_label("Note at 00:00.400").fill("Before the event")
    button(section,"Save notes").click()
    section.get_by_text("Review saved · Review",exact=True).wait_for()
    saved=read_case()
    assert saved["rev"]==4 and saved["moments"]==[{"ms":400,"note":"Movement near the window"},
        {"ms":400,"note":"Before the event","clip":before["id"]}]
    if output: section.screenshot(path=str(output/"timeline-case.png"))
    button(section,"Close player").click()
    check.route("**/api/v1/evidence/"+after["id"]+"/playback",
        lambda route: route.fulfill(status=404,json={"message":"Clip unavailable"}),times=1)
    downloads=[]
    check.on("download",lambda d:downloads.append(d))
    button(section,"Download case and all clips").click()
    section.get_by_text("No partial ZIP was created.",exact=False).wait_for()
    assert not downloads
    with check.expect_download() as event:
        button(section,"Download case and all clips").click()
    path=event.value.path()
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    section.get_by_text(digest,exact=True).wait_for()
    with zipfile.ZipFile(path) as archive:
        assert json.loads(archive.read("case.json"))==saved
        meta=json.loads(archive.read("manifest.json"))
        assert meta["format"]=="kinseso-case-v2" and meta["main"]==record["id"]
        assert len(meta["clips"])==3
        for ref,row in zip([before,record,after],meta["clips"]):
            assert ref["sha256"]==row["sha256"]==hashlib.sha256(archive.read(row["file"])).hexdigest()
    phrase=secrets.token_urlsafe(24)
    section.get_by_text("Create an encrypted copy",exact=True).click()
    section.get_by_label("New file passphrase").fill(phrase)
    section.get_by_label("Repeat file passphrase").fill(phrase)
    with check.expect_download() as protected:
        button(section,"Download encrypted backup").click()
    encrypted=protected.value.path()
    assert protected.value.suggested_filename=="TrustCloud-case.ktc"
    assert encrypted.read_bytes().startswith(b"KTC1")
    assert b"Parked vehicle test" not in encrypted.read_bytes()
    section.get_by_text(digest,exact=True).wait_for()
    assert section.get_by_label("New file passphrase").input_value()==""
    check.goto(url+"/recording-check",wait_until="networkidle")
    ctx.set_offline(True)
    try:
        check.get_by_label("Single or grouped recording ZIP").set_input_files(str(path))
        check.get_by_text("unlock local timeline playback",exact=False).wait_for()
        fingerprint=check.get_by_label("Saved ZIP fingerprint")
        fingerprint.fill("0"*64)
        check.get_by_text("Fingerprint mismatch.",exact=False).wait_for()
        assert not check.get_by_label("Timeline recording").count()
        fingerprint.fill(digest)
        button(check,"Play in order").click()
        check.get_by_text("Timeline finished.",exact=False).wait_for()
        assert check.get_by_text("Estimated gap",exact=False).count()==2
        check.get_by_role("button",name="Before the event").click()
        check.get_by_text("Paused at 00:00.400",exact=False).wait_for()
        assert check.get_by_label("Timeline recording").evaluate("v=>v.paused && Math.abs(v.currentTime-.4)<.01")
        check.get_by_label("Single or grouped recording ZIP").set_input_files(str(encrypted))
        check.get_by_label("File passphrase",exact=True).fill(phrase)
        button(check,"Unlock and check").click()
        check.get_by_role("heading",name="Parked vehicle test").wait_for()
        check.get_by_text(saved["notes"],exact=True).wait_for()
        check.get_by_text("Restore the original ZIP",exact=True).click()
        with check.expect_download() as restored:
            button(check,"Save unencrypted ZIP").click()
        assert restored.value.path().read_bytes()==path.read_bytes()
        button(check,"Lock case").click()
        check.get_by_label("File passphrase",exact=True).wait_for()
        assert not check.get_by_label("Timeline recording").count()
        assert saved["notes"] not in check.locator("body").inner_text()
        print("Encrypted owner case restored offline byte for byte and locked with notes hidden")
    finally:
        ctx.set_offline(False)
    print("Timeline selection, chronological playback, marked notes, missing clip, verified ZIP and offline playback passed")
    for tab in tabs:
        tab.close()
    return case["id"]
