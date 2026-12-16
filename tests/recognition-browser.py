"""Run after npm run build with a disposable local PostgreSQL cluster.
Needs a loopback-only qa role with CREATEDB on port 55437 and Playwright.
Each run creates a new randomly named fixture DB. Dispose of the cluster after QA.
"""
import os,secrets,subprocess,time,hashlib,hmac,base64,struct,json
from playwright.sync_api import sync_playwright
url="http://localhost:3456"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],VERCEL_ENV='preview',VERCEL_GIT_COMMIT_REF='trustcloud-development',KINSESO_BILLING_MODE='test',KINSESO_BILLING_SANDBOX='true',KINSESO_BILLING_ORIGIN=url,NEXTAUTH_URL=url,TRUST_PREVIEW_SECRET=secrets.token_hex(36),DATABASE_URL="postgresql://"+"qa"+"@127.0.0.1:55437/qa_"+secrets.token_hex(12))
if os.environ.get("TRUSTCLOUD_DISPOSABLE_POSTGRES")!="yes":
 raise SystemExit("Requires an explicitly disposable local cluster")
def prisma(*args):
 subprocess.run(["node_modules/.bin/prisma","db",*args],env=env,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
prisma("push","--skip-generate")
for migration in ["configuration","creative-storage","studio","care"]:
 prisma("execute","--schema","prisma/schema.prisma","--file","scripts/"+migration+".sql")

uid=secrets.token_hex(12)
ref=hmac.new(env['TRUST_PREVIEW_SECRET'].encode(),('support:user:'+uid).encode(),hashlib.sha256).hexdigest()[:32]
key=secrets.token_bytes(20)
env.update(ACCOUNT_ORIGIN=url,SUPPORT_STAFF_IDS=ref,KINSESO_ADMIN_REFS=ref,KINSESO_CHIEF_REF=ref,SUPPORT_TOTP_KEYS=json.dumps({ref:base64.b32encode(key).decode()}))
pw=secrets.token_hex(16)
env.update(QA_PASSWORD=pw,QA_ID=uid)
seed='''const db=new (require("@prisma/client").PrismaClient)()
const id=process.env.QA_ID
;(async()=>{for(let prefix of ['admin','free','paid','agencyone','delegate','closing'])await db.user.create({data:{name:'Fixture',id:prefix==='admin'?id:prefix+id,email:prefix+id+'@example.invalid',password:await require('bcrypt').hash(process.env.QA_PASSWORD,12)}})
await db.billingAccount.create({data:{userId:'paid'+id,plan:'professional',status:'active',stripeSubscriptionId:'sub_'+id,accessUntil:new Date(Date.now()+86400000)}})})().finally(()=>db.$disconnect())'''
subprocess.run(['node','-e',seed],env=env,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
del env['QA_PASSWORD']
server=subprocess.Popen(['node_modules/.bin/next','start','-H','127.0.0.1','-p','3456'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
 time.sleep(3)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/chromium')
  def login(who,mode="member"):
   ctx=b.new_context(viewport={'width':390,'height':844})
   req=ctx.request
   page=ctx.new_page()
   staff=who=="admin"
   def fill(path):
    page.goto(url+path,wait_until="networkidle")
    assert bool(page.locator('input[name=otp]').count())==(path=="/login/staff")
    page.locator('input[name=email]').fill(who.upper()+uid+'@example.invalid')
    if who=='free': page.locator('#password').evaluate('(el,value)=>{el.value=value}',pw)
    else: page.locator('#password').fill(pw)
   fill("/login")
   if staff:
    page.locator('form button[type=submit]').click()
    page.wait_for_url(url+"/login/staff",timeout=12000)
    assert page.locator('#password').input_value()==""
    assert page.locator('[name=otp]').is_visible()
    assert not req.get(url+'/api/auth/session').json().get("user")
    fill("/login/staff")
   if staff:
    assert page.locator('[name=accessMode]').input_value()=="member"
    page.locator('[name=accessMode]').select_option(mode)
   step=int(time.time()/30)+{"member":-1,"staff":0,"admin":1}[mode]
   mac=hmac.digest(key,struct.pack('>Q',step),'sha1')
   k=mac[-1]&15
   otp=str((int.from_bytes(mac[k:k+4],'big')&0x7fffffff)%1000000).zfill(6)
   if staff: page.locator('input[name=otp]').fill(otp)
   page.locator('form button[type=submit]').click()
   page.wait_for_url(url+("/" if mode=="member" else "/admin"),timeout=15000)
   page.reload(wait_until="networkidle")
   identity=req.get(url+'/api/auth/session').json()['user']
   assert identity.get('email')==who+uid+'@example.invalid',who
   assert identity['staffVerified']==(mode!="member")
   assert identity['adminVerified']==(mode=="admin")
   if staff:
    assert identity['id']==uid
    assert req.get(url+"/api/v1/support").json()["staff"]==(mode!="member")
    if mode!="admin": assert req.get(url+"/api/v1/control").status==403
    if mode=="member":
     def choose(label):
      page.locator('header details summary').filter(has_text="Fixture").first.click()
      menu=page.get_by_role("region",name="Switch role")
      menu.get_by_role("button",name=label,exact=True).click()
      return menu
     def submit(menu,label,value):
      menu.get_by_label("Fresh authenticator code").fill(value)
      menu.get_by_role("button",name="Switch to "+label,exact=True).click()
     def elevate(label,offset):
      menu=choose(label)
      if not offset:
       submit(menu,label,otp)
       menu.get_by_role("alert").wait_for()
       assert not req.get(url+"/api/v1/support").json()["staff"]
      mac=hmac.digest(key,struct.pack(">Q",int(time.time()/30)+offset),"sha1")
      pos=mac[-1]&15
      fresh=str((int.from_bytes(mac[pos:pos+4],"big")&0x7fffffff)%1000000).zfill(6)
      submit(menu,label,fresh)
      page.wait_for_url(url+"/admin",wait_until="networkidle",timeout=15000)
      current=req.get(url+"/api/auth/session").json()["user"]
      assert current["id"]==uid and current["staffVerified"]
      assert current["adminVerified"]==(label=="Administrator")
     elevate("Staff",0)
     assert req.get(url+"/api/v1/control").status==403
     assert req.get(url+"/api/v1/support").json()["staff"]
     choose("Member")
     page.wait_for_url(url+"/",wait_until="networkidle",timeout=15000)
     assert not req.get(url+"/api/v1/support").json()["staff"]
     assert req.get(url+"/api/auth/session").json()["user"]["id"]==uid
     page.set_viewport_size({"width":1280,"height":800})
     elevate("Administrator",1)
     print("Mobile staff, replay denial, member downgrade and desktop administrator switch passed")
   else:
    assert page.locator('header [aria-label="Switch role"]').count()==0
    csrf=req.get(url+"/api/auth/csrf").json()["csrfToken"]
    result=req.post(url+"/api/auth/session",data={"csrfToken":csrf,"data":{"action":"switchRole","target":"admin","owner":identity["id"],"adminVerified":True,"otp":"123456"}})
    assert result.ok and not result.json()["user"]["staffVerified"]
    assert req.get(url+"/api/v1/control").status==403
   page.close()
   return ctx
  author,helper,viewer=login('free'),login('paid'),login('agencyone')
  def send(ctx,path,body):
   r=ctx.request.post(url+"/api/v1/creators/"+path,headers={"origin":url},data=body)
   assert r.ok,(path,r.status)
   return r.json()['data']
  def summary(ctx):
   r=ctx.request.get(url+"/api/v1/creators/recognition?days=30")
   assert r.ok and "no-store" in r.headers["cache-control"]
   return r.json()["data"]
  assert b.new_context().request.get(url+"/api/v1/creators/recognition").status==401
  def activity(ctx):
   r=ctx.request.get(url+"/api/v1/creators/activity")
   assert r.ok and "no-store" in r.headers["cache-control"]
   data=r.json()["data"]
   assert data["minimumFollowers"]==0 and not data["cashEnabled"]
   return data["counts"]
  assert b.new_context().request.get(url+"/api/v1/creators/activity").status==401
  assert not any(activity(author).values())
  for ctx,name in [(author,"AuthorQA"),(helper,"HelperQA"),(viewer,"ReaderQA")]:
   send(ctx,"profile",{"name":name})
  pid=send(author,"posts",dict(caption="Growing mint in the spring sunshine",original=True,topic="Arts"))["id"]
  path="posts/"+pid
  send(helper,path+"/comments",{"body":"Private fixture comment text"})
  reply=author.request.get(url+"/api/v1/creators/"+path+"/comments").json()["data"][0]["id"]
  for n in range(2):
   send(author,path+"/helpful",dict(reply=reply))
  assert summary(author)["authors"]==summary(viewer)["authors"]==0
  assert summary(helper)["authors"]==summary(helper)["replies"]==1
  assert activity(author)==dict(published=1,engaged=1,shares=0,helpful=0)
  assert activity(helper)["helpful"]==1 and not any(activity(viewer).values())
  print("Day-one activity, deduplication and private counts passed")
  admin=login("admin","member")
  def permission(ctx,body):
   return ctx.request.post(url+"/api/v1/control",headers={"origin":url},data=body)
  target="delegate"+uid+"@example.invalid"
  def approve(action,expected=200):
   record=permission(admin,dict(action="lookup",email=target)).json()
   request=dict(action=action,email=target,ref=record["ref"],revision=record["revision"])
   review=permission(admin,request)
   assert review.ok
   signed=dict(request,**review.json(),confirm=action.upper())
   if action=="invite":
    assert permission(admin,dict(signed,action="chief",confirm="CHIEF")).status==403
   assert permission(admin,signed).status==expected,action
   if action=="invite": assert permission(admin,signed).status==409
  approve("invite")
  approve("chief",409)
  delegate=login("delegate")
  def setup(data):
   return delegate.request.post(url+"/api/v1/staff-setup",headers={"origin":url},data=dict(data,password=pw)).json()
  secret=base64.b32decode(setup({"action":"start"})["key"])
  def code(offset):
   mac=hmac.digest(secret,struct.pack(">Q",int(time.time()/30)+offset),"sha1")
   k=mac[-1]&15
   return str((int.from_bytes(mac[k:k+4],"big")&0x7fffffff)%1000000).zfill(6)
  assert "activated" in setup(dict(action="confirm",otp=code(-1)))["message"]
  def enter(offset,chief):
   req=delegate.request
   csrf=req.get(url+"/api/auth/csrf").json()["csrfToken"]
   req.post(url+"/api/auth/callback/credentials",form=dict(email=target,password=pw,otp=code(offset),accessMode="admin",staffLogin="yes",csrfToken=csrf,json="true"))
   identity=req.get(url+"/api/auth/session").json()["user"]
   assert identity["adminVerified"] and identity["chiefVerified"]==chief
  approve("admin")
  enter(0,False)
  assert permission(delegate,dict(action="lookup",email=target)).status==403
  approve("chief")
  assert not delegate.request.get(url+"/api/auth/session").json().get("user")
  enter(1,True)
  owner=permission(delegate,dict(action="lookup",email="admin"+uid+"@example.invalid")).json()
  assert owner["mode"]=="protected"
  assert permission(delegate,dict(owner,action="suspend")).status==403
  approve("revoke")
  assert not delegate.request.get(url+"/api/auth/session").json().get("user")
  delegate.close()
  print("Chief review, signed confirmation, replay rejection, MFA enrolment, promotion, owner protection and revocation passed")
  closing=login('closing')
  other_session=login("closing")
  closepath=url+"/api/v1/account-close"
  def submit(ctx,name,origin=url,confirmation="DELETE",password=pw):
   return ctx.request.post(closepath,headers={"origin":origin},data=dict(email=name+uid+"@example.invalid",confirm=confirmation,password=password))
  assert submit(closing,"closing",origin="https://other.invalid").status==403
  assert submit(closing,"closing",confirmation="").status==400
  assert submit(closing,"closing",password="invalid").status==403
  assert submit(closing,"free").status==403
  assert submit(helper,"paid").status==409
  assert submit(admin,"admin").status==409
  device=closing.new_page()
  device.goto(url+"/trust/app/settings",wait_until="networkidle")
  form=device.locator('details').filter(has_text="Close account and request erasure").last
  form.locator('summary').click()
  form.locator('[name=email]').fill("closing"+uid+"@example.invalid")
  form.locator('[name=password]').fill(pw)
  form.locator('[name=confirm]').fill("DELETE")
  assert device.evaluate("document.documentElement.scrollWidth<=innerWidth")
  device.once("dialog",lambda d:d.accept())
  form.get_by_role("button",name="Close my account").click()
  device.wait_for_url(url+"/login?closed=1",timeout=15000)
  assert not closing.request.get(url+"/api/auth/session").json().get("user")
  assert not other_session.request.get(url+"/api/auth/session").json().get("user")
  csrf=closing.request.get(url+"/api/auth/csrf").json()["csrfToken"]
  closing.request.post(url+"/api/auth/callback/credentials",form=dict(email="closing"+uid+"@example.invalid",password=pw,csrfToken=csrf,json="true"))
  assert not closing.request.get(url+"/api/auth/session").json().get("user")
  assert permission(admin,dict(action="lookup",email="closing"+uid+"@example.invalid")).json()["mode"]=="closed"
  assert author.request.get(url+"/api/auth/session").json()["user"]
  closing.close()
  other_session.close()
  print("Self-closure, second device invalidation, review, identity, billing and staff restrictions passed")
  print("Same account in three verified modes, support isolation, switch and administrator denial passed")
  guest=b.new_context()
  review=guest.new_page()
  review.goto(url+"/founder",wait_until="networkidle")
  for select in review.locator("#review select").all():
   select.select_option(index=2)
  review.locator("#review textarea").fill("Local test only")
  review.locator("#review input").check()
  with review.expect_request("**/api/v1/support") as sent:
   review.get_by_role("button",name="Send private feedback").click()
  review.get_by_text("Thank you. Your feedback",exact=False).wait_for(timeout=8000)
  inbox=url+"/api/v1/support"
  payload=sent.value.post_data_json
  assert guest.request.post(inbox,data=payload,headers={"origin":url}).ok
  assert len(guest.request.get(inbox).json()["tickets"][0]["messages"])==1
  assert guest.request.post(inbox,data=payload,headers={"origin":"https://other.invalid"}).status==403
  assert not viewer.request.get(inbox).json()["tickets"]
  assert admin.request.get(inbox).json()["tickets"][0]["messages"][0]["text"].startswith("[TrustCloud pilot v1]")
  research=url+"/api/v1/pilot-feedback?days="
  for denied in [guest,viewer]:
   assert denied.request.get(research+"7").status==403
  assert admin.request.get(research+"99").status==400
  result=admin.request.get(research+"7")
  assert result.ok and "no-store" in result.headers["cache-control"]
  assert result.json()["conversations"]==1 and result.json()["counts"][0]["options"][1]["count"]==1
  assert "Local test only" not in result.text() and payload["nonce"] not in result.text()
  guest.close()
  print("Guest feedback, staff access, isolation, duplicate retry and origin passed")
  assert viewer.request.get(url+"/api/v1/admin/recognition").status==403
  assert viewer.request.post(url+"/api/v1/stripe-readiness",headers={"origin":url}).status==403
  dashboard=admin.new_page()
  dashboard.set_default_timeout(12000)
  dashboard.goto(url+"/admin",wait_until="networkidle")
  dashboard.get_by_text("TrustCloud pilot feedback",exact=True).click()
  dashboard.get_by_role("button",name="Last 30 days").click()
  dashboard.get_by_text("Conversations 1 · Complete responses 1",exact=False).wait_for()
  with dashboard.expect_download() as file:
   dashboard.get_by_text("Download aggregate CSV").click()
  data=file.value.path().read_text()
  assert '"Driver","1"' in data and "Local test only" not in data
  assert dashboard.evaluate("document.documentElement.scrollWidth<=innerWidth")
  print("Pilot MFA, denial, private counts and CSV passed")
  dashboard.get_by_text("Rewards and payment checks",exact=True).click()
  dashboard.get_by_role("button",name="Review recognition").click()
  dashboard.get_by_text("Helpful marks 1",exact=False).wait_for()
  dashboard.get_by_role("button",name="Check Stripe status").click()
  dashboard.get_by_text("Status unavailable. Check Stripe directly.",exact=True).wait_for()
  assert dashboard.evaluate("document.documentElement.scrollWidth<=innerWidth")
  print("MFA review, aggregate counts, non-admin denial and closed Stripe fallback passed")

  dashboard.get_by_text("Creative Pilot cost check",exact=True).click()
  panel=dashboard.locator("details").filter(has=dashboard.get_by_text("Creative Pilot cost check",exact=True)).last
  inputs=panel.locator("input[type=file]")
  start=1797206400
  fixture=dict(project="proj_sample",pendingUSD=0.01,through=start+86400,report=dict(has_more=False,data=[dict(start_time=start,end_time=start+86400,results=[dict(project_id="proj_sample",amount=dict(currency="usd",value=0.03))])]))
  inputs.set_input_files(dict(name="fixture.json",mimeType="application/json",buffer=json.dumps(fixture).encode()))
  panel.get_by_text("Posted $0.030000",exact=False).wait_for()
  assert "$0.960000" in panel.inner_text()
  fixture["report"]["has_more"]=True
  inputs.set_input_files(dict(name="fixture.json",mimeType="application/json",buffer=json.dumps(fixture).encode()))
  panel.get_by_text("Incomplete cost evidence",exact=False).wait_for()
  print("Admin cost review with synthetic complete and partial bills passed")

  # Real disposable administrator session. Simulate a failed check without
  # replacing any valid session response with artificial privileges.
  inbox_heading=dashboard.get_by_role("heading",name="Customer support",exact=True)
  inbox_heading.wait_for()
  dashboard.evaluate("window.dispatchEvent(new Event('pagehide'))")
  dashboard.get_by_text("Checking staff access",exact=True).wait_for()
  assert not inbox_heading.is_visible()
  dashboard.route("**/api/auth/session",lambda r:r.abort(),times=1)
  with dashboard.expect_event("requestfailed",predicate=lambda r:r.url.endswith("/api/auth/session")):
   dashboard.evaluate("window.dispatchEvent(new Event('pageshow'))")
  assert not inbox_heading.is_visible()
  dashboard.evaluate("window.dispatchEvent(new Event('pageshow'))")
  inbox_heading.wait_for()
  admin.clear_cookies()
  dashboard.evaluate("window.dispatchEvent(new Event('pageshow'))")
  dashboard.get_by_role("heading",name="Staff access required").wait_for()
  assert not inbox_heading.is_visible()
  print("Staff panels hidden during failure, verified on return and removed on sign-out")
  dashboard.close()
  page=helper.new_page()
  page.set_default_timeout(16000)
  errors=[]
  page.on('pageerror',lambda e:errors.append(type(e).__name__))
  assert page.goto(url+"/academy",wait_until="networkidle").ok
  page.get_by_role("button",name="A drive",exact=True).click()
  page.get_by_text("1 / 12 passed",exact=True).wait_for()
  assert page.goto(url+"/business-analysis",wait_until="networkidle").ok
  page.get_by_label("Edit CSV").fill("Period,Units\n1,2\n2,4\n3,6\n4,8\n5,10\n6,12")
  page.get_by_text("Scenario · 14",exact=True).wait_for()
  assert not errors
  print("Signed-in Academy quiz and Business Analysis forecast passed")
  page.goto(url+"/trust/app/settings",wait_until="networkidle")
  remove=page.get_by_role("button",name="Request account deletion")
  remove.wait_for()
  sends=[]
  page.on("request",lambda req:sends.append(req.method) if req.url.endswith("/settings") and req.method!="GET" else None)
  page.once("dialog",lambda d:d.dismiss())
  remove.click()
  assert not sends
  page.once("dialog",lambda d:d.accept())
  remove.click()
  page.get_by_text("Deletion request logged for manual review",exact=False).wait_for()
  assert sends==["POST"]
  assert helper.request.get(url+"/api/auth/session").json().get("user")
  print("Private settings cancellation, single POST and continuing access passed")
  assert page.goto(url+"/trust/creators?view=earnings").ok
  panel=page.get_by_role('region',name='My helpful replies')
  panel.wait_for()
  for width,days in [(320,7),(390,30),(1366,90)]:
   page.set_viewport_size(dict(width=width,height=850))
   panel.get_by_role("combobox").select_option(str(days))
   with page.expect_download() as downloaded:
    panel.get_by_role("button",name="Download summary").click()
   data=downloaded.value.path().read_text()
   assert "Last "+str(days)+" days" in data and "distinct authors): 1" in data
   assert all(term not in data for term in ["QA",pid,reply,"Private fixture",uid])
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   print(width,"recognition period, private download and layout passed")
  assert author.request.delete(url+"/api/v1/creators/"+path+"/helpful?reply="+reply,headers={"origin":url}).ok
  panel.get_by_role("button",name="Refresh recognition").click()
  panel.get_by_text("No current marks",exact=False).wait_for()
  assert summary(helper)["authors"]==0 and not errors,errors
  print("Guest denial, member privacy, deduplication and revocation passed")
  if os.environ.get("TEST_CLIPS")=="yes":
   from queue_recovery import check_queue
   send_device=helper.request.post(url+"/api/v1/devices",headers={"origin":url},data={"label":"Offline test"})
   assert send_device.ok
   check_queue(helper,url)
  b.close()
finally:
 server.terminate()
 server.wait(timeout=10)
