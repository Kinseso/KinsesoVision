"""End-to-end KSEE member action against synthetic accounts in a disposable PostgreSQL database.
No hosted credentials, live customer data, provider calls or external connections.
Run after npm run build, with a loopback-only qa PostgreSQL cluster on port 55437.
"""
import os, secrets, shutil, subprocess, time
from playwright.sync_api import sync_playwright, expect

if os.getenv("TRUSTCLOUD_DISPOSABLE_POSTGRES")!="yes":
    raise SystemExit("Explicitly disposable loopback PostgreSQL cluster required")

origin="http://localhost:3498"
db_name="ksee_"+secrets.token_hex(12)
secret=secrets.token_hex(36)
pw=secrets.token_hex(18)
fixture=secrets.token_hex(10)
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],NEXTAUTH_URL=origin,NEXTAUTH_SECRET=secret,
         VERCEL_ENV="development",DATABASE_URL="postgresql://qa@127.0.0.1:55437/"+db_name,
         QA_ID=fixture,QA_PASSWORD=pw)
def prisma(*args):
    subprocess.run(["node_modules/.bin/prisma","db",*args],env=env,check=True)
prisma("push","--skip-generate")
for migration in ["configuration","creative-storage","studio","care"]:
    prisma("execute","--schema","prisma/schema.prisma","--file","scripts/"+migration+".sql")
