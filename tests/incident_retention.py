import hashlib,time,json,os
from pathlib import Path
def check_retention(url,owner,other,post,get):
 def data(r):
  assert r.ok,(r.status,r.text()[:120])
  return r.json()['data']
 ids=[]
 for i,label in enumerate(['Front dashcam','Cabin camera','Body camera']):
  device=data(post(owner,'devices',{'label':label}))['id']
  key=data(post(owner,'devices/'+device+'/pair',{}))['key']
  clip=Path("public/trustcloud/cabin.webm" if i==1 else "tests/test.webm").read_bytes()
  digest=hashlib.sha256(clip).hexdigest()
  order=data(post(owner,'uploads/init',dict(device=device,key=key,sequence=1,capture=int(time.time()*1000)-(3-i)*15000,sha256=digest,bytes=len(clip))))
  prefix='uploads/'+order['id']
  r=owner.request.put(url+'/api/v1/'+prefix+'/bytes',headers={'origin':url,'content-type':'video/webm','x-ticket':order['ticket'],'x-device':key},data=clip)
  assert r.ok,r.status
  data(post(owner,prefix+'/complete',dict(key=key)))
  ids.append(order['id'])
 case=data(post(owner,'incidents',dict(title='Parked car at dusk',clip=ids[1])))
 path="incidents/"+case['id']
 item=data(post(owner,path+'/context',dict(rev=case['rev'],supporting=[ids[0],ids[2]])))
 assert post(other,path+'/retention',dict(rev=item['rev'],action='check')).status==404
 p=owner.new_page()
 p.set_default_timeout(12000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)[:95]))
 assert p.goto(url+'/trust/app/incidents#case-'+case['id'],wait_until='networkidle').ok
 group=p.get_by_role('group',name='Recording retention')
 def btn(name):return group.get_by_role('button',name=name,exact=True)
 btn('Check recordings').click()
 group.get_by_text('All fingerprints matched').wait_for()
 assert group.count()==1
 assert len(group.get_by_text('Verified',exact=True).all())==3
 btn('Keep all clips for 30 days').click()
 group.get_by_text('Retention extended').wait_for()
 assert btn('Keep all clips for 30 days').count()==0
 for width in [320,390,1024,1366]:
  p.set_viewport_size({'width':width,'height':850})
  group.evaluate("n=>n.scrollIntoView({block:'center'})")
  p.wait_for_timeout(250)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 with p.expect_download() as f:btn('Download check report').click()
 raw=f.value.path().read_text()
 summary=json.loads(raw)
 assert summary['retentionExtended'] and summary['allMatched'] and len(summary['signature'])==86
 verifier=owner.new_page()
 verifier.set_viewport_size({'width':320,'height':780})
 assert verifier.goto(url+'/recording-check#report-signature',wait_until='networkidle').ok
 panel=verifier.locator('#report-signature')
 if not panel.evaluate('el=>el.open'):panel.locator('summary').click()
 picker=panel.locator('input')
 for payload,expected in [(raw,'Signature verified for case'),(json.dumps(dict(summary,allMatched=False)),'Signature could not be verified')]:
  picker.set_input_files(dict(name='receipt.json',mimeType='application/json',buffer=payload.encode()))
  panel.get_by_text(expected,exact=False).wait_for(timeout=9000)
 assert verifier.evaluate('document.documentElement.scrollWidth<=innerWidth')
 verifier.close()
 assert {x['id'] for x in summary['clips']}==set(ids)
 assert all(k not in raw for k in ['ticket','token','email','private-field','Parked car at dusk'])
 for x in summary['clips']:
  ev=data(get(owner,'evidence/'+x['id']))
  assert ev['saved'] and ev['until']>time.time()*1000+29*86400000 and ev['sha256']==x['sha256']
 assert data(get(owner,path))['rev']==item['rev']
 print("PASS three clips, four widths, account isolation, private receipt and expiry checks")
 # Exercise the real account and dashboard with an in-page notification stand-in.
 # No device prompt or messages leave the isolated browser.
 monitor=owner.new_page()
 monitor.set_default_timeout(12000)
 monitor.add_init_script("""window.received=[]
  window.Notification=class {
    static permission='default'
    static async requestPermission(){return this.permission='granted'}
    constructor(title,options){window.received.push({title,options})}
    close(){}
  }""")
 monitor.on('pageerror',lambda err:errors.append(str(err)[:100]))
 assert monitor.goto(url+'/trust/app/dashboard',wait_until='networkidle').ok
 def control(label):return monitor.get_by_role('button',name=label,exact=True)
 def refresh():
  with monitor.expect_response(lambda r:r.url.endswith('/api/v1/watch')) as req:control('Check now').click()
  assert req.value.ok
  monitor.wait_for_timeout(300)
 monitor.get_by_text("Recording deadlines",exact=True).wait_for()
 assert not monitor.evaluate("window.received.length")
 control('Enable browser alerts').click()
 control('Stop browser alerts').wait_for()
 assert monitor.evaluate("window.received.length")==1
 assert owner.request.delete(url+'/api/v1/evidence/'+ids[0],headers={'origin':url}).ok
 refresh()
 link=monitor.get_by_role('link',name='Case '+case['id'][-6:],exact=False)
 link.wait_for()
 assert '1 of 3 expired or unavailable' in link.inner_text()
 assert data(post(other,'watch',dict(dashboard=True)))['deadlines']==[]
 refresh()
 messages=monitor.evaluate('window.received')
 assert len(messages)==2 and messages[-1]['options']['body']=='Linked recordings need attention.',messages
 assert not any(x in str(messages) for x in [case['id'],'Parked car','dashcam','Cabin','private-field'])
 print("PASS unavailable supporting clip, private browser reminder, no repeat or cross-account evidence")
 for width in [320,390,1024,1366]:
  monitor.set_viewport_size({'width':width,'height':850})
  control('Stop browser alerts').evaluate("n=>window.scrollBy(0,n.getBoundingClientRect().top-102)")
  monitor.wait_for_timeout(300)
  assert monitor.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  if width in [390,1366] and os.getenv('DEADLINE_OUTPUT'):
   monitor.screenshot(path=str(Path(os.environ['DEADLINE_OUTPUT'])/('deadlines-'+str(width)+'.png')))
 device=data(post(owner,'devices',dict(label='Private camera')))['id']
 root='devices/'+device+'/'
 key=data(post(owner,root+'pair',{}))['key']
 data(post(owner,root+'heartbeat',dict(key=key)))
 data(post(owner,root+'interruption',dict(key=key)))
 refresh()
 messages=monitor.evaluate('window.received')
 assert len(messages)==3 and messages[-1]['options']['body']=='New incident to review.' and 'Private camera' not in str(messages)
 control('Stop browser alerts').click()
 data(post(owner,root+'heartbeat',dict(key=key)))
 data(post(owner,root+'interruption',dict(key=key)))
 refresh()
 assert monitor.evaluate('window.received.length')==3
 link.click()
 monitor.get_by_role('button',name='Check recordings',exact=True).wait_for()
 assert monitor.url.endswith('#case-'+case['id'])
 print("PASS new camera interruption, mute, four widths and direct case link")
 monitor.close()
 btn("Check again").click()
 group.get_by_text('Incomplete case',exact=False).wait_for()
 assert btn('Keep all clips for 30 days').count()==0
 assert owner.request.patch(url+'/api/v1/'+path,headers={'origin':url},data={'rev':item['rev'],'notes':'Other tab'}).ok
 btn('Check again').click()
 group.get_by_role('alert').wait_for()
 assert not errors,errors
 print("PASS missing clip blocks extension, stale version rejected, no JavaScript errors")
