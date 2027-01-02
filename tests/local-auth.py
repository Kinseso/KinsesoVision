"""Run after npm run build with a disposable local PostgreSQL cluster.
Needs a loopback-only qa role with CREATEDB on port 55437 and Playwright.
Each run creates a new randomly named fixture DB. Dispose of the cluster after QA.
"""
import json,os,secrets,subprocess,hmac,hashlib,time,base64,struct
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
url="http://localhost:3456"
env=dict(PATH=os.environ["PATH"],HOME=os.environ["HOME"],VERCEL_ENV='preview',VERCEL_GIT_COMMIT_REF='trustcloud-development',KINSESO_BILLING_MODE='test',KINSESO_BILLING_SANDBOX='true',KINSESO_BILLING_ORIGIN=url,NEXTAUTH_URL=url,TRUST_PREVIEW_SECRET=secrets.token_hex(36),DATABASE_URL="postgresql://"+"qa"+"@127.0.0.1:55437/qa_"+secrets.token_hex(12))
if os.environ.get("TRUSTCLOUD_DISPOSABLE_POSTGRES")!="yes":
 raise SystemExit("Requires an explicitly disposable local cluster")
env["TRUSTCLOUD_DISPOSABLE_POSTGRES"]="yes"
def prisma(*args):
 subprocess.run(["node_modules/.bin/prisma","db",*args],env=env,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
prisma("push","--skip-generate")
for migration in ["configuration","creative-storage","studio","care"]:
 prisma("execute","--schema","prisma/schema.prisma","--file","scripts/"+migration+".sql")
prisma("execute","--schema","prisma/schema.prisma","--file","tests/acceptance-fixture.sql")
if os.environ.get("BILLING_ONLY")=="yes":
 subprocess.run(["node","tests/local-billing.cjs"],env=env,check=True)
 raise SystemExit(0)
uid=secrets.token_hex(12)
ref=hmac.new(env['TRUST_PREVIEW_SECRET'].encode(),('support:user:'+uid).encode(),hashlib.sha256).hexdigest()[:32]
agencies=[dict(name="Agency "+name.title(),areas=["SW"],ref=hmac.new(env["TRUST_PREVIEW_SECRET"].encode(),("support:user:agency"+name+uid).encode(),hashlib.sha256).hexdigest()[:32]) for name in ["one","two","three"]]
env.update(CARE_QUOTES_MODE="sandbox",CARE_DATA_KEY=secrets.token_hex(32),CARE_AGENCIES_JSON=json.dumps(agencies))
key=secrets.token_bytes(20)
env.update(SUPPORT_STAFF_IDS=ref,KINSESO_ADMIN_REFS=ref,KINSESO_CHIEF_REF=ref,SUPPORT_TOTP_KEYS=json.dumps({ref:base64.b32encode(key).decode()}))
pw=secrets.token_hex(16)
env.update(QA_PASSWORD=pw,QA_ID=uid)
seed='''const db=new (require("@prisma/client").PrismaClient)()
const id=process.env.QA_ID
;(async()=>{for(let prefix of ['admin','free','paid','agencyone','agencytwo','agencythree'])await db.user.create({data:{name:'Fixture',id:prefix==='admin'?id:prefix+id,email:prefix+id+'@example.invalid',password:await require('bcrypt').hash(process.env.QA_PASSWORD,12)}})
await db.billingAccount.create({data:{userId:'paid'+id,plan:'professional',status:'active',stripeSubscriptionId:'sub_'+id,accessUntil:new Date(Date.now()+86400000)}})})().finally(()=>db.$disconnect())'''
subprocess.run(['node','-e',seed],env=env,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
del env['QA_PASSWORD']
subprocess.run(['node','tests/local-creative.cjs'],env=env,check=True)
env.update(NODE_OPTIONS="--require="+os.path.abspath("tests/local-provider.cjs"),
 OPENAI_API_KEY="fixture-only",CREATIVE_SPEND_APPROVED="preview",CREATIVE_RATES_VALID_UNTIL="2099-01-01",
 CREATIVE_APPROVED_MODELS="gpt-4.1-mini,gpt-image-2",
 CREATIVE_MODEL_MAX_PENCE=json.dumps({"gpt-4.1-mini":{"assistant":1,"storyboard":2},"gpt-image-2":{"image":10}}))
stripe_fixture=None
if os.environ.get("SUBSCRIPTION_ONLY")=="yes":
 stripe_fixture=TemporaryDirectory(prefix="kinseso-billing-")
 env.update(QA_STRIPE_DIR=stripe_fixture.name,STRIPE_TEST_SECRET_KEY="sk_test_"+secrets.token_hex(16),
            STRIPE_TEST_WEBHOOK_SECRET=secrets.token_hex(32))
if any(os.environ.get(mode+"_ONLY")=="yes" for mode in ("RETENTION","ALERTS","RECOVERY","PUSH","FILE_BACKUP")):
 env.update(NODE_OPTIONS="--require="+os.path.abspath("tests/local-recordings.cjs"),
            VERCEL_ENV="development",VERCEL_GIT_COMMIT_REF="main",NEXTAUTH_SECRET=env["TRUST_PREVIEW_SECRET"])
server=subprocess.Popen(['node_modules/.bin/next','start','-H','127.0.0.1','-p','3456'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
try:
 time.sleep(3)
 with sync_playwright() as p:
  calls=os.environ.get("CALLS_ONLY")=="yes"
  flags=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--allow-loopback-in-peer-connection"] if calls or os.environ.get("FILE_BACKUP_ONLY")=="yes" or os.environ.get("CAMERA_ONLY")=="yes" or os.environ.get("RECOVERY_ONLY")=="yes" else []
  b=p.chromium.launch(executable_path='/usr/bin/chromium',args=flags)
  def login(who):
   ctx=b.new_context(viewport={'width':390,'height':844})
   req=ctx.request
   csrf=req.get(url+'/api/auth/csrf').json()['csrfToken']
   mac=hmac.digest(key,struct.pack('>Q',int(time.time()/30)),'sha1')
   k=mac[-1]&15
   otp=str((int.from_bytes(mac[k:k+4],'big')&0x7fffffff)%1000000).zfill(6)
   req.post(url+'/api/auth/callback/credentials',form=dict(email=who+uid+'@example.invalid',password=pw,accessMode='admin' if who=='admin' else 'member',otp=otp if who=='admin' else '',csrfToken=csrf,json='true'))
   assert req.get(url+'/api/auth/session').json().get('user',{}).get('email')==who+uid+'@example.invalid',who
   return ctx
  def post(ctx,route,data,origin=url):
   return ctx.request.post(url+'/api/v1/'+route,headers={'origin':origin},data=data)
  def get(ctx,route):
   return ctx.request.get(url+'/api/v1/'+route)
  if any(os.environ.get(mode+"_ONLY")=="yes" for mode in ("RETENTION","ALERTS","RECOVERY","PUSH","FILE_BACKUP")):
   from incident_retention import check_retention
   owner,other=login("free"),login("agencyone")
   for ctx in (owner,other):
    ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith((url+"/","blob:","data:")) else r.abort())
   if os.environ.get("FILE_BACKUP_ONLY")=="yes":
    from file_backup import check_file_backup
    check_file_backup(url,owner,other,post,get)
   elif os.environ.get("RECOVERY_ONLY")=="yes":
    from case_recovery import check_recovery,check_first_clip
    monitor=login("free")
    monitor.route("**/*",lambda r:r.continue_() if r.request.url.startswith((url+"/","blob:","data:")) else r.abort())
    check_recovery(url,owner,monitor,other,post,get,os.environ.get("RECOVERY_TEST_OUTPUT"))
    check_first_clip(url,owner,post,get,os.environ.get("RECOVERY_TEST_OUTPUT"))
   elif os.environ.get("PUSH_ONLY")=="yes":
    from background_browser import check_browser_alerts
    check_browser_alerts(url,owner,other,get,post)
   elif os.environ.get("ALERTS_ONLY")=="yes":
    from camera_alerts import check_alerts
    check_alerts(url,owner,other,post,get,os.environ.get("ALERT_TEST_OUTPUT"))
   else:
    check_retention(url,owner,other,post,get)
   b.close()
   raise SystemExit(0)
  if stripe_fixture:
   from subscription_recordings import check_subscription
   check_subscription(url,login('free'),login('agencyone').request,
                      login('agencytwo').request,stripe_fixture.name,env['STRIPE_TEST_WEBHOOK_SECRET'])
   b.close()
   raise SystemExit(0)
  if os.environ.get("FRIENDS_ONLY")=="yes":
   import uuid
   sender,recipient,other=[login(w) for w in ("free","paid","agencyone")]
   def profile(ctx,name):
    assert post(ctx,"creators/profile",{"name":name}).ok
    return get(ctx,"creators").json()["data"]["profile"]["id"]
   bid=profile(recipient,"RecipientQA")
   c=profile(other,"ThirdQA")
   page=sender.new_page()
   page.goto(url+"/trust/creators?view=friends",wait_until="domcontentloaded")
   page.get_by_role("button",name="Find friends",exact=True).click()
   page.wait_for_function("document.activeElement.id==='social-name'")
   page.locator("#social-name").fill("SenderQA")
   page.get_by_role("button",name="Create my profile").click()
   search=page.locator("#friend-search")
   search.fill("MissingMemberQA")
   page.get_by_text("No match.",exact=False).wait_for()
   search.fill("  RECIPIENTqa ")
   panel=page.locator("#social-friends")
   panel.get_by_role("link",name="RecipientQA").wait_for()
   assert panel.get_by_role("button",name="Add friend").count()==1
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
   page.close()
   a=get(sender,"creators").json()["data"]["profile"]["id"]
   print("Phone profile creation, automatic friend search, no results and name filtering passed")
   assert len({a,bid,c})==3
   def friend(ctx,peer,action):
    return post(ctx,"creators/friends",dict(peer=peer,action=action)).status
   def thread(ctx,peer,**kw):
    return post(ctx,"creators/chat",dict(peer=peer,**kw))
   assert friend(sender,a,"send")==400
   assert friend(sender,bid,"send")==200
   assert friend(sender,bid,"accept")==409
   assert thread(sender,bid).status==403
   assert friend(recipient,a,"decline")==200
   assert friend(recipient,a,"accept")==409
   assert friend(sender,bid,"send")==200
   assert friend(recipient,a,"accept")==200
   message=dict(body="Private fixture "+uid,token=str(uuid.uuid4()))
   for _ in range(2):
    assert thread(sender,bid,**message).ok
   rows=thread(recipient,a).json()["data"]
   assert len(rows)==1 and rows[0]["body"]==message["body"] and rows[0]["sender"]==a
   assert thread(other,a).status==403 and message["body"] not in get(other,"creators").text()
   assert friend(recipient,a,"remove")==200
   assert thread(sender,bid,**message).status==403 and thread(recipient,a).status==403
   print("Three accounts, profile isolation, friend consent, private chat deduplication and revoked access passed")
   b.close()
   raise SystemExit(0)
  if os.environ.get("PLANS_ONLY")=="yes":
   free,paid,admin=login("free"),login("paid"),login("admin")
   assert get(free,"configuration").status==403
   page=paid.new_page()
   def verify_plan(cameras):
    assert page.goto(url+"/pricing",wait_until="networkidle").status==200
    page.get_by_text("Current plan: Professional",exact=False).wait_for(timeout=7500)
    page.get_by_label("Cameras",exact=True).fill("3")
    names=page.locator('section[data-match="true"] h2').all_inner_texts()
    assert names==(["Professional","Business"] if cameras==3 else ["Business"])
    assert get(paid,"account").json()["data"]["limits"]["cameras"]==cameras
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
   verify_plan(3)
   admin_page=admin.new_page()
   admin_page.goto(url+"/admin")
   admin_page.get_by_text("Business configuration",exact=False).first.click()
   admin_page.get_by_text("Recording package costs",exact=True).click()
   admin_page.locator("#recording").get_by_text("Estimated monthly cost",exact=False).wait_for()
   assert admin_page.evaluate("document.documentElement.scrollWidth<=innerWidth")
   base=get(admin,"configuration").json()
   revision=base["revision"]
   base["settings"]["plans"]["professional"]["cameras"]=2
   base["settings"]["mediaRates"]["reservePercent"]=22
   for i,change in enumerate([{"settings":base["settings"]},{"restore":revision}]):
    data=dict(change,revision=revision+i,reason="Plan comparison QA")
    assert post(admin,"configuration",dict(data,activate=True)).status==403
    review=post(admin,"configuration",data)
    assert review.status==200,review.status
    assert review.json()["settings"]["approvedRevision"]==0
    data.update(review.json())
    assert post(admin,"configuration",data).status==403
    data["confirm"]="APPLY "+str(revision+i+1)
    assert post(admin,"configuration",data).status==200
    verify_plan(2 if i==0 else 3)
    page.locator("#recording").get_by_text(("22%" if i==0 else "15%")+" headroom",exact=False).wait_for()
   print("Plan comparison, account limits, admin confirmation and rollback passed")
   b.close()
   raise SystemExit(0)
  if os.environ.get("BRIDGE_ONLY")=="yes":
   from bridge_upload import check_bridge
   paid=login("paid")
   assert post(paid,"devices",{"label":"Bridge fixture"}).ok
   check_bridge(paid,login("free"),url)
   b.close()
   raise SystemExit(0)
  if os.environ.get("CAMERA_ONLY")=="yes":
   from continuous_camera import check_continuous
   paid=login("paid")
   assert post(paid,"devices",{"label":"Synthetic camera"}).ok
   check_continuous(paid,login("free"),url)
   b.close()
   raise SystemExit(0)
  if os.environ.get("QUEUE_ONLY")=="yes":
   from queue_recovery import check_queue
   paid=login("paid")
   assert post(paid,"devices",{"label":"Queue fixture"}).ok
   check_queue(paid,url)
   b.close()
   raise SystemExit(0)
  if calls:
   from live_calls import check_calls
   check_calls(url,login('free'),login('paid'),login('agencyone'))
   b.close()
   raise SystemExit(0)
  if os.environ.get('MATCHMAKING_ONLY')=='yes':
   from intro_browser import check_introductions,check_guest_handoff
   check_guest_handoff(b,url,"agencytwo"+uid+"@example.invalid",pw)
   check_introductions(login('free'),login('paid'),login('agencyone'),login('admin'),url)
   b.close()
   raise SystemExit(0)
  free=login('free')
  assert get(free,'configuration').status==403
  assert post(free,'devices',{'label':'one'}).status==409
  import uuid
  a=login('agencyone')
  b2=login('agencytwo')
  uninvited=login('agencythree')
  home=free.new_page()
  home.set_default_timeout(18000)
  assert home.goto(url+'/health',wait_until='networkidle').ok
  home.get_by_label("First day",exact=True).fill("2035-03-01")
  home.get_by_label("Companionship",exact=True).check()
  home.get_by_role("button",name="Review care request").click()
  home.get_by_role("combobox",name="Sample postcode area").select_option("SW")
  for agency in ("Agency One","Agency Two"):home.get_by_label(agency,exact=True).check()
  home.get_by_label("I have permission to share",exact=False).check()
  home.get_by_role("button",name="Request test quotes").click()
  home.get_by_role("button",name="Withdraw request").wait_for()
  saved=get(free,"care").json()
  record=saved["requests"][0]
  payload=dict(action="request",plan=record["plan"],area="SW",agencies=[e["id"] for e in saved["agencies"][:2]],id=record["id"],consent=True)
  assert post(free,"care",payload).status==409
  assert post(free,"care",dict(payload,address="forbidden")).status==400
  assert post(free,"care",dict(payload,consent=False)).status==400
  assert post(free,"care",dict(payload,area="NW")).status==403
  assert post(free,"care",payload,origin='https://example.invalid').status==403
  q=dict(action="quote",id=record["id"],total=65000,available=True)
  assert post(free,"care",q).status==403
  assert get(uninvited,"care").json()["requests"]==[]
  assert post(uninvited,"care",q).status==404
  agency=a.new_page()
  agency.set_default_timeout(18000)
  assert agency.goto(url+"/health",wait_until="networkidle").ok
  agency.get_by_label("Whole period including fees (£)").fill("650")
  agency.get_by_label("We can cover this schedule.").check()
  agency.get_by_role("button",name="Submit test quote").click()
  agency.get_by_text("Agency One · £650.00 total",exact=True).wait_for()
  assert "Agency Two" not in json.dumps(get(a,"care").json()["requests"])
  assert "65000" not in json.dumps(get(b2,"care").json()["requests"])
  assert post(b2,"care",dict(q,total=70000)).ok
  assert post(a,"care",dict(action="withdraw",id=q["id"])).status==404
  home.get_by_role("button",name="Refresh requests").click()
  home.get_by_text("Agency Two · £700.00 total",exact=True).wait_for()
  home.get_by_text("Agency One · £650.00 total",exact=True).wait_for()
  home.get_by_label("Budget for all dates (£) · optional").fill("675")
  home.get_by_text("£25.00 over budget",exact=True).wait_for()
  home.get_by_text("£25.00 under budget",exact=True).wait_for()
  assert "675" not in str(get(a,"care").json()["requests"][0]["offers"])
  home.on("dialog",lambda dialog:dialog.accept())
  home.get_by_role("button",name="Withdraw request").click()
  home.get_by_role("button",name="Withdraw request").wait_for(state="detached")
  assert get(a,"care").json()["requests"]==[]
  assert post(b2,"care",q).status==404
  home.close()
  agency.close()
  for ctx in (a,b2,uninvited):ctx.close()
  if os.environ.get("CARE_ONLY")=="yes":
   print("Agency comparison, quote isolation, private budget and withdrawal passed")
   b.close()
   raise SystemExit(0)
  print("Care request, two independent quotes, recipient isolation, consent, replay and withdrawal passed.")
  assert get(free,'creators').status==200
  assert post(free,'creators/profile',{'name':'Example'+uid[:8]}).ok
  for width in (390,1366):
   social=free.new_page()
   social.set_viewport_size({"width":width,"height":844})
   social.set_default_timeout(9500)
   social.clock.install()
   writes=[]
   def inspect_request(r):
    if r.method=="GET":return
    if r.method=="POST" and r.url==url+"/api/v1/creators/calls" and r.post_data_json=={"action":"list"}:return
    writes.append((r.method,r.url.split("?")[0].split("/")[-1]))
   social.on("request",inspect_request)
   def feed():
    assert social.goto(url+'/trust/creators',wait_until='networkidle').ok
    social.locator('#social-saved').wait_for()
    social.locator('#social-saved').scroll_into_view_if_needed()
   def browse():
    social.get_by_role('button',name='Latest',exact=True).click()
    social.clock.run_for(24000)
    assert not tip.count()
    social.keyboard.press('Shift')
    social.clock.run_for(24000)
    social.wait_for_timeout(350)
   tip=social.get_by_role('complementary',name='Creative Pilot tip')
   feed()
   # Reset synthetic browser preferences only, never hosted customer data.
   social.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('kv.social.pilot.')).forEach(k=>localStorage.removeItem(k))")
   feed()
   social.get_by_label('Post caption').fill("Synthetic unfinished draft")
   browse()
   assert not tip.count()
   social.get_by_label('Post caption').fill("")
   browse()
   tip.wait_for()
   bounds=tip.bounding_box()
   assert bounds["x"]>=0 and bounds["x"]+bounds["width"]<=width
   assert tip.get_by_role("link").get_attribute("href")=="/studio/local"
   if width==390:
    tip.get_by_role("button",name="Don’t show again").click()
    feed()
    social.get_by_role("button",name="Resume weekly Creative Pilot tips").wait_for()
    browse()
    assert not tip.count()
    social.get_by_role("button",name="Resume weekly Creative Pilot tips").click()
   else:
    with free.expect_page() as editor:
     tip.get_by_role("link").click()
    editor.value.wait_for_url(url+"/studio/local")
    editor.value.close()
    social.bring_to_front()
   feed()
   browse()
   assert not tip.count() and not writes,writes
   social.close()
   print(width,"Social invitation, draft suppression, cooldown and zero writes passed.")
  assert get(free,'evidence').status==200
  assert post(free,'settings',{'delete':True}).status==200
  print('Free user social, evidence and privacy available. Device and admin requests denied.')
  paid=login('paid')
  check=paid.new_page()
  for path,marker in [('/stats','Published posts'),('/ai','matching cases'),('/report','matching cases'),('/logistics','My requests'),('/trust/app/devices','PRIVATE PILOT')]:
   assert check.goto(url+path,wait_until='networkidle').ok
   check.locator('main').filter(has_text=marker).first.wait_for(timeout=7000)
   assert not check.locator('main a[href="/login"]').count()
   assert check.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),path
   print(path,'signed-in menu passed')
  check.close()
  directory=paid.new_page()
  directory.set_default_timeout(12000)
  assert directory.goto(url+"/",wait_until="networkidle").ok
  directory.evaluate("""() => {
    sessionStorage.setItem('kv.pins.1.guest',JSON.stringify(['/fashion']))
    localStorage.setItem('kv.tests.1.guest',JSON.stringify({'/fashion':'Passed'}))
  }""")
  directory.reload(wait_until="networkidle")
  root=directory.locator('.kv-dir:has(.kv-intro)')
  assert root.locator('.kv-pinned a').count()==0
  root.get_by_role("button",name="Pin Food",exact=True).click()
  directory.reload(wait_until="networkidle")
  assert root.locator('.kv-pinned a').get_attribute('href')=='/food'
  assert directory.evaluate("sessionStorage.getItem('kv.pins.1.guest')")=='["/fashion"]'
  assert directory.goto(url+"/test-centre",wait_until="networkidle").ok
  assert directory.get_by_label("Fashion result",exact=True).input_value()=="Untested"
  directory.close()
  print("Signed-in shortcuts and manual checks isolated from guest state.")
  # Use only synthetic accounts in the disposable cluster.
  gateway=paid.new_page()
  consent_status=[]
  def collect_consent(response):
   if response.url==url+'/api/v1/arrival-id/consents':consent_status.append(response.status)
  gateway.on('response',collect_consent)
  assert gateway.goto(url+'/trust/app/gateway',wait_until='networkidle').ok
  gateway.get_by_text('Referral sandbox',exact=True).wait_for(timeout=7000)
  assert consent_status==[]
  assert get(paid,'arrival-id/profile').ok
  def put_profile(data):
   return paid.request.put(url+'/api/v1/arrival-id/profile',headers={'origin':url},data=data)
  assert put_profile({'name':'Sample','bankDetails':'forbidden'}).status==400
  assert put_profile({'name':'Sample'}).ok
  grant=post(paid,'arrival-id/consents',{'recipient':'Demo airline','attributes':['alias'],'hours':1}).json()['data']
  request={'consent':grant['id'],'recipient':'Demo airline'}
  gateway.reload(wait_until='networkidle')
  gateway.get_by_text('Simulate referral to Demo airline',exact=True).wait_for(timeout=7000)
  assert consent_status==[200]
  gateway.close()
  assert post(paid,'gateway/partner-preview',request).json()['data']['transmission']=='none'
  assert post(free,'gateway/partner-preview',request).status in (403,404)
  assert paid.request.delete(url+'/api/v1/arrival-id/consents/'+grant['id'],headers={'origin':url}).ok
  assert post(paid,'gateway/partner-preview',request).status==403
  print("ArrivalID recipient scope, financial field rejection, account isolation and withdrawal passed.")
  import uuid
  order=str(uuid.uuid4())
  assert post(paid,'shop/order',{'token':order,'lines':[{'id':'express','qty':1,'option':'Morning'}],'total':499}).ok
  assert post(free,'shop/quote',{'id':order}).status in (403,404)
  assert post(paid,'shop/quote',{'id':order},origin="https://example.invalid").status==403
  shopping=paid.new_page()
  shopping.set_default_timeout(12000)
  assert shopping.goto(url+"/orders").ok
  shopping.get_by_role("button",name="Compare BTC and ETH").click()
  shopping.get_by_text("0.00008911 BTC",exact=True).wait_for()
  assert shopping.evaluate("document.documentElement.scrollWidth<=innerWidth")
  shopping.close()
  assert post(paid,'shop/cancel',{'id':order}).ok
  assert post(paid,'shop/quote',{'id':order}).status==409
  print("Signed-in order comparison, origin, price, isolation and cancellation passed.")
  paper=paid.new_page()
  paper.set_default_timeout(14000)
  assert paper.goto(url+"/crypto").ok
  terminal=paper.frame_locator("iframe#paper")
  def click(name):
   terminal.get_by_role('button',name=name,exact=True).click()
  click("Review order")
  click("Confirm")
  assert "9,900.00" in terminal.locator("#stats").inner_text()
  click("Sell")
  click("Review order")
  click("Confirm")
  click("Investment plans & bots")
  terminal.locator("#interval").select_option("1")
  terminal.locator("#budget").fill("50")
  click("Review bot")
  click("Confirm")
  click("+1 step")
  click("+1 step")
  click("Portfolio")
  assert "4 trades" in terminal.locator("#summary").inner_text()
  with paper.expect_download() as history:
   click("Export CSV")
  assert len(history.value.path().read_text().splitlines())==5
  click("Strategy lab")
  assert "Buy and hold" in terminal.locator("#results").inner_text()
  paper.reload()
  click("Portfolio")
  assert "4 trades" in terminal.locator("#summary").inner_text()
  paper.close()
  print("Signed-in simulated buy, sell, scheduled purchases, history export, strategy lab and reload passed.")
  assert get(paid,'account').json()['data']['limits']['cameras']==3
  for n in range(4):
   r=post(paid,'devices',{'label':'cam'+str(n)})
   assert r.status==(200 if n<3 else 409),r.status
  assert post(paid,'creative',{'idea':'test','format':'Script','caption':'preview'}).status==200
  assert get(free,'creative').json()['data']['draft'] is None
  assert post(paid,'creative-jobs',{}).status==503
  assert get(paid,'company').status==200
  print('Professional camera limit, creative isolation, spending gate and analytics passed.')
  from studio_browser import check_studio
  check_studio(paid,free,url)
  admin=login('admin')
  subject=post(admin,'control',dict(action='lookup',email='free'+uid+'@example.invalid')).json()
  change=dict(action='suspend',ref=subject['ref'],email=subject['email'],revision=subject['revision'])
  change.update(post(admin,'control',change).json())
  assert post(admin,'control',dict(change,action='invite',confirm='INVITE')).status==403
  assert post(admin,'control',change).status==403
  change['confirm']='SUSPEND'
  assert post(admin,'control',change).json()['mode']=='suspended'
  assert post(admin,'control',change).status==409
  assert get(free,'account').status in [401,403]
  print('Account confirmation, action binding, replay protection and session revocation passed.')
  assert get(paid,'studio-admin').status==403
  assert get(paid,'studio-credits').json()['packages']==[]
  jobs=get(admin,'studio-admin').json()
  assert jobs['metrics']['reserved']==20 and jobs['metrics']['pending']==2
  for op in [dict(type='charge',reference=jobs['jobs'][0]['reference'],pence=8,receipt='mock-line-1'),dict(type='promo',email='paid'+uid+'@example.invalid',category='video',credits=3,receipt='mock-grant-1')]:
   review=post(admin,'studio-admin',dict(op=op)).json()
   body=dict(op=op,**review)
   assert post(admin,'studio-admin',body).status==403
   body['confirm']=op['type'].upper()
   assert post(admin,'studio-admin',body).status==200
   assert post(admin,'studio-admin',body).status==409
  metrics=get(admin,'studio-admin').json()['metrics']
  assert metrics['actual']==8 and metrics['committed']==20
  assert get(paid,'creative-jobs').json()['extra']['video']==3
  print('Admin cost reconciliation, conservative cap, promotional credits and replay rejection passed.')
  config=get(admin,'configuration')
  assert config.status==200,config.status
  base=config.json()
  assert post(admin,'configuration',{},'https://example.invalid').status==403
  data=dict(expires=4102444800000,revision=base['revision'],reason='Local QA change',settings=base['settings'])
  data['settings']['plans']['professional']['cameras']=2
  data['settings']['creativeEnabled']=True
  data['settings']['plans']['professional']['text']=4
  data['settings']['ai']['perMinute']=10
  review=post(admin,'configuration',data)
  assert review.status==200,review.status
  assert review.json()["expires"]<=int(time.time()*1000)+120000
  data.update(review.json())
  assert post(admin,'configuration',data).status==403
  data['confirm']='APPLY '+str(base['revision']+1)
  assert post(admin,'configuration',data).status==200
  assert post(admin,'configuration',data).status==409
  assert get(paid,'account').json()['data']['limits']['cameras']==2
  assert len(get(paid,'devices').json()['data'])==3
  offers=get(paid,'creative-jobs').json()['offers']
  assert set(offers)=={'assistant','storyboard','image'}
  for kind in ['assistant','storyboard','image']:
   import uuid
   job=dict(kind=kind,prompt='QA fixture',rights=True,consent=True,requestId=str(uuid.uuid4()))
   assert post(paid,'creative-jobs',dict(job,quote="outdated")).status==409
   job['quote']=offers[kind]['quote']
   assert post(paid,'creative-jobs',job).status==202
   for _ in range(30):
    output=get(paid,'creative-jobs?id='+job['requestId'])
    if output.ok:break
    time.sleep(.25)
   assert output.status==200,(kind,output.status)
   if kind=='image':assert output.body().startswith(b'\x89PNG')
   if kind=='assistant':assert 'close-up' in output.text()
   if kind=='storyboard':assert output.json()['scenes'][0]['title']=='Mock campaign'
  summary=get(paid,'creative-jobs').json()
  assert summary['textUsed']==2 and summary['imagesUsed']==2
  assert get(admin,'studio-admin').json()['metrics']['committed']==33
  print('Authenticated background jobs, model quote binding, asset serving and mock deductions passed.')
  rollback=dict(restore=base['revision'],revision=base['revision']+1,reason='Rollback QA limits')
  rollback.update(post(admin,'configuration',rollback).json())
  rollback['confirm']='APPLY '+str(base['revision']+2)
  assert post(admin,'configuration',rollback).status==200
  assert get(paid,'account').json()['data']['limits']['cameras']==3
  assert get(admin,'insights').status==200
  print('Admin MFA, origin, double confirmation, revision conflict, downgrade preservation and rollback passed.')
  page=admin.new_page()
  for path in ['/admin','/pricing','/trust/app/billing']:
   assert page.goto(url+path).status==200
   if path=='/admin':
    page.get_by_text("Service integrations",exact=True).click()
    page.get_by_text("Open ArrivalID",exact=True).wait_for()
    page.get_by_text('Release progress',exact=False).first.click()
    page.get_by_text('6 of 6 checks passed · estimated USD 0.000600',exact=False).wait_for(timeout=7000)
    page.get_by_text('Business configuration',exact=False).first.click()
    page.get_by_text('Billing, access and notifications').wait_for(timeout=12000)
   assert page.evaluate('document.documentElement.scrollWidth-innerWidth')==0,path
   print(path,'mobile layout passed')
  b.close()
finally:
 server.terminate()
 server.wait(timeout=10)
 if stripe_fixture:stripe_fixture.cleanup()
