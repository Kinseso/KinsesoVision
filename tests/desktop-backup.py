"""Local-only desktop acceptance. Use an isolated PostgreSQL cluster and synthetic video."""
import hashlib
import importlib.util
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from playwright.sync_api import sync_playwright

if os.getenv("TRUSTCLOUD_DISPOSABLE_POSTGRES") != "yes":
    raise SystemExit("A disposable loopback PostgreSQL cluster is required.")
sys.dont_write_bytecode = True
helper = Path("scripts/trustcloud-backup.py")
spec = importlib.util.spec_from_file_location("desktop", helper)
desktop = importlib.util.module_from_spec(spec)
spec.loader.exec_module(desktop)
url = "http://localhost:3456"
api = url + "/api/v1/desktop-backup"
desktop.ENDPOINT, desktop.PERIOD = api, .2
user, password = secrets.token_hex(12), secrets.token_hex(18)
owner = hashlib.sha256(user.encode()).hexdigest()
env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], VERCEL_ENV="preview",
           VERCEL_GIT_COMMIT_REF="main" if os.getenv("QA_PUBLIC_PILOT") == "yes" else "trustcloud-development",
           KINSESO_BILLING_MODE="test", NEXTAUTH_URL=url, TRUST_PREVIEW_SECRET=secrets.token_hex(36),
           DATABASE_URL="postgresql://qa@127.0.0.1:55437/qa_"+secrets.token_hex(12))

def setup(*cmd, **extra):
    subprocess.run(cmd, check=True, env={**env, **extra}, stdout=subprocess.DEVNULL)

setup("node_modules/.bin/prisma", "db", "push", "--skip-generate")
setup("node_modules/.bin/prisma", "db", "execute", "--schema", "prisma/schema.prisma", "--file", "scripts/configuration.sql")
setup("node", "-e", """
const db=new (require('@prisma/client').PrismaClient)()
const id=process.env.QA_ID
;(async()=>{
 const password=await require("bcrypt").hash(process.env.QA_PASS,12)
 for(const uid of [id,"other"+id]){
  await db.user.create({data:{id:uid,name:"Fixture",email:uid+"@example.invalid",password}})
  if(process.env.VERCEL_GIT_COMMIT_REF!=="main")await db.billingAccount.create({data:{userId:uid,plan:"professional",
    status:"active",stripeSubscriptionId:"sub_"+uid,accessUntil:new Date(Date.now()+86400000)}})
 }
})().finally(()=>db.$disconnect())
""", QA_ID=user, QA_PASS=password)

def login(ctx, uid):
    req=ctx.request
    csrf=req.get(url+"/api/auth/csrf").json()["csrfToken"]
    email=uid+"@example.invalid"
    req.post(url+"/api/auth/callback/credentials",form=dict(email=email,password=password,accessMode="member",csrfToken=csrf,json="true"))
    assert req.get(url+"/api/auth/session").json()["user"]["email"]==email

def page_for(ctx):
    page=ctx.new_page()
    page.set_default_timeout(10000)
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url+"/") else route.abort())
    assert page.goto(url+"/trust/app/evidence#import",wait_until="networkidle").ok
    page.get_by_text("Back up with the browser closed").click()
    return page

def wait_for(fn, seconds=30):
    deadline=time.monotonic()+seconds
    while not fn():
        assert time.monotonic()<deadline, "Timed out waiting for desktop"
        time.sleep(.1)

