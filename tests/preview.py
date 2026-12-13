import secrets, urllib.request as ur,urllib.parse as up,urllib.error,json as js,http.cookiejar
class Session:
 headers={}
 client=ur.build_opener(ur.ProxyHandler({}),ur.HTTPCookieProcessor(http.cookiejar.CookieJar()))
 def request(self,m,url,headers={},json=None,data=None):
  req=ur.Request(url,method=m,headers={**self.headers,**headers,**({"Content-Type":"application/json"} if json else {})},data=js.dumps(json).encode() if json else up.urlencode(data).encode() if data else None)
  try:r=self.client.open(req)
  except urllib.error.HTTPError as e:r=e
  r.status_code=r.code;r.ok=r.code==200;r.text=r.read().decode();r.json=lambda:js.loads(r.text)
  return r
 def get(self,url,**kw):return self.request('GET',url,**kw)
 def post(self,url,**kw):return self.request('POST',url,**kw)
s=Session()
url='http://localhost:3456'
s.headers.update({'Origin':url})
for path in ['/','/trust/app','/trust/creators','/trust/app/evidence','/trust/app/arrival-id','/login','/register']:
 r=s.get(url+path);print(path,r.status_code);assert r.ok
assert s.get(url+'/api/v1/creators',headers={'oai-authenticated-user-id':'fake'}).status_code==401
u=dict(email='tester@example.org',name='Example',password=secrets.token_hex(12))
r=s.post(url+'/api/auth/register',json=u);print('register',r.status_code);assert r.ok
csrf=s.get(url+'/api/auth/csrf').json()['csrfToken']
r=s.post(url+'/api/auth/callback/credentials',data=dict(**u,csrfToken=csrf,json='true'));print('login',r.status_code)
assert s.get(url+'/api/auth/session').json()['user']['id']
for path,body in [('creators',None),('creators/profile',{'name':'Example'}),('creators',None),('devices',None),('evidence',None),('arrival-id/profile',None),('gateway',None)]:
 r=s.request('POST' if body else 'GET',url+'/api/v1/'+path,json=body);print(path,r.status_code,r.text[:90]);assert r.ok
assert 'Example' in s.get(url+'/api/v1/creators').text
import time,hashlib
def send(path,**payload):
 r=s.post(url+'/api/v1/'+path,json=payload)
 assert r.ok,(path,r.status_code,r.text[:80])
 return r.json()['data']
device=send('devices',label='Test camera')['id']
key=send('devices/'+device+'/pair')['key']
send('devices/'+device+'/heartbeat',key=key)
clip=open('tests/test.webm','rb').read()
x=send('uploads/init',device=device,key=key,sequence=1,bytes=len(clip),capture=int(time.time()*1000),sha256=hashlib.sha256(clip).hexdigest())
path='uploads/'+x['id']
req=ur.Request(url+'/api/v1/'+path+'/bytes',method='PUT',headers={'Origin':url,'x-device':key,'x-ticket':x['ticket'],'Content-Type':'video/webm'},data=clip)
assert s.client.open(req).code==200
assert send(path+'/complete',key=key)['status']=='Verified'
assert x['id'] in s.get(url+'/api/v1/evidence').text
print("WebM upload, checksum and vault list passed")
media=send("evidence/"+x['id']+"/playback")['url']
assert s.client.open(url+media).read()==clip
print("Playback matches uploaded bytes")
