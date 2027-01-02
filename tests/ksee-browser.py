"""Exercise the responsive global KSEE task entry point with isolated synthetic API fixtures."""
import os, secrets, shutil, subprocess, time, uuid, hashlib, base64, json
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:3497"
env = dict(PATH=os.environ["PATH"], HOME=os.environ["HOME"], NEXTAUTH_URL=origin,
           NEXTAUTH_SECRET=secrets.token_hex(36), VERCEL_ENV="development",
           DATABASE_URL="postgresql://localhost:55437/unused")
server = subprocess.Popen(["node_modules/.bin/next","start","-H","127.0.0.1","-p","3497"],env=env,
                          stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    time.sleep(3)
    with sync_playwright() as pw:
        executable=os.getenv("CHROMIUM_EXECUTABLE") or shutil.which("chromium")
        browser=pw.chromium.launch(**({"executable_path":executable} if executable else {}))
        for width in (320,390,1366):
            context=browser.new_context(viewport={"width":width,"height":840},service_workers="block",has_touch=width<400)
            page=context.new_page()
            page.set_default_timeout(18000)
            tasks=[]
            writes=[]
            endpoint="https://fcm.googleapis.com/fcm/send/"+secrets.token_hex(20)
            device=hashlib.sha256(endpoint.encode()).hexdigest()
            public_key=base64.urlsafe_b64encode(b"\x04"+b"a"*64).decode().rstrip("=")
            fixture_sub={"endpoint":endpoint,"keys":{"auth":"synthetic","p256dh":"synthetic"}}
            due=int(time.time()*1000)+3600000
            reminder={"id":str(uuid.uuid4()),"kind":"reminder","title":"Synthetic reminder","status":"open","due":due,"created":due-3600000}
            state={"enabled":True,"publicKey":public_key,"devices":[],"jobs":[]}
            # Simulate browser consent/subscription without registering with any OS or remote push service.
            page.add_init_script("""((input)=>{
              const fakeSub={endpoint:input.endpoint,toJSON:()=>input,unsubscribe:async()=>true,options:{}}
              const fakeReg={scope:location.origin+"/trust/reminders/",active:{},pushManager:{getSubscription:async()=>fakeSub,subscribe:async()=>fakeSub}}
              const original=navigator.serviceWorker
              const getOriginal=original.getRegistration.bind(original),registerOriginal=original.register.bind(original)
              Object.defineProperty(original,"getRegistration",{configurable:true,value:async url=>url==="/trust/reminders/"?fakeReg:getOriginal(url)})
              Object.defineProperty(original,"register",{configurable:true,value:async(url,opts)=>opts?.scope==="/trust/reminders/"?fakeReg:registerOriginal(url,opts)})
              if(!("PushManager" in window))Object.defineProperty(window,"PushManager",{value:function(){}})
              Object.defineProperty(window,"Notification",{configurable:true,value:{requestPermission:async()=> "granted"}})
            })("""+json.dumps(fixture_sub)+")")
            def gate(route):
                req=route.request
                if not req.url.startswith(origin+"/"):return route.abort()
                if req.url==origin+"/api/auth/session":
                    return route.fulfill(json={"user":{"name":"Fixture","id":"sample-owner"},"expires":"2099-01-01T00:00:00.000Z"})
                if req.url.startswith(origin+"/api/v1/support"):
                    return route.fulfill(json={"tickets":[],"count":0,"staff":False,"ready":True,"ref":"","signedIn":True})
                if req.url==origin+"/api/v1/assistant":
                    return route.fulfill(json={"data":{"checked":1770000000000,"usage":1000000,"workspaceBytes":96000000,"cameras":2,"review":sum(t["status"]=="completed" for t in tasks),"verified":3,"tasks":tasks}})
                if req.url==origin+"/api/v1/assistant/workspace" and req.method=="GET":
                    return route.fulfill(json={"data":{"items":[reminder],"checked":due-3600000,"notifications":state}})
                if req.url.startswith(origin+"/api/v1/assistant/workspace/") and req.method=="POST":
                    suffix=req.url.split("/")[-1]
                    body=req.post_data_json
                    if suffix=="connect-notification":
                        assert body=={"consent":True,"subscription":fixture_sub}
                        state["devices"]=[{"id":device,"until":due+86400000}]
                    elif suffix=="schedule-notification":
                        assert body=={"id":reminder["id"],"device":device,"consent":True}
                        state["jobs"]=[{"id":reminder["id"],"device":device,"status":"queued","due":due,"stage":due}]
                    elif suffix=="cancel-notification":
                        assert body=={"id":reminder["id"]}
                        state["jobs"][0]["status"]="cancelled"
                    elif suffix=="disconnect-notification":
                        assert body=={"device":device}
                        state["devices"]=[]
                    else:raise AssertionError(suffix)
                    writes.append(suffix)
                    return route.fulfill(json={"data":state})
                if req.url==origin+"/api/v1/assistant/plan" and req.method=="POST":
                    data=req.post_data_json
                    assert set(data)=={"tool","title","token"} and data["tool"]=="incident-create"
                    task={"id":data["token"],"title":data["title"],"status":"pending","created":1770000000000,"expires":1770000900000}
                    tasks.insert(0,task)
                    writes.append("plan")
                    return route.fulfill(json={"data":task})
                if req.url.startswith(origin+"/api/v1/assistant/") and req.url.endswith("/confirm") and req.method=="POST":
                    assert req.post_data_json=={}
                    item=next(t for t in tasks if t["id"]==req.url.split("/")[-2])
                    item.update(status="completed",incidentId=str(uuid.uuid4()))
                    writes.append("confirm")
                    return route.fulfill(json={"data":item})
                if req.url.startswith(origin+"/api/v1/assistant/") and req.url.endswith("/cancel") and req.method=="POST":
                    assert req.post_data_json=={}
                    item=next(t for t in tasks if t["id"]==req.url.split("/")[-2])
                    item.update(status="cancelled")
                    writes.append("cancel")
                    return route.fulfill(json={"data":item})
                if req.method=="GET":return route.continue_()
                route.abort()
            context.route("**/*",gate)
            assert page.goto(origin+"/").ok
            page.get_by_text("Fixture",exact=True).first.wait_for()
            page.get_by_role("button",name="Chat with customer support").click()
            panel=page.get_by_role("dialog",name="Kinseso support")
            panel.get_by_role("button",name="KSEE tasks",exact=True).click()
            panel.get_by_text("2 registered cameras",exact=False).wait_for()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            field=panel.get_by_label("KSEE task request")
            field.fill("Create incident: Sample test")
            panel.get_by_role("button",name="Ask KSEE").click()
            panel.get_by_text("Awaiting your approval",exact=False).wait_for()
            assert writes==["plan"]
            panel.get_by_role("button",name="Confirm: create case").click()
            panel.get_by_text("Completed · incident created for review",exact=False).wait_for()
            assert writes==["plan","confirm"]
            field.fill("Create incident: Cancel this sample")
            panel.get_by_role("button",name="Ask KSEE").click()
            panel.get_by_text("Awaiting your approval",exact=False).wait_for()
            panel.get_by_role("button",name="Cancel plan").click()
            panel.locator(".kh-task").filter(has_text="Cancel this sample").get_by_text("Cancelled",exact=False).wait_for()
            assert writes==["plan","confirm","plan","cancel"]
            panel.get_by_role("button",name="Private workspace",exact=True).click()
            panel.get_by_text("Synthetic reminder",exact=True).wait_for()
            assert not state["devices"] and not state["jobs"]
            page.once("dialog",lambda dialog:dialog.accept())
            panel.get_by_role("button",name="Enable reminder notifications on this device").click()
            panel.get_by_text("Connected until",exact=False).wait_for()
            page.once("dialog",lambda dialog:dialog.accept())
            panel.get_by_role("button",name="Schedule or retry device notification").click()
            panel.locator(".kh-task").filter(has_text="Synthetic reminder").get_by_text("Background checkpoint queued",exact=True).wait_for()
            panel.get_by_role("button",name="Cancel device notification").click()
            panel.locator(".kh-task").filter(has_text="Synthetic reminder").get_by_text("Background delivery cancelled",exact=True).wait_for()
            page.once("dialog",lambda dialog:dialog.accept())
            panel.get_by_role("button",name="Disconnect reminder device",exact=True).click()
            panel.get_by_role("button",name="Enable reminder notifications on this device").wait_for()
            assert writes[-4:]==["connect-notification","schedule-notification","cancel-notification","disconnect-notification"]
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            panel.get_by_role("button",name="Assistant",exact=True).click()
            panel.get_by_text("I’m the Kinseso automated guide.",exact=False).wait_for()
            context.close()
            print(width,"KSEE summary, explicit confirmation/cancellation, and guide preservation passed")
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
