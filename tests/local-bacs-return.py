"""Isolated checkout return with real Kinseso sign-in, a mocked GoCardless page and no external traffic."""
import base64, hashlib, hmac, json, os, secrets, struct, subprocess, tempfile, time
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

if os.getenv("TRUSTCLOUD_DISPOSABLE_POSTGRES") != "yes":
    raise SystemExit("Disposable local database required")
origin = "http://localhost:3456"
uid, password, signing, otp_key = secrets.token_hex(12), secrets.token_hex(18), secrets.token_hex(36), secrets.token_bytes(20)
ref = hmac.digest(signing.encode(), ("support:user:"+uid).encode(), "sha256").hex()[:32]
env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], VERCEL_ENV="preview",
           VERCEL_GIT_COMMIT_REF="trustcloud-development", KINSESO_BILLING_MODE="test",
           DATABASE_URL="postgresql://qa@127.0.0.1:55437/qa_"+secrets.token_hex(12),
           VERCEL_URL="fixture.vercel.app", NEXTAUTH_URL=origin, TRUST_PREVIEW_SECRET=signing,
           KINSESO_ADMIN_REFS=ref, SUPPORT_STAFF_IDS=ref, KINSESO_CHIEF_REF=ref,
           SUPPORT_TOTP_KEYS=json.dumps({ref:base64.b32encode(otp_key).decode()}),
           GOCARDLESS_SANDBOX_TOKEN="sandbox_fixture_only")

def setup(*cmd, **extra):
    subprocess.run(cmd, check=True, env={**env, **extra}, stdout=subprocess.DEVNULL)

setup("node_modules/.bin/prisma","db","push","--skip-generate")
setup("node_modules/.bin/prisma","db","execute","--schema","prisma/schema.prisma","--file","scripts/configuration.sql")
setup("node","-e", """
const db=new (require('@prisma/client').PrismaClient)()
const id=process.env.QA_ID
;(async()=>{
 const password=await require("bcrypt").hash(process.env.QA_PASS,12)
 for(const userId of [id,"paid"+id])await db.user.create({data:{id:userId,name:"Fixture",email:userId+"@example.invalid",password}})
 await db.billingAccount.create({data:{userId:"paid"+id,plan:"professional",status:"active",stripeSubscriptionId:"sub_"+id,accessUntil:new Date(Date.now()+86400000)}})
})().finally(()=>db.$disconnect())
""", QA_ID=uid, QA_PASS=password)

setup("node","tests/local-bacs-ledger.cjs")

member_test=os.getenv("QA_MEMBER_CHECKOUT")=="yes"
if member_test:
    setup("node","-e","""
const db=new (require('@prisma/client').PrismaClient)()
const id="customer"+process.env.QA_ID
;(async()=>{
 const password=await require("bcrypt").hash(process.env.QA_PASS,12)
 const ref=require("node:crypto").createHash("sha256").update("member-bacs:"+id).digest("hex").slice(0,32)
 await db.user.create({data:{id,name:"Tester",email:"qa-directdebit-"+process.env.QA_ID+"@example.invalid",password}})
 await db.$executeRaw`INSERT INTO kinseso_bacs_qa.runs(ref,state) VALUES (${ref},'{"test":"member-approval"}'::jsonb)`
})().finally(()=>db.$disconnect())
""", QA_ID=uid, QA_PASS=password)

def login(ctx, admin):
    req=ctx.request
    csrf=req.get(origin+"/api/auth/csrf").json()["csrfToken"]
    mac=hmac.digest(otp_key, struct.pack(">Q",int(time.time()/30)), "sha1")
    pos=mac[-1]&15
    otp=str((int.from_bytes(mac[pos:pos+4],"big") & 0x7fffffff)%1000000).zfill(6)
    email=("" if admin else "paid")+uid+"@example.invalid"
    req.post(origin+"/api/auth/callback/credentials",form=dict(email=email,password=password,
        accessMode="admin" if admin else "member",otp=otp if admin else "",csrfToken=csrf,json="true"))
    assert req.get(origin+"/api/auth/session").json()["user"]["email"]==email

