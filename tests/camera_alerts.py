import hashlib,time
from pathlib import Path
def check_alerts(url,owner,other,post,get,output=None):
 out=Path(output) if output else None
 def data(r):
  assert r.ok,r.status
  return r.json()['data']
 d=data(post(owner,'devices',{'label':'Cabin camera'}))['id']
 root='devices/'+d+'/'
 key=data(post(owner,root+'pair',{}))['key']
 clip=Path("public/trustcloud/cabin.webm").read_bytes()
 digest=hashlib.sha256(clip).hexdigest()
 data(post(owner,root+'heartbeat',dict(key=key)))
 order=data(post(owner,'uploads/init',dict(device=d,key=key,sequence=1,capture=int(time.time()*1000),sha256=digest,bytes=len(clip))))
 prefix='uploads/'+order['id']
 r=owner.request.put(url+'/api/v1/'+prefix+'/bytes',headers={'origin':url,'content-type':'video/webm','x-ticket':order['ticket'],'x-device':key},data=clip)
 assert r.ok,r.status
 data(post(owner,prefix+'/complete',dict(key=key)))
 p=owner.new_page()
 errors=[]
 p.on('pageerror',lambda err:errors.append(str(err)[:100]))
 p.set_default_timeout(15000)
 # Observe real Web Audio output in Chromium without replacing the oscillator.
 p.add_init_script("""{
   window.tones=0
   window.peak=0
   const play=OscillatorNode.prototype.start
   OscillatorNode.prototype.start=function(...args){
     window.tones++
     return play.apply(this,args)
   }
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(dest,...args){
     if(dest instanceof AudioDestinationNode){
       const meter=this.context.createAnalyser()
       connect.call(this,meter)
       const data=new Float32Array(meter.fftSize)
       const timer=setInterval(()=>{
         meter.getFloatTimeDomainData(data)
         window.peak=Math.max(window.peak,...data)
       },15)
       setTimeout(()=>clearInterval(timer),600)
     }
     return connect.call(this,dest,...args)
   }
 }""")
 def check():
  btn=p.get_by_role("button",name="Check now",exact=True)
  with p.expect_response(lambda r:r.url.endswith('/api/v1/watch')) as response:btn.click()
  assert response.value.ok
  p.wait_for_timeout(300)
 def save(name):
  if out:p.screenshot(path=str(out/(name+'.png')))
 def position():
  p.locator('#monitor-heading').evaluate("n=>n.scrollIntoView({block:'start'})")
  p.wait_for_timeout(400)

 p.set_viewport_size({'width':390,'height':844})
 assert p.goto(url+'/trust/app/dashboard',wait_until='networkidle').ok
 p.get_by_role('heading',name='Camera alerts').wait_for()
 data(post(owner,root+'heartbeat',dict(key=key)))
 check()
 p.get_by_text('Signal received',exact=True).wait_for()
 assert p.evaluate('tones')==0
 p.get_by_role('button',name='Turn on sound').click()
 p.get_by_role('button',name='Mute sound').wait_for()
 p.wait_for_function("tones===2 && peak>0")
 p.evaluate("window.peak=0")
 owner.set_offline(True)
 try:
  p.get_by_text('Status unknown',exact=True).wait_for()
  p.get_by_text('Monitor offline.',exact=False).wait_for()
 finally: owner.set_offline(False)
 p.get_by_text('Signal received',exact=True).wait_for()
 assert not p.get_by_text('Monitor offline.',exact=False).count()
 print('Live signal, manual check, offline warning and recovery passed')
 p.wait_for_timeout(700)
 p.evaluate('window.peak=0')
 data(post(owner,root+'heartbeat',dict(key=key)))
 start=time.monotonic()
 notice=p.get_by_role('link',name='Connection lost • Cabin camera')
 assert notice.count()==0
 notice.wait_for(timeout=55000)
 seconds=round(time.monotonic()-start,1)
 assert seconds>=29
 p.get_by_text("Signal lost",exact=True).wait_for()
 p.get_by_text("Main clip · expires",exact=False).wait_for()
 p.get_by_text("before the last signal",exact=False).wait_for()
 p.get_by_role('link',name='Review incidents · 1 open').wait_for()
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print('Dashboard displayed lost connection after',seconds,'s')
 p.wait_for_function("tones===4 && peak>0")
 check()
 check()
 assert p.evaluate("tones")==4
 print("PASS sample and loss both produced audio, repeated polls stayed silent")
 for w in [320,390,1024,1366]:
  p.set_viewport_size(dict(width=w,height=850))
  position()
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
  if w in (390,1366):
   p.mouse.move(1,1)
   p.locator('#monitor-heading').evaluate("n=>window.scrollBy(0,n.getBoundingClientRect().top-100)")
   p.wait_for_timeout(500)
   save("monitor-"+str(w))
 p.set_viewport_size(dict(width=390,height=850))

 found=data(post(owner,'watch',{}))
 assert len(found)==1 and found[0]['clip']==order['id']
 assert data(post(other,'watch',{}))==[]
 assert post(other,'evidence/'+order['id']+'/playback',{}).status in [403,404]
 assert len(data(post(owner,'watch',{})))==1
 ev=data(get(owner,'evidence/'+order['id']))
 assert ev['saved'] and ev['until']>time.time()*1000+29*86400000
 print('Single alert with protected recording, other user denied and 30-day keep passed')
 data(post(owner,root+'heartbeat',dict(key=key)))
 check()
 p.get_by_text('Signal back',exact=True).wait_for()
 position()
 notice.evaluate("n=>n.scrollIntoView({block:'center'})")
 p.wait_for_timeout(500)
 save("restored-390")
 casePath='incidents/'+found[0]['id']
 data(owner.request.patch(url+'/api/v1/'+casePath,headers={'origin':url},data={'status':'Confirmed','rev':0}))
 check()
 p.get_by_text('Confirmed',exact=True).wait_for()
 p.get_by_role('button',name='Needs review · 0').click()
 p.get_by_text('No recent interruptions need review.').wait_for()
 p.get_by_role('button',name='All · 1').click()
 assert p.evaluate('tones')==4
 p.get_by_role('button',name='Mute sound').click()
 data(post(owner,root+'interruption',dict(key=key)))
 check()
 p.get_by_role('button',name='Needs review · 1').click()
 assert notice.count()==0
 p.get_by_role('link',name='Camera feed interrupted • Cabin camera').wait_for()
 p.get_by_role('button',name='All · 2').click()
 assert p.evaluate('tones')==4
 print("PASS fresh signal, current review decision, filter, mute and second interruption")
 data(post(owner,'settings',dict(alerts=False)))
 check()
 p.get_by_text('Alerts are off.',exact=False).wait_for()
 assert not notice.count()
 data(post(owner,'settings',dict(alerts=True)))
 check()
 p.get_by_role('button',name='Turn on sound').wait_for()
 assert p.evaluate('tones')==4
 assert not errors,errors
 notice.click()
 case=p.locator('#case-'+found[0]['id'])
 case.wait_for()
 case.get_by_role('button',name='Review clip').click()
 v=case.locator('video')
 v.wait_for()
 for _ in range(50):
  if v.evaluate("n=>n.readyState>=1"):break
  p.wait_for_timeout(200)
 assert v.evaluate("n=>n.readyState>=1")
 v.evaluate("n=>{n.pause();n.currentTime=3.5;n.scrollIntoView({block:'center'})}")
 p.wait_for_timeout(900)
 assert v.evaluate("n=>n.videoWidth>0 && n.currentTime>3")
 save('review-phone')
 grant=data(post(owner,'evidence/'+order['id']+'/playback',{}))
 assert hashlib.sha256(owner.request.get(url+grant['url']).body()).hexdigest()==digest
 print("Alert to correct incident, staged cabin scene playback and original SHA-256 passed.")