def test(browser, folder):
    ctx, other, guest = [browser.new_context() for _ in range(3)]
    login(ctx, user)
    login(other, "other"+user)
    assert guest.request.get(api).body()==helper.read_bytes()
    def control(client, action="status", origin=url):
        return client.request.post(api+"?action="+action,headers={"Origin":origin},data=dict(owner=owner,consent=True))
    assert control(guest).status==401
    assert control(other).status==403
    assert control(ctx,"issue","https://elsewhere.invalid").status==403
    assert control(ctx).json()=={"state":"off"}
    page=page_for(ctx)
    make=page.get_by_role("button",name="Create pairing code")
    assert make.is_disabled()
    for width in (320,390,1366):
        page.set_viewport_size(dict(width=width,height=920))
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if os.getenv("BACKUP_TEST_OUTPUT"):
            page.locator("details").filter(has=make).last.screenshot(path=os.path.join(os.environ["BACKUP_TEST_OUTPUT"],"setup-%s.png"%width))
    page.get_by_role("checkbox",name="I have permission to upload existing").check()
    make.click()
    code=page.get_by_label("Desktop pairing code").input_value()
    assert code and "code" not in control(ctx).json()
    page.close()
    assert not ctx.pages and not other.pages and not guest.pages
    print("PASS consent, download, origin, session, mobile widths and owner isolation", flush=True)
    avi=folder/"example.avi"
    setup("ffmpeg","-v","error","-f","lavfi","-i","testsrc2=size=800x450:rate=24","-vcodec","mjpeg","-q:v","4","-t","7","-threads","1",str(avi))
    video=avi.read_bytes()
    assert 4_000_000<len(video)<8_000_000
    (folder/"skip.avi").symlink_to(avi)
    (folder/"ignore.ts").write_text("example source code"*100)
    with (folder/"large.avi").open("wb") as f:
        f.truncate(16_000_001)
    original=desktop.request
    keys,parts,events,problems,starts=[],[],[],[],[]
    def request(key,action,data=None,**params):
        if action=="bytes":
            parts.append(params["part"])
            if parts==[0,1]:
                raise desktop.Retry()
        if action=="init":
            starts.append(data["ext"])
        result=original(key,action,data,**params)
        if action=="connect":
            keys.append(result["key"])
        return result
    desktop.request=request
    stop=threading.Event()
    def work():
        try:
            desktop.watch(folder,True,code,stop,events.append)
        except Exception as ex:
            problems.append(type(ex).__name__)
    worker=threading.Thread(target=work,daemon=True)
    worker.start()
    def wait_for_result(count):
        wait_for(lambda: problems or any("Watching" in message and str(count)+" verified" in message for message in events))
        assert not problems, problems
    def denied(key,action):
        try:
            original(key,action)
        except desktop.Stop:
            return
        raise AssertionError("Unexpected desktop permission")
    try:
        wait_for_result(1)
        assert parts==[0,1,1] and starts==["avi","avi"], (parts, starts)
        denied(code,"connect")
        details=control(ctx).json()
        assert details["state"]=="connected" and details["lastVerified"] and "key" not in details
        assert guest.request.get(url+"/api/v1/evidence",headers={"Authorization":"Bearer "+keys[0]}).status==401
        (folder/"left").mkdir()
        (folder/"left"/"example.avi").write_bytes(video)
        webm=Path("tests/test.webm").read_bytes()
        (folder/"left"/"example.webm").write_bytes(webm)
        wait_for_result(3)
        assert parts==[0,1,1,0]
        assert not ctx.pages and any("1 over 16 MB" in message and "1 unsupported" in message for message in events)
        assert avi.read_bytes()==video and (folder/"left"/"example.webm").read_bytes()==webm
        def records(client):
            return client.request.get(url+"/api/v1/evidence").json()["data"]
        rows=records(ctx)
        assert len(rows)==2 and records(other)==[]
        clip=next(row for row in rows if row["ext"]=="avi")
        assert clip["sha256"]==hashlib.sha256(video).hexdigest() and clip["source"]=="Watched folder"
        assert other.request.get(url+"/api/v1/evidence/"+clip["id"]).status==404
        print("PASS browser closed, multipart resume, new nested file, duplicate, invalid and oversized files",flush=True)
        page=page_for(ctx)
        page.get_by_text("Computer paired").wait_for()
        with page.expect_download() as download:
            page.locator("#clip-"+clip["id"]).get_by_role("button",name="Download original").click()
        assert download.value.path().read_bytes()==video
        page.get_by_role("button",name="Disconnect computer").click()
        page.get_by_role("button",name="Create pairing code").wait_for()
        denied(keys[0],"check")
        assert control(ctx).json()=={"state":"off"}
        print("PASS byte-identical original, owner disconnect and rejected credential reuse")
    finally:
        stop.set()
        worker.join(10)
        assert not worker.is_alive()

server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3456"],env=env,stdout=subprocess.DEVNULL)
try:
    for _ in range(60):
        if server.poll() is not None:
            raise RuntimeError("Local test server unavailable")
        try:
            with urllib.request.urlopen(api,timeout=2) as response:
                assert response.read()==helper.read_bytes()
                break
        except OSError:
            time.sleep(.2)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--disable-background-networking"])
        test(browser,Path(tmp))
        browser.close()
finally:
    server.terminate()
    server.wait(15)