def check(browser, directory):
    def save(name,value):
        (directory/name).write_text(value)

    def writes():
        return (directory/"writes").read_text().splitlines()

    admin=browser.new_context(viewport={"width":390,"height":844})
    member=browser.new_context()
    login(admin,True)
    login(member,False)
    def access(ctx):
        return ctx.request.get(origin+"/api/billing/status").json()
    initial=[access(ctx) for ctx in (admin,member)]
    assert [v["plan"] for v in initial]==["free","professional"]
    save("approval","pending")
    save("outcome","paid")
    endpoint="https://pay-sandbox.gocardless.com/local-test"

    def route(r):
        target=r.request.url
        if target.startswith(origin+"/"):
            return r.continue_()
        if target!=endpoint:
            return r.abort()
        # Only translate the isolated preview origin. Exercise the actual
        # provider return path, query string and fragment in a new tab.
        links=[]
        for key,step in (("exit_uri","exit"),("redirect_uri","return")):
            callback=json.loads((directory/"urls").read_text())[key]
            u=urlsplit(callback)
            assert (u.scheme,u.netloc,u.path,u.fragment)==("https","fixture.vercel.app","/payments","sandbox")
            assert parse_qs(u.query)==dict(sandboxProvider=["gocardless"],sandboxPlan=["professional"],sandboxStep=[step])
            links.append(f'<a href="{origin}{u.path}?{u.query}&paid=true#{u.fragment}">{step}</a>')
        r.fulfill(status=200,content_type="text/html",body=" ".join(links))

    admin.route("**/*",route)
    for ctx in (member,browser.new_context()):
        ctx.route("**/*",route)
        p=ctx.new_page()
        p.goto(origin+"/payments?sandboxProvider=gocardless&sandboxStep=return&sandboxPlan=professional&paid=true")
        assert p.locator("#sandbox").count()==0
        assert ctx.request.post(origin+"/api/v1/gateway-sandbox/review",headers={"origin":origin},data={}).status==403
        p.close()

    main=admin.new_page()
    main.set_default_timeout(12000)
    main.goto(origin+"/payments",wait_until="networkidle")
    panel=main.locator("#sandbox")
    hosted=panel.get_by_role("region",name="Hosted Direct Debit test")
    hosted.get_by_text("Payment ID only",exact=True).wait_for()
    hosted.get_by_text("No debit issued yet",exact=True).wait_for()
    hosted.get_by_text("Both events verified",exact=True).wait_for()
    assert main.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if os.getenv("QA_BACS_SCREENSHOTS"):
        for width in (390,1280):
            main.set_viewport_size({"width":width,"height":920})
            hosted.screenshot(path=os.path.join(os.environ["QA_BACS_SCREENSHOTS"],f"report-{width}.png"))
        main.set_viewport_size({"width":390,"height":844})
    panel.get_by_label("Monthly test price").select_option("professional")
    button="Start or check GoCardless test"
    panel.get_by_role("button",name=button).click()
    link=panel.get_by_role("link",name="Open GoCardless sandbox")
    link.wait_for()
    assert writes()==["/billing_requests","/billing_request_flows"]
    for step,heading in (("exit","Checkout closed"),("return","Back from checkout")):
        with admin.expect_page() as opened:
            link.click()
        tab=opened.value
        tab.set_default_timeout(12000)
        tab.wait_for_url(endpoint)
        assert tab.url==endpoint
        if step=="return":
            save("approval","approved")
        tab.get_by_role("link",name=step).click()
        tab.wait_for_url("**/payments?**#sandbox",wait_until="networkidle")
        dest=tab.locator("#sandbox")
        dest.get_by_text("GoCardless · Professional · "+heading,exact=True).wait_for()
        assert dest.get_by_label("Monthly test price").input_value()=="professional"
        assert dest.get_by_role("button",name="GoCardless",exact=True).get_attribute("aria-pressed")=="true"
        assert tab.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert len(writes())==2
        assert access(admin)==initial[0]
        if step=="exit":
            tab.close()
    print("Verified sign-in, cross-site exit and return, phone width, plan selection, forged paid flag and member isolation")
    dest.get_by_role("button",name=button).click()
    dest.get_by_text("The test subscription is active.",exact=False).wait_for()
    assert writes()==["/billing_requests","/billing_request_flows","/subscriptions"]
    dest.get_by_role("button",name="Check test payments").click()
    dest.get_by_text("Collected",exact=True).wait_for()
    assert dest.locator("div[role=status] dd").all_text_contents()==["1","0","0","0"]
    save("outcome",os.environ.get("QA_BACS_OUTCOME","chargeback"))
    with tab.expect_response("**/gateway-sandbox/review") as check_response:
        dest.get_by_role("button",name="Refresh checks").click()
    assert check_response.value.ok, check_response.value.status
    dest.get_by_text("Your six sandbox plans").click()
    dest.get_by_text("Review failed or reversed payments",exact=True).wait_for()
    with tab.expect_download() as event:
        dest.get_by_role("button",name="Save test report").click()
    report=json.loads(event.value.path().read_text())
    evidence=report["hosted"]["delivery"]
    assert evidence==dict(direct=1,replay=1,receiverSeen=True,first="payment_only",renewal="not_issued",
                          chargeback=dict(closed=True,reversed=1,collected=0,payout=True,reversal=True))
    assert not any(token in str(report) for token in ["PM111","PM333","EV103","EVmanual","EV333","EV334",hashlib.sha256(b"PM333").hexdigest()])
    print("Signed events reconciled by debit, duplicate ignored, replay excluded and report redacted")
    row=next(v for v in report["checks"] if v["method"]=="gocardless" and v["tier"]=="professional")
    assert row["counts"]==dict(collected=0,pending=0,reversed=1,failed=0,partial=False)
    assert not any(token in str(report) for token in ["BRQ001","SB001","PM001","MD001",uid,"sandbox_fixture_only"])
    assert [access(ctx) for ctx in (admin,member)]==initial
    assert dest.locator("div[role=status] dd").count()==0
    # Four automatic or explicit report reads so far. The read-only quota
    # must still reject a seventh check within the same fifteen minutes.
    for status in (200,200,429):
        result=admin.request.post(origin+"/api/v1/gateway-sandbox/review",headers={"origin":origin},data={})
        assert result.status==status, result.status
    assert len(writes())==3
    print("Single plan, paid to reversed, clean report, unchanged free and separate paid account access passed")

