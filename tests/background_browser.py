"""Disposable, local browser test using a real service worker and a fake push service.
No request to a real notification service and no recording of any real person.
"""
def check_browser_alerts(url,owner,other,get,post):
 from playwright.sync_api import expect
 assert url.startswith("http://localhost:")
 p=owner.new_page()
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)[:80]))
 p.set_default_timeout(12000)
 p.add_init_script("""(()=>{
  const enc=arr=>btoa(String.fromCharCode(...arr)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  let sub
  Notification.requestPermission=async()=>'granted'
  PushManager.prototype.getSubscription=async()=>sub
  PushManager.prototype.subscribe=async({userVisibleOnly,applicationServerKey})=>{
   if(!userVisibleOnly||applicationServerKey.length!==65)throw Error("Bad registration")
   const keys=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey'])
   const p256dh=enc(new Uint8Array(await crypto.subtle.exportKey('raw',keys.publicKey)))
   const endpoint='https://fcm.googleapis.com/fcm/send/'+crypto.randomUUID()
   const auth=enc(crypto.getRandomValues(new Uint8Array(16)))
   sub={endpoint,options:{applicationServerKey},toJSON:()=>({keys:{p256dh,auth},endpoint}),unsubscribe:async()=>{sub=null;return true}}
   return sub
  }
 })()""")
 assert p.goto(url+'/trust/app/dashboard#monitor-heading',wait_until="networkidle").ok
 group=p.locator("details").filter(has=p.locator("summary",has_text="Background alerts"))
 group.locator("summary").click()
 group.get_by_role("checkbox",name="Include incoming calls from friends").check()
 group.get_by_role("checkbox",name="Include test delivery updates").check()
 group.get_by_role("checkbox",name="Include upload expiry and recording verification warnings").check()
 assert p.locator('link[rel="manifest"]').get_attribute("href")=="/trust/alerts/manifest.webmanifest"
 assert owner.request.get(url+"/trust/alerts/manifest.webmanifest").json()["display"]=="standalone"
 group.get_by_role("button",name="Enable background alerts").click()
 expect(group.get_by_role("status")).to_contain_text("Device connected",timeout=10000)
 assert p.evaluate("async()=>!!(await navigator.serviceWorker.getRegistration('/trust/alerts/'))?.active")
 assert p.evaluate("navigator.serviceWorker.controller===null")
 info=get(owner,'push').json()['data']
 assert len(info['devices'])==1 and info['devices'][0]['calls'] and info['devices'][0]['delivery'] and info['devices'][0]['security']
 assert not get(other,'push').json()['data']['devices']
 assert post(other,'push',dict(action='enable',subscription=dict(endpoint='https://bad.invalid/'))).status==400
 for width in [320,390,1024,1366]:
  p.set_viewport_size(dict(width=width,height=870))
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
 # Never send a provider request in this fixture: intercept the exact test endpoint.
 owner.grant_permissions(["notifications"],origin=url)
 tests=[]
 def mock_test(route):
  import json
  assert route.request.method=="POST"
  tests.append(route.request.post_data_json)
  route.fulfill(status=200,content_type="application/json",body=json.dumps({"data":{"requested":True},"requestId":"synthetic-test"}))
 p.route(url+"/api/v1/push/security-test",mock_test)
 button=group.get_by_role("button",name="Send test security notification")
 p.once("dialog",lambda dialog:dialog.dismiss())
 button.click()
 assert tests==[]
 p.once("dialog",lambda dialog:dialog.accept())
 button.click()
 expect(group.get_by_role("status")).to_contain_text("Delivery is not confirmed")
 assert tests==[{"id":info["devices"][0]["id"],"consent":True}]
 group.get_by_role("checkbox",name="Include upload expiry and recording verification warnings").uncheck()
 expect(button).to_be_disabled()
 group.get_by_role("button",name="Disconnect this device").click()
 expect(group.get_by_role("status")).to_contain_text("disconnected")
 assert get(owner,"push").json()["data"]["devices"]==[]
 assert not errors,errors
 p.close()
 print("PASS isolated worker activation, virtual push opt-in, permission scope, owner isolation, four widths and removal")