seed="""const db=new (require('@prisma/client').PrismaClient)()
;(async()=>{const password=await require('bcrypt').hash(process.env.QA_PASSWORD,12)
for(const name of ['Member320','Member390','Member1366','Other']){
 const id=name+process.env.QA_ID
 await db.user.create({data:{id,email:id.toLowerCase()+'@example.invalid',name,password}})
}})().finally(()=>db.$disconnect())"""
subprocess.run(["node","-e",seed],env=env,check=True)
del env["QA_PASSWORD"],env["QA_ID"]
server=subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3498"],env=env,
                        stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
    time.sleep(3)
    with sync_playwright() as pw_driver:
        executable=os.getenv("CHROMIUM_EXECUTABLE") or shutil.which("chromium")
        browser=pw_driver.chromium.launch(**({"executable_path":executable} if executable else {}))
        def make_context(width,name=None):
            ctx=browser.new_context(viewport={"width":width,"height":844},service_workers="block",has_touch=width<400)
            ctx.route("**/*",lambda route:route.continue_() if route.request.url.startswith((origin+"/","blob:","data:")) else route.abort())
            if name:
                email=(name+fixture).lower()+"@example.invalid"
                csrf=ctx.request.get(origin+"/api/auth/csrf").json()["csrfToken"]
                ctx.request.post(origin+"/api/auth/callback/credentials",form=dict(email=email,password=pw,accessMode="member",csrfToken=csrf,json="true"))
                assert ctx.request.get(origin+"/api/auth/session").json().get("user",{}).get("email")==email
            return ctx
        def get(ctx,path):
            response=ctx.request.get(origin+"/api/v1/"+path)
            assert response.ok,(path,response.status,response.text()[:500])
            return response.json()["data"]
        def action(ctx,task_id,which,body=None):
            return ctx.request.post(origin+"/api/v1/assistant/"+task_id+"/"+which,headers={"origin":origin},data={} if body is None else body)
        def panel_for(ctx,name=None):
            page=ctx.new_page()
            page.set_default_timeout(22000)
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            assert page.goto(origin+"/",wait_until="domcontentloaded").ok
            if name:page.get_by_text(name,exact=True).first.wait_for()
            else:page.locator('header a[href="/login"]').first.wait_for()
            page.get_by_role("button",name="Chat with customer support").click()
            panel=page.get_by_role("dialog",name="Kinseso support")
            panel.get_by_role("button",name="KSEE tasks",exact=True).click()
            return page,panel,errors
        guest=make_context(320)
        assert guest.request.get(origin+"/api/v1/assistant").status==401
        assert guest.request.get(origin+"/api/v1/assistant/interpret").status==401
        assert guest.request.get(origin+"/api/v1/gateway/checklist").status==401
        page,panel,errors=panel_for(guest)
        panel.get_by_text("signed-in personal member area",exact=False).wait_for()
        assert not panel.get_by_role("button",name="Prepare incident").count()
        assert not errors,errors
        guest.close()
        other=make_context(390,"Other")
        for width in (320,390,1366):
            name="Member"+str(width)
            owner=make_context(width,name)
            assert get(owner,"assistant/interpret")["enabled"] is False
            route=origin+"/api/v1/assistant/interpret"
            payload={"text":"Please interpret the cloud status","consent":True}
            assert owner.request.post(route,data=payload).status==403
            assert owner.request.post(route,headers={"origin":origin},data={**payload,"owner":"other"}).status==400
            assert owner.request.post(route,headers={"origin":origin},data={**payload,"consent":False}).status==400
            result=owner.request.post(route,headers={"origin":origin},data=payload)
            assert result.ok and result.json()["data"]=={"source":"unavailable","command":None}
            assert owner.request.post(route,headers={"origin":origin},data={"text":"Please create incident for Jane","consent":True}).status==400
            starting=get(owner,"assistant")
            assert starting["tasks"]==[] and starting["review"]==0 and starting["verified"]==0
            page,panel,errors=panel_for(owner,name)
            panel.get_by_text("0 registered cameras",exact=False).wait_for()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            title="Synthetic KSEE review "+str(width)
            field=panel.get_by_label("KSEE task request")
            field.fill("Create incident: "+title)
            with page.expect_response(lambda r:r.url==origin+"/api/v1/assistant/plan",timeout=10000) as response_info:
                panel.get_by_role("button",name="Ask KSEE",exact=True).click()
            response=response_info.value
            assert response.ok,("plan", response.status, response.text()[:500])
            assert response.json()["data"]["title"]==title
            pending=panel.locator(".kh-task").filter(has_text=title)
            pending.get_by_text("Awaiting your approval",exact=False).wait_for()
            tasks=get(owner,"assistant")["tasks"]
            task=next(item for item in tasks if item["title"]==title)
            assert task["status"]=="pending" and "incidentId" not in task
            assert get(owner,"incidents")==[]
            assert get(other,"assistant")["tasks"]==[]
            assert action(other,task["id"],"confirm").status==404
            pending.get_by_role("button",name="Confirm: create case").click()
            pending.get_by_text("Completed · incident created for review",exact=False).wait_for()
            saved=get(owner,"assistant")
            receipt=next(item for item in saved["tasks"] if item["id"]==task["id"])
            cases=get(owner,"incidents")
            assert saved["review"]==1 and len(cases)==1 and cases[0]["id"]==receipt["incidentId"]
            assert cases[0]["title"]==title and cases[0]["status"]=="Review" and "clip" not in cases[0]
            retry=action(owner,task["id"],"confirm")
            assert retry.ok and retry.json()["data"]["incidentId"]==receipt["incidentId"]
            assert len(get(owner,"incidents"))==1 and get(other,"incidents")==[]
            cancel_title="Cancel sample "+str(width)
            field.fill("Create incident: "+cancel_title)
            panel.get_by_role("button",name="Ask KSEE",exact=True).click()
            cancelled=panel.locator(".kh-task").filter(has_text=cancel_title)
            cancelled.get_by_text("Awaiting your approval",exact=False).wait_for()
            cancelled.get_by_role("button",name="Cancel plan").click()
            cancelled.get_by_text("Cancelled",exact=False).wait_for()
            cancelled_id=next(item for item in get(owner,"assistant")["tasks"] if item["title"]==cancel_title)["id"]
            assert action(owner,cancelled_id,"confirm").status==409
            assert get(owner,"incidents")==cases
            assert not errors,errors
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            panel.get_by_role("button",name="Private workspace",exact=True).click()
            panel.get_by_text("No saved notes or reminders.",exact=True).wait_for()
            note_title="Synthetic private note "+str(width)
            panel.get_by_label("Private workspace title").fill(note_title)
            with page.expect_response(lambda r:r.url==origin+"/api/v1/assistant/workspace/save",timeout=10000) as note_response:
                panel.get_by_role("button",name="Save private item").click()
            note_receipt=note_response.value
            assert note_receipt.ok,("save note",note_receipt.status,note_receipt.text()[:500])
            note_item=note_receipt.json()["data"]
            assert note_item["title"]==note_title
            panel.locator(".kh-task").filter(has_text=note_title).wait_for()
            own=get(owner,"assistant/workspace")["items"]
            assert len(own)==1 and own[0]==note_item,("persisted workspace",own,note_item)
            assert get(other,"assistant/workspace")["items"]==[]
            assert action(other,"workspace","forget",{"id":own[0]["id"]}).status==404
            reminder_title="Synthetic private reminder "+str(width)
            panel.get_by_label("Item type").select_option("reminder")
            panel.get_by_label("Private workspace title").fill(reminder_title)
            due=page.evaluate("""()=>{const d=new Date(Date.now()+3600000);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}""")
            panel.get_by_label("Due (local time)").fill(due)
            panel.get_by_role("button",name="Save private item").click()
            reminder=panel.locator(".kh-task").filter(has_text=reminder_title)
            reminder.get_by_text("Upcoming reminder",exact=False).wait_for()
            assert next(item for item in get(owner,"assistant/workspace")["items"] if item["title"]==reminder_title)["status"]=="open"
            reminder.get_by_role("button",name="Mark complete").click()
            reminder.get_by_text("Reminder completed",exact=False).wait_for()

            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            panel.get_by_role("button",name="Assistant",exact=True).click()
            panel.get_by_text("I’m the Kinseso automated guide.",exact=False).wait_for()
            owner.close()
            reopened=make_context(width,name)
            next_page,next_panel,new_errors=panel_for(reopened,name)
            next_panel.locator(".kh-task").filter(has_text=title).get_by_text("Completed · incident created for review",exact=False).wait_for()
            assert get(reopened,"assistant")["review"]==1 and not new_errors,new_errors
            next_panel.get_by_role("button",name="Private workspace",exact=True).click()
            next_panel.get_by_text(note_title,exact=True).wait_for()
            next_page.once("dialog",lambda dialog:dialog.accept())
            next_panel.locator(".kh-task").filter(has_text=reminder_title).get_by_text("Reminder completed",exact=False).wait_for()
            next_panel.locator(".kh-task").filter(has_text=note_title).get_by_role("button",name="Remove item").click()
            next_panel.get_by_text(note_title,exact=True).wait_for(state="detached")
            next_page.once("dialog",lambda dialog:dialog.accept())
            next_panel.locator(".kh-task").filter(has_text=reminder_title).get_by_role("button",name="Remove item").click()
            next_panel.get_by_text("No saved notes or reminders.",exact=True).wait_for()
            assert get(reopened,"assistant/workspace")["items"]==[]
            assert not new_errors,new_errors
            # Same real session and disposable DB: country-neutral life checklist.
            gateway=reopened.new_page()
            gateway.set_default_timeout(22000)
            gateway_errors=[]
            gateway.on("pageerror",lambda error:gateway_errors.append(str(error)))
            assert gateway.goto(origin+"/trust/app/gateway",wait_until="domcontentloaded").ok
            checklist=gateway.get_by_role("region",name="Your life checklist")
            checklist.get_by_text("0 of 4 reviewed in this list",exact=False).wait_for()
            moving=checklist.get_by_label("Arrange accommodation for the move",exact=True)
            with gateway.expect_response(lambda r:r.url==origin+"/api/v1/gateway/checklist" and r.request.method=="PATCH") as save:
                moving.click()
            assert save.value.ok, save.value.status
            checklist.get_by_text("1 of 4 reviewed in this list",exact=False).wait_for()
            assert moving.is_checked()
            checklist.get_by_role("button",name="Already settled").click()
            resident=checklist.get_by_label("Review emergency contacts and local support options",exact=True)
            with gateway.expect_response(lambda r:r.url==origin+"/api/v1/gateway/checklist" and r.request.method=="PATCH") as save:
                resident.click()
            assert save.value.ok, save.value.status
            checklist.get_by_text("1 of 4 reviewed in this list · 2 of 8 overall",exact=True).wait_for()
            assert resident.is_checked()
            assert gateway.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert all(not row["done"] for row in get(other,"gateway/checklist"))
            assert get(reopened,"gateway/referrals")==[]
            assert get(reopened,"arrival-id/profile") is None
            gateway.reload()
            checklist.get_by_role("button",name="Already settled").click()
            box=checklist.get_by_label("Review emergency contacts and local support options",exact=True)
            expect(box).to_be_checked()
            with gateway.expect_response(lambda r:r.url==origin+"/api/v1/gateway/checklist" and r.request.method=="PATCH") as save:
                box.click()
            assert save.value.ok, save.value.status
            checklist.get_by_text("0 of 4 reviewed in this list · 1 of 8 overall",exact=True).wait_for()
            expect(box).not_to_be_checked()
            assert not gateway_errors,gateway_errors
            reopened.close()
            print(width,"actual login, isolated PostgreSQL, plan/confirm/replay, cancel, other-account denial, reopened session, private workspace, Gateway checklist and responsive UI passed",flush=True)
        other.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=12)