def customer_check(browser,directory):
    customer=browser.new_context(viewport={"width":390,"height":844})
    other=browser.new_context()
    login(other,False)
    endpoint=origin+"/api/v1/gateway-sandbox/customer"
    (directory/"approval").write_text("pending")
    def route(r):
        if r.request.url.startswith(origin+"/"):
            return r.continue_()
        if r.request.url!="https://pay-sandbox.gocardless.com/local-test":
            return r.abort()
        links=[]
        for key,step in (("exit_uri","exit"),("redirect_uri","return")):
            url=json.loads((directory/"urls").read_text())[key]
            assert url=="https://fixture.vercel.app/payments?directDebit="+step+"#direct-debit"
            links.append(f'<a href="{origin}/payments?directDebit={step}&paid=true#direct-debit">{step}</a>')
        r.fulfill(status=200,content_type="text/html",body=" ".join(links))
    def post(ctx,action,site=origin,**extra):
        return ctx.request.post(endpoint,headers={"origin":site},data={"action":action,**extra})
    customer.route("**/*",route)
    other.route("**/*",route)
    tab=customer.new_page()
    tab.set_default_timeout(12000)
    tab.goto(origin+"/payments?directDebit=return&paid=true",wait_until="networkidle")
    assert post(customer,"start").status==403
    assert post(other,"start").status==403
    tab.get_by_text("Sign in to check your test status",exact=True).click()
    tab.wait_for_url("**/login",wait_until="networkidle")
    tab.locator('input[name=email]').fill("qa-directdebit-"+uid+"@example.invalid")
    tab.locator('input[name=password]').fill(password)
    tab.locator('button[type=submit]').click()
    tab.wait_for_url(origin+"/payments",wait_until="networkidle")
    tab.get_by_text("Try Direct Debit",exact=True).wait_for()
    assert not (directory/"writes").exists()
    assert post(customer,"start","https://unrelated.example").status==403
    assert post(customer,"start",ref="x").status==400
    assert customer.request.post(origin+"/api/v1/gateway-sandbox/review",headers={"origin":origin},data={}).status==403
    initial=customer.request.get(origin+"/api/billing/status").json()
    assert initial["plan"]=="free"
    tab.get_by_role("button",name="Open test form").click()
    tab.get_by_text("exit",exact=True).click()
    tab.get_by_text("Approval pending",exact=True).wait_for()
    assert post(other,"close").status==403
    tab.get_by_role("button",name="Resume test form").click()
    tab.get_by_text("return",exact=True).wait_for()
    (directory/"approval").write_text("approved")
    tab.get_by_text("return",exact=True).click()
    tab.get_by_text("Test mandate created",exact=True).wait_for()
    assert tab.locator("#sandbox").count()==0
    assert tab.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert customer.request.get(origin+"/api/auth/session").json()["user"]["id"]=="customer"+uid
    tab.reload(wait_until="networkidle")
    tab.get_by_text("Test mandate created",exact=True).wait_for()
    tab.get_by_role("button",name="Close test").click()
    tab.get_by_text("Test closed",exact=True).wait_for()
    assert post(customer,"start").json()=={"stage":"closed"}
    assert (directory/"writes").read_text().splitlines()==["/billing_requests","/billing_request_flows","/billing_request_flows","/mandates/MD001/actions/cancel"]
    assert customer.request.get(origin+"/api/billing/status").json()==initial
    print("Customer sign-in, invite isolation, exit, resume, verified return, reload, closed mandate and unchanged access passed")

with tempfile.TemporaryDirectory() as root:
    env.update(QA_BACS_DIR=root,NODE_OPTIONS="--require="+os.path.abspath("tests/local-bacs-provider.cjs"))
    server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3456"],env=env)
    try:
        time.sleep(2)
        assert server.poll() is None
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path="/usr/bin/chromium")
            (customer_check if member_test else check)(browser,Path(root))
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
