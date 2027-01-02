"""Staff-ledger flow with isolated synthetic accounts and disposable loopback PG only."""
import os,secrets,shutil,subprocess,time,socket,sys,base64,hmac,hashlib,json,struct
from pathlib import Path
from playwright.sync_api import sync_playwright
if len(sys.argv)!=1 or os.getenv("TRUSTCLOUD_DISPOSABLE_POSTGRES")!="yes":
    raise SystemExit("Explicit disposable loopback PostgreSQL cluster required")
if not Path(".next/BUILD_ID").is_file():
    raise SystemExit("Build exact local candidate first")
for tool in ("createdb","dropdb","psql"):
    if not shutil.which(tool):raise SystemExit("Missing disposable PostgreSQL client: "+tool)
executable=os.getenv("CHROMIUM_EXECUTABLE")
if executable and subprocess.run([executable,"--version"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:
    raise SystemExit("Local Chromium executable unavailable")
with socket.socket() as probe:probe.bind(("127.0.0.1",3501))
origin="http://localhost:3501"
db_name="staff_qa_"+secrets.token_hex(12)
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
    def prisma(*args):
        subprocess.run(["node_modules/.bin/prisma","db",*args],env=env,check=True)
    prisma("push","--skip-generate")
    for migration in ["configuration","creative-storage","studio","care","staff-shifts","staff-shifts"]:
        prisma("execute","--schema","prisma/schema.prisma","--file","scripts/"+migration+".sql")
    seed="""const db=new (require('@prisma/client').PrismaClient)()
    ;(async()=>{const password=await require('bcrypt').hash(process.env.QA_PASSWORD,12)
    for(const name of ['Worker320','Worker390','Worker1366','Other','Staff','Admin','Chief']){
     const id=name+process.env.QA_ID
     await db.user.create({data:{id,email:id.toLowerCase()+'@example.invalid',name,password}})
    }})().finally(()=>db.$disconnect())"""
    subprocess.run(["node","-e",seed],env=env,check=True)
    del env["QA_PASSWORD"],env["QA_ID"]
    server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3501"],env=env,
                            stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    time.sleep(3)
    with sync_playwright() as pw_driver:
        browser=pw_driver.chromium.launch(**({"executable_path":executable} if executable else {}))
        identities={}
        def otp(name):
            mac=hmac.new(base64.b32decode(keys[name]),struct.pack(">Q",int(time.time()//30)),hashlib.sha1).digest()
            pos=mac[-1]&15
            return str((int.from_bytes(mac[pos:pos+4],"big")&0x7fffffff)%1000000).zfill(6)
        def ctx(width,name=None,mode="member"):
            c=browser.new_context(viewport={"width":width,"height":844},service_workers="block")
            c.route("**/*",lambda route:route.continue_() if route.request.url.startswith((origin+"/","blob:","data:")) else route.abort())
            if name:
                email=(name+fixture).lower()+"@example.invalid"
                csrf=c.request.get(origin+"/api/auth/csrf").json()["csrfToken"]
                form=dict(email=email,password=pw,accessMode=mode,csrfToken=csrf,json="true")
                if mode!="member":form.update(otp=otp(name),staffLogin="yes")
                c.request.post(origin+"/api/auth/callback/credentials",form=form)
                user=c.request.get(origin+"/api/auth/session").json().get("user",{})
                assert user.get("email")==email
                assert user.get("id")==name+fixture
                assert bool(user.get("staffVerified"))==(mode!="member")
                assert bool(user.get("adminVerified"))==(mode=="admin")
                assert bool(user.get("chiefVerified"))==(name=="Chief")
                identities[c]=user["id"]
            return c
        endpoint=origin+"/api/v1/staff-shifts"
        query="?from=2027-01-04&to=2027-01-05"
        def proof(c,confirmed=None):return {"x-kv-shift-session":confirmed if confirmed is not None else identities.get(c,"")}
        def read(c,format="",confirmed=None):return c.request.get(endpoint+query+format,headers=proof(c,confirmed))
        def write(c,body,confirmed=None):return c.request.post(endpoint,headers={"origin":origin,**proof(c,confirmed)},data=body)
        guest=ctx(320)
        assert read(guest).status==401
        g=guest.new_page()
        g.goto(origin+"/health/staff-shifts")
        g.get_by_text("Sign in to keep your own rota and worked-time records.",exact=True).wait_for()
        guest.close()
        for name,mode in [("Staff","staff"),("Admin","admin"),("Chief","admin")]:
            pctx=ctx(390,name,mode)
            assert read(pctx).status==403 and read(pctx,"&format=csv").status==403
            for action in ("create","edit","delete"):assert write(pctx,{"action":action}).status==403
            p=pctx.new_page(); assert p.goto(origin+"/health/staff-shifts").ok
            p.get_by_text("Switch to your personal member session to use this private ledger.",exact=True).wait_for()
            assert not p.get_by_role("region",name="My private rota and worked hours").count()
            pctx.close()
        print("Actual synthetic staff/admin/chief sessions denied own staff ledger read/export and all mutations",flush=True)
        other=ctx(390,"Other")
        for width in (320,390,1366):
            owner=ctx(width,"Worker"+str(width))
            page=owner.new_page()
            page.set_default_timeout(20000)
            assert page.goto(origin+"/health/staff-shifts").ok
            ledger=page.get_by_role("region",name="My private rota and worked hours")
            ledger.get_by_label("IANA time zone").fill("Europe/London")
            ledger.get_by_label("From date",exact=True).fill("2027-01-04")
            ledger.get_by_label("To date (inclusive)",exact=True).fill("2027-01-05")
            ledger.get_by_role("button",name="Review period").click()
            ledger.get_by_text("Showing 2027-01-04 to 2027-01-05.",exact=False).wait_for()
            ledger.get_by_label("Scheduled start local date and time").fill("2027-01-04T20:00")
            ledger.get_by_label("Scheduled end local date and time").fill("2027-01-05T08:00")
            ledger.get_by_label("Scheduled unpaid break minutes").fill("60")
            ledger.get_by_label("Scheduled paid break minutes").fill("30")
            ledger.get_by_label("Actual start local date and time").fill("2027-01-04T20:00")
            ledger.get_by_label("Actual end local date and time").fill("2027-01-05T09:00")
            ledger.get_by_label("Actual unpaid break minutes").fill("60")
            ledger.get_by_label("Actual paid break minutes").fill("30")
            ledger.get_by_label("Approved minutes",exact=False).fill("660")
            with page.expect_response(lambda r:r.url==endpoint and r.request.method=="POST") as receipt:
                ledger.get_by_role("button",name="Save shift",exact=True).click()
            assert receipt.value.ok,receipt.value.status
            ledger.get_by_text("Shift · 2027-01-04 · revision 1",exact=True).wait_for()
            data=read(owner).json()
            assert data["totals"]["actual"]==720 and data["totals"]["scheduled"]==660
            assert data["totals"]["approvalDifference"]==60
            row=data["entries"][0]
            assert write(owner,dict(action="create",id=row["id"],data=row["data"])).ok
            import uuid
            assert write(owner,dict(action="create",id=str(uuid.uuid4()),data=row["data"])).status==409
            assert write(owner,dict(action="edit",id=row["id"],revision=2,data=row["data"])).status==409
            assert owner.request.post(endpoint,headers={"origin":"https://unrelated.invalid",**proof(owner)},data=dict(action="delete",id=row["id"],revision=1)).status==403
            assert read(other).json()["entries"]==[]
            assert read(other,confirmed=identities[owner]).status==409
            assert write(other,dict(action="create",id=row["id"],data=row["data"]),identities[owner]).status==409
            assert write(other,dict(action="delete",id=row["id"],revision=1)).status==404
            assert write(other,dict(action="edit",id=row["id"],revision=1,data=row["data"])).status==404
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            ledger.get_by_role("button",name="Amend shift").click()
            ledger.get_by_label("Approved minutes",exact=False).fill("600")
            with page.expect_response(lambda r:r.url==endpoint and r.request.method=="POST") as receipt:
                ledger.get_by_role("button",name="Save amendment").click()
            assert receipt.value.ok
            ledger.get_by_text("Shift · 2027-01-04 · revision 2",exact=True).wait_for()
            assert read(owner).json()["entries"][0]["history"][0]["data"]["approved"]==660
            with page.expect_download() as file:
                ledger.get_by_role("button",name="Download my records and revisions (CSV)").click()
            own_csv=file.value.path().read_bytes().decode("utf-8")
            assert own_csv==read(owner,"&format=csv").text()
            assert row["id"] in own_csv and "Earlier revision" in own_csv
            assert row["id"] not in read(other,"&format=csv").text()
            page.reload()
            ledger.get_by_label("From date",exact=True).fill("2027-01-04")
            ledger.get_by_label("To date (inclusive)",exact=True).fill("2027-01-05")
            ledger.get_by_role("button",name="Review period").click()
            ledger.get_by_text("Shift · 2027-01-04 · revision 2",exact=True).wait_for()
            page.once("dialog",lambda dialog:dialog.accept())
            with page.expect_response(lambda r:r.url==endpoint and r.request.method=="POST") as receipt:
                ledger.get_by_role("button",name="Delete shift").click()
            assert receipt.value.ok
            ledger.get_by_text("No shifts in this period.",exact=True).wait_for()
            assert read(owner).json()["entries"]==[]
            owner.close()
            print(width,"staff ledger actual login/PG, time totals, revision history, reload, CSV, isolation and erasure passed",flush=True)
        import uuid
        # Explicit synthetic soft-close, then simulate separate full account erasure.
        other_id=identities[other]
        example_id=str(uuid.uuid4())
        assert write(other,dict(action="create",id=example_id,data=row["data"])).ok
        assert len(read(other).json()["entries"])==1
        close=other.request.post(origin+"/api/v1/account-close",headers={"origin":origin},data={
            "email":other_id.lower()+"@example.invalid","password":pw,"confirm":"DELETE"})
        assert close.ok,(close.status,close.text())
        assert read(other).status==401
        # Database-only, hard deletion intentionally confined to the fixture account.
        # Foreign-key ON DELETE CASCADE must remove the saved shift and its revisions.
        erase_env={**env,"QA_ERASE_ID":other_id}
        erase="""const db=new (require('@prisma/client').PrismaClient)();
;(async()=>{const owner=process.env.QA_ERASE_ID;
const before=await db.$queryRaw`SELECT count(*)::int AS n FROM "StaffShifts" WHERE owner=${owner}`;
if(before[0].n!==1)throw Error("Soft closure must leave ledger for pending erasure review");
await db.user.delete({where:{id:owner}});
const after=await db.$queryRaw`SELECT count(*)::int AS n FROM "StaffShifts" WHERE owner=${owner}`;
if(after[0].n!==0)throw Error("Full account erasure did not cascade")})().finally(()=>db.$disconnect())"""
        subprocess.run(["node","-e",erase],env=erase_env,check=True)
        print("Synthetic account closure denies access; full hard account erasure cascades ledger row",flush=True)
        other.close()
        browser.close()
finally:
    if server is not None:
        server.terminate()
        try:server.wait(timeout=12)
        except subprocess.TimeoutExpired:server.kill();server.wait()
    subprocess.run(["dropdb",*pg,"--if-exists",db_name],env=env,check=True)
