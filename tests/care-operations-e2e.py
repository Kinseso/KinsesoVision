"""Reconstructed dual-setting acceptance against synthetic real NextAuth + disposable local PG only."""
import os,secrets,shutil,subprocess,time,socket,sys,base64,hmac,hashlib,json,struct
from pathlib import Path
if len(sys.argv)!=1 or os.getenv("TRUSTCLOUD_DISPOSABLE_POSTGRES")!="yes":
    raise SystemExit("Explicit disposable loopback PostgreSQL cluster required; no live mode")
if not Path(".next/BUILD_ID").is_file():raise SystemExit("Build exact candidate first")
for tool in ("createdb","dropdb","psql"):
    if not shutil.which(tool):raise SystemExit("Missing disposable PostgreSQL client: "+tool)
executable=os.getenv("CHROMIUM_EXECUTABLE")
if executable and subprocess.run([executable,"--version"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:
    raise SystemExit("Local Chromium unavailable")
with socket.socket() as probe:probe.bind(("127.0.0.1",3503))
from playwright.sync_api import sync_playwright,expect
origin="http://localhost:3503"; endpoint=origin+"/api/v1/care-operations"
db_name="care_qa_"+secrets.token_hex(12)
secret,pw,fixture=secrets.token_hex(36),secrets.token_hex(18),secrets.token_hex(10)
roles=("Staff","Admin","Chief")
keys={name:base64.b32encode(secrets.token_bytes(20)).decode() for name in roles}
refs={name:hmac.new(secret.encode(),("support:user:"+name+fixture).encode(),hashlib.sha256).hexdigest()[:32] for name in roles}
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,NEXTAUTH_SECRET=secret,
         VERCEL_ENV="development",DATABASE_URL="postgresql://qa@127.0.0.1:55437/"+db_name,
         QA_ID=fixture,QA_PASSWORD=pw,
         SUPPORT_STAFF_IDS=",".join(refs.values()),SUPPORT_TOTP_KEYS=json.dumps({refs[n]:keys[n] for n in roles}),
         KINSESO_ADMIN_REFS=",".join(refs[n] for n in ("Admin","Chief")),KINSESO_CHIEF_REF=refs["Chief"])
pg=["--host=127.0.0.1","--port=55437","--username=qa","--no-password"]
subprocess.run(["createdb",*pg,db_name],env=env,check=True)
server=None
try:
    def prisma(*args):subprocess.run(["node_modules/.bin/prisma","db",*args],env=env,check=True)
    prisma("push","--skip-generate")
    for migration in ("configuration","creative-storage","studio","care"):
        prisma("execute","--schema","prisma/schema.prisma","--file","scripts/"+migration+".sql")
    seed="""const db=new (require('@prisma/client').PrismaClient)()
;(async()=>{const password=await require('bcrypt').hash(process.env.QA_PASSWORD,12);
for(const prefix of ['Care320','Care390','Care1366','Other','Staff','Admin','Chief']){
 const id=prefix+process.env.QA_ID;
 await db.user.create({data:{id,email:id.toLowerCase()+'@example.invalid',name:prefix,password}})
}})().finally(()=>db.$disconnect())"""
    subprocess.run(["node","-e",seed],env=env,check=True)
    del env["QA_ID"],env["QA_PASSWORD"]
    server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3503"],env=env,
                            stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    time.sleep(3)
    with sync_playwright() as driver:
        browser=driver.chromium.launch(**({"executable_path":executable} if executable else {}))
        owners={}
        def otp(name):
            mac=hmac.new(base64.b32decode(keys[name]),struct.pack(">Q",int(time.time()//30)),hashlib.sha1).digest()
            pos=mac[-1]&15
            return str((int.from_bytes(mac[pos:pos+4],"big")&0x7fffffff)%1000000).zfill(6)
        def context(width,name=None,mode="member"):
            ctx=browser.new_context(viewport={"width":width,"height":844},service_workers="block",accept_downloads=True)
            ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith((origin+"/","blob:","data:")) else r.abort())
            if name:
                member=name+fixture;email=member.lower()+"@example.invalid"
                csrf=ctx.request.get(origin+"/api/auth/csrf").json()["csrfToken"]
                form=dict(email=email,password=pw,accessMode=mode,csrfToken=csrf,json="true")
                if mode!="member":form.update(otp=otp(name),staffLogin="yes")
                ctx.request.post(origin+"/api/auth/callback/credentials",form=form)
                user=ctx.request.get(origin+"/api/auth/session").json().get("user",{})
                assert user.get("id")==member
                assert bool(user.get("staffVerified"))==(mode!="member")
                assert bool(user.get("adminVerified"))==(mode=="admin")
                assert bool(user.get("chiefVerified"))==(name=="Chief")
                owners[ctx]=member
            return ctx
        def proof(ctx,provided=None):
            return {"x-kv-care-session":provided if provided is not None else owners.get(ctx,""),"origin":origin}
        def get(ctx,mode,provided=None):
            return ctx.request.get(endpoint+"?mode="+mode,headers=proof(ctx,provided))
        guest=context(320)
        assert get(guest,"residential").status==401
        page=guest.new_page();assert page.goto(origin+"/health/care-operations").ok
        page.get_by_text("Sign in to practise privately").wait_for()
        guest.close()
        for name,role in [("Staff","staff"),("Admin","admin"),("Chief","admin")]:
            privileged=context(390,name,role)
            for care_mode in ("residential","home-visit"):
                assert get(privileged,care_mode).status==403
                assert privileged.request.put(endpoint+"?mode="+care_mode,headers=proof(privileged),data={"accepted":True,"shift":"day","checks":["ready"]*6,"baseRev":None}).status==403
                assert privileged.request.delete(endpoint+"?mode="+care_mode+"&revision=1",headers=proof(privileged)).status==403
            p=privileged.new_page();assert p.goto(origin+"/health/care-operations").ok
            p.get_by_text("Switch to your personal Member profile to practise.",exact=False).wait_for()
            assert not p.get_by_role("region",name="Personal fictional shift rehearsal").count()
            privileged.close()
        other=context(390,"Other")
        modes=[
          ("residential",["residential-day","residential-evening","residential-night"],
           [[1,3],[0,4],[2,5]],"kinseso-fictional-residential-handover.txt"),
          ("home-visit",["home-day","home-evening","home-night"],
           [[1,5],[3,4],[2,3,5]],"kinseso-fictional-home-visit-handover.txt")]
        for width in (320,390,1366):
            owner=context(width,"Care"+str(width)); page=owner.new_page(); page.set_default_timeout(20000)
            assert page.goto(origin+"/health/care-operations").ok
            page.on("dialog",lambda dialog:dialog.accept())
            setting=page.get_by_label("Fictional care setting")
            for mode,cases,followups,filename in modes:
                if mode=="home-visit":setting.select_option(mode)
                panel=page.get_by_role("region",name="Personal fictional shift rehearsal")
                panel.get_by_role("checkbox").check()
                assert get(owner,mode).json()["data"] is None
                for case,follow in zip(cases,followups):
                    panel.get_by_label("Guided practice case").select_option(case)
                    statuses=panel.locator('select[aria-label$=" status"]')
                    assert statuses.count()==6
                    expect(panel.get_by_role("button",name="Compare fictional choices")).to_be_disabled()
                    for i in range(6):statuses.nth(i).select_option("follow-up" if i in follow else "ready")
                    panel.get_by_role("button",name="Compare fictional choices").click()
                    panel.get_by_text("6 of 6 choices match",exact=False).wait_for()
                panel.get_by_text("3 of 3 reviewed",exact=False).wait_for()
                assert get(owner,mode).json()["data"] is None # comparison creates no record.
                with page.expect_download() as downloaded:
                    panel.get_by_role("button",name="Download fictional practice summary").click()
                assert downloaded.value.suggested_filename==filename
                raw=downloaded.value.path().read_text()
                assert raw.count("FICTIONAL TRAINING ONLY")==2 and "No real people" in raw
                panel.get_by_role("button",name="Save fictional rehearsal").click()
                panel.get_by_text("Fictional rehearsal saved in your personal account.",exact=True).wait_for()
                data=get(owner,mode).json()["data"];assert len(data["checks"])==6
                assert get(other,mode).json()["data"] is None
                assert get(other,mode,owners[owner]).status==409
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert get(owner,"residential").json()["data"] and get(owner,"home-visit").json()["data"]
            panel.get_by_role("button",name="Clear saved rehearsal").click()
            panel.get_by_text("Saved rehearsal cleared.",exact=False).wait_for()
            assert get(owner,"home-visit").json()["data"] is None
            assert get(owner,"residential").json()["data"] is not None
            page.reload();expect(setting).to_have_value("residential")
            panel.get_by_role("button",name="Clear saved rehearsal").click()
            panel.get_by_text("Saved rehearsal cleared.",exact=False).wait_for()
            assert get(owner,"residential").json()["data"] is None
            owner.close()
            print(width,"real synthetic PG/auth dual setting comparison/export/save/clear and isolation passed",flush=True)
        print("Actual synthetic staff/admin/chief sessions denied both settings and all mutations",flush=True)
        other.close();browser.close()
finally:
    if server:
        server.terminate()
        try:server.wait(timeout=12)
        except subprocess.TimeoutExpired:server.kill();server.wait()
    subprocess.run(["dropdb",*pg,"--if-exists",db_name],env=env,check=True)
