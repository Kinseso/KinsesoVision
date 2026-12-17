import hashlib,time,json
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
 assert summary['retentionExtended'] and summary['allMatched']
 assert {x['id'] for x in summary['clips']}==set(ids)
 assert all(k not in raw for k in ['ticket','token','email','private-field','Parked car at dusk'])
 for x in summary['clips']:
  ev=data(get(owner,'evidence/'+x['id']))
  assert ev['saved'] and ev['until']>time.time()*1000+29*86400000 and ev['sha256']==x['sha256']
 assert data(get(owner,path))['rev']==item['rev']
 print("PASS three clips, four widths, account isolation, private receipt and expiry checks")
 assert owner.request.delete(url+'/api/v1/evidence/'+ids[0],headers={'origin':url}).ok
 btn("Check again").click()
 group.get_by_text('Incomplete case',exact=False).wait_for()
 assert btn('Keep all clips for 30 days').count()==0
 assert owner.request.patch(url+'/api/v1/'+path,headers={'origin':url},data={'rev':item['rev'],'notes':'Other tab'}).ok
 btn('Check again').click()
 group.get_by_role('alert').wait_for()
 assert not errors,errors
 print("PASS missing clip blocks extension, stale version rejected, no JavaScript errors")
