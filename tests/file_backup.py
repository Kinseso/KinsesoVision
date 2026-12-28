"""Disposable account and synthetic videos only. Exercise the actual Vault and downloads."""
from pathlib import Path
import base64, hashlib, os, subprocess, tempfile, zipfile, json

def check_file_backup(url,owner,other,post,get):
 assert url=='http://localhost:3456'
 def data(r):
  assert r.ok,(r.status,r.text()[:120])
  return r.json()['data']
 def records():return data(get(owner,'evidence'))
 output=os.environ.get('BACKUP_TEST_OUTPUT')
 page=owner.new_page()
 page.set_default_timeout(20000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)[:95]))
 # Isolate the picker permission surface. Polling, file hashing, retries and
 # all storage and verification use the real browser, local app and database.
 page.add_init_script("""window.samples=[];window.showDirectoryPicker=async()=>({
   async *values(){for(const file of window.samples) yield {kind:'file',getFile:async()=>file}}
 })""")
 assert page.goto(url+'/trust/app/evidence#import',wait_until='networkidle').ok
 card=page.locator('#import')
 consent=card.get_by_role("checkbox")
 choose=card.get_by_role("button",name="Back up selected videos")
 start=card.get_by_role("button",name="Choose folder and start")
 assert start.is_disabled()
 with tempfile.TemporaryDirectory() as tmp:
  avi=Path(tmp)/'trial.avi'
  subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=800x450:rate=24','-vcodec','mjpeg','-q:v','4','-t','7','-threads','1',str(avi)],check=True)
  video=avi.read_bytes()
  assert 4000000<len(video)<8000000
  fingerprint=hashlib.sha256(video).hexdigest()
  # Exercise the local review and the explicit transition to the normal Vault selection.
  review=card.locator("#camera-check")
  review.locator(":scope > summary").click()
  review.get_by_label("Review camera exports").set_input_files(str(avi))
  review.get_by_text(fingerprint,exact=True).wait_for()
  review.get_by_label("Video frame").wait_for()
  assert not records()
  consent.check()
  review.get_by_role("button",name="Queue checked files for backup").click()
  assert not consent.is_checked()
  assert card.get_by_role("combobox",name="Source",exact=True).input_value()=="Memory card"
  review.locator(":scope > summary").click()
  card.get_by_role("combobox",name="Source",exact=True).select_option(label="Memory card")
  print("PASS local AVI review, queue without upload, fresh consent required")

  assert choose.is_disabled() and not records()
  consent.check()
  for width in [320,390,1366]:
   page.set_viewport_size(dict(width=width,height=900))
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   if output:card.screenshot(path=str(Path(output)/('vault-'+str(width)+'.png')))
  # Cut just the second part once. A retry must resume the first upload.
  seen=[]
  def interrupt(route):
   seen.append(route.request.url.split('part=')[-1])
   if seen==['0','1']:route.abort()
   else:route.continue_()
  page.route('**/imports/*/bytes?part=*',interrupt)
  choose.click()
  card.get_by_text('1 verified · 0 skipped').wait_for()
  assert seen==['0','1','1'],seen
  assert len(records())==1
  item=records()[0]
  assert item['sha256']==fingerprint and item['ext']=='avi'
  prefix='evidence/'+item['id']
  assert get(other,prefix).status==404
  assert post(other,prefix+'/playback',{}).status==404
  assert not data(get(owner,'devices'))
  panel=page.locator('#clip-'+item['id'])
  with page.expect_download() as f:panel.get_by_role('button',name='Download original').click()
  assert f.value.suggested_filename.endswith('.avi') and f.value.path().read_bytes()==video
  with page.expect_download() as z:panel.get_by_role('button',name='Export evidence ZIP').click()
  with zipfile.ZipFile(z.value.path()) as pack:
   assert pack.read('original.avi')==video
   assert json.loads(pack.read('manifest.json'))['source']=='Memory card'
  case=data(post(owner,'incidents',dict(title='Test card',clip=item['id'])))
  report=data(post(owner,'incidents/'+case['id']+'/retention',dict(action='check',rev=case['rev'])))
  assert report['complete'] and report['rows'][0]['sha256']==fingerprint
  print('PASS AVI',len(video),'bytes, consent, retry, original download, archive, account isolation and case check')
  start.click()
  def add_sample(filename):
   page.evaluate("""data=>window.samples.push(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],"new.webm",{lastModified:Date.now()}))""",base64.b64encode(Path(filename).read_bytes()).decode())
  add_sample('tests/test.webm')
  card.get_by_text('1 settling',exact=False).wait_for(timeout=20000)
  assert len(records())==1
  card.get_by_text('Watching folder · 1 verified',exact=False).wait_for(timeout=30000)
  assert len(records())==2
  clip=next(c for c in records() if c['ext']=='webm')
  assert clip['source']=='Watched folder'
  if output:card.screenshot(path=str(Path(output)/'watch.png'))
  card.get_by_role("button",name="Stop watching").click()
  assert start.is_enabled()
  card.locator('input[type=file]').set_input_files('tests/test.webm')
  choose.click()
  card.get_by_text('Already verified',exact=False).wait_for()
  assert len(records())==2
  print('PASS automatic folder polling, stable files, stop control and duplicate prevention')
  panel.get_by_label('Label camera view').select_option('Left')
  panel.locator('strong').filter(has_text='Left').first.wait_for()
  library=page.locator('#library')
  library.get_by_role('combobox',name='Camera view').select_option('Left')
  assert page.locator('section[id^=clip-]').count()==1
  library.get_by_role("button",name="Clear filters").click()
  panel.get_by_role('button',name='Select clip',exact=True).click()
  page.locator('#clip-'+clip['id']).get_by_role('button',name='Select clip',exact=True).click()
  library.get_by_role('button',name='Compare two views').click()
  library.locator('video').first.wait_for()
  assert library.locator('video').count()==1
  library.get_by_text("Silent preview",exact=False).wait_for()
  assert library.locator('img').first.evaluate("(img)=>img.decode().then(()=>img.naturalWidth)") == 800
  library.get_by_role('button',name='Next frame').click()
  library.get_by_text('Frame 2 of 168',exact=False).wait_for()
  library.get_by_role('button',name='Play both from start').click()
  library.get_by_role('button',name='Pause preview').wait_for()
  library.get_by_role('button',name='Pause both').click()
  for width in [390,1366]:
   page.set_viewport_size(dict(width=width,height=900))
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   if output:library.screenshot(path=str(Path(output)/('library-'+str(width)+'.png')))
  library.get_by_label("New incident title").fill("Multi-view test")
  library.get_by_role("button",name="Create case with selected clips").click()
  link=library.get_by_role("link",name="Open new case",exact=False)
  link.wait_for()
  cid=link.get_attribute('href').split('#case-')[-1]
  multi=data(get(owner,'incidents/'+cid))
  assert multi['recording']['view']=='Left' and multi['context'][0]['id']==clip['id']
  assert multi['recording']['timeSource']=='File modified'
  # Add a second folder after the watch starts, using the same filename and clock.
  clips=[]
  for view in ('Left','Right'):
   sample=Path(tmp)/(view+'.webm')
   subprocess.run(['ffmpeg','-v','error','-i','tests/test.webm','-c','copy','-metadata','title='+view,str(sample)],check=True)
   clips.append(sample.read_bytes())
  page.evaluate("""clips=>{
    const folder=(name,items)=>({kind:'directory',name,async *values(){yield* items}})
    window.views=clips.map((s,i)=>folder(i?'Right':'Left',[{kind:'file',getFile:async()=>
      new File([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],"same.webm",{lastModified:1765700000000})}]))
    window.folders=window.views.slice(0,1)
    window.showDirectoryPicker=async()=>folder('Sample',[folder('DCIM',window.folders)])
  }""",[base64.b64encode(v).decode() for v in clips])
  scope=card.get_by_label("Folders to watch")
  assert scope.input_value()=='single'
  scope.select_option('nested')
  start.click()
  card.get_by_text("2 subfolders checked",exact=False).wait_for()
  assert scope.is_disabled()
  page.evaluate("window.folders.push(window.views[1])")
  card.get_by_text("Watching folder · 2 verified",exact=False).wait_for(timeout=50000)
  for side in ['Left','Right']:
   card.get_by_text("DCIM/"+side+"/same.webm",exact=True).wait_for()
  if output:card.screenshot(path=str(Path(output)/'nested.png'))
  card.get_by_role("button",name="Stop watching").click()
  assert scope.input_value()=='single' and start.is_enabled()
  rows=records()
  assert len(rows)==4 and {hashlib.sha256(v).hexdigest() for v in clips}.issubset({v['sha256'] for v in rows})
  assert "DCIM/" not in json.dumps(rows)
  print('PASS nested watch, same filename across cameras, new subfolder, reset and local-only paths')
  link.click()
  page.get_by_role('button',name='Review clip',exact=True).click()
  page.get_by_text("Silent preview",exact=False).wait_for()
  page.get_by_role("button",name="Pause preview").click()
  page.get_by_role("button",name="Next frame").click()
  page.get_by_role("button",name="Mark this moment").click()
  page.get_by_text("Add a short note below.",exact=False).wait_for()
  page.get_by_role("button",name="Save notes",exact=True).click()
  page.get_by_text("Review saved",exact=False).wait_for()
  with page.expect_download() as z:
   page.get_by_role("button",name="Download case and all clips").click()
  with zipfile.ZipFile(z.value.path()) as pack:
   assert pack.read(next(n for n in pack.namelist() if n.endswith('.avi')))==video
   assert pack.read(next(n for n in pack.namelist() if n.endswith('.webm')))==Path('tests/test.webm').read_bytes()
  with zipfile.ZipFile(z.value.path()) as pack:
   assert len(json.loads(pack.read('case.json'))['moments'])==1
  page.goto(url+"/recording-check",wait_until="networkidle")
  page.locator("input[type=text]").first.fill(hashlib.sha256(z.value.path().read_bytes()).hexdigest())
  page.locator("input[type=file]").first.set_input_files(str(z.value.path()))
  timeline=page.locator("#timeline")
  timeline.get_by_role("button",name="Main",exact=False).first.click()
  timeline.get_by_text("Silent preview",exact=False).wait_for()
  assert not errors,errors
  print('PASS camera label, filters, comparison, mixed-format incident and export')
 # Capture, back up and recover a disposable original using only the web interface.
 page.goto(url+"/trust/app/evidence#import",wait_until="networkidle")
 card.get_by_role("button",name="Record here with Kinseso").click()
 desk=card.locator("#camera")
 consent=card.get_by_label("I have permission to back up",exact=False)
 consent.check()
 startn=len(records())
 desk.get_by_label("Clip length").select_option("4")
 desk.get_by_label("I have permission to capture",exact=False).check()
 desk.get_by_role("button",name="Open camera").click()
 desk.get_by_role("button",name="Record 4 seconds").click()
 desk.get_by_role("button",name="Queue original for my Vault").wait_for()
 digest=desk.locator("code").inner_text()
 with page.expect_download() as captured:desk.get_by_role("button",name="Save original video").click()
 data0=captured.value.path().read_bytes()
 assert hashlib.sha256(data0).hexdigest()==digest
 desk.get_by_role("button",name="Queue original for my Vault").click()
 assert len(records())==startn and choose.is_disabled() and not consent.is_checked()
 assert card.get_by_role("combobox",name="Source",exact=True).input_value()=="Phone or computer"
 consent.check()
 choose.click()
 card.get_by_text("1 verified · 0 skipped").wait_for()
 saved=[i for i in records() if i.get("sha256")==digest]
 assert len(saved)==1
 recovered=saved[0]
 assert get(other,"evidence/"+recovered["id"]).status==404
 with page.expect_download() as recoveredfile:page.locator("#clip-"+recovered["id"]).get_by_role("button",name="Download original").click()
 assert recoveredfile.value.path().read_bytes()==data0
 assert not errors,errors
 print("PASS Kinseso capture to Vault, revocation of earlier consent, fresh consent, one verified original, cross-account denial, identical download",len(data0))
 page.close()
