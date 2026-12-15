"""Only called by the local disposable PostgreSQL fixture."""
import time
def check_introductions(host,first,second,admin,url):
    def post(ctx,op,status=200,**args):
        response=ctx.request.post(url+'/api/v1/matchmaking',headers={'origin':url},data=dict(op=op,**args))
        assert response.status==status,(op,response.status)
        return response.json()
    assert host.request.post(url+'/api/v1/matchmaking',headers={'origin':'https://other.invalid'},data={'op':'read'}).status==403
    assert post(host,'read')['admin']==False
    assert post(admin,'read')['admin']==True
    page=host.new_page()
    page.set_default_timeout(20000)
    for path in ('/trust/creators','/dating'):
        assert page.goto(url+path,wait_until='domcontentloaded').ok
        page.locator('a[href="/matchmaking"]').first.wait_for()
    page.locator('a[href="/matchmaking"]').first.click()
    form=page.locator('form.kd-panel')
    form.wait_for()
    profile=dict(age=29,identity="Woman",city="Leeds",goal="Dating",interest="Music",seeking="Any adult",min=18,max=99,desired="Art",adult=True,consent=True)
    for name,value in profile.items():
        field=form.locator('[name="'+name+'"]')
        if isinstance(value,bool):field.check()
        elif isinstance(value,int):field.fill(str(value))
        else:field.select_option(value)
    form.get_by_role('button').click()
    page.get_by_text('My request · Pending',exact=True).wait_for()
    h=post(host,"read")["me"]["id"]
    post(host,"approve",403,host=h)
    post(first,"request",400,profile=dict(profile,adult=False))
    post(first,"request",400,profile=dict(profile,phone="forbidden"))
    f=post(first,"request",profile=dict(profile,identity="Man"))["me"]["id"]
    g=post(second,"request",profile=profile)["me"]["id"]
    desk=admin.new_page()
    assert desk.goto(url+'/admin',wait_until='domcontentloaded').ok
    desk.locator('a[href="/matchmaking"]').click()
    desk.get_by_text("Administrator review · 3 pending").wait_for()
    desk.get_by_role("button",name="Approve request").first.click()
    desk.get_by_text("Administrator review · 2 pending").wait_for()
    for uid in (f,g):post(admin,"approve",host=uid)
    for ctx in (first,second):
        result=post(ctx,'interest',host=h)
        assert not result["queue"] and "seeking" not in result['events'][0]['host']
        assert not result['events'][0]['applicants']
    page.get_by_role('button',name='Refresh requests').click()
    page.get_by_text('2 interested',exact=False).first.wait_for()
    for target in (f,g):post(host,"invite",host=h,target=target)
    start=int(time.time()*1000)+4000
    post(admin,"schedule",host=h,at=start)
    for ctx in (first,second,host):post(ctx,"rsvp",host=h)
    post(first,"open",403,host=h)
    time.sleep(max(0,(start+150)/1000-time.time()))
    post(admin,"open",host=h)
    for ctx in (first,second,host):post(ctx,"join",host=h)
    post(first,"speak",host=h,line="Hello everyone!")
    desk.reload(wait_until="domcontentloaded")
    desk.get_by_text("Hello everyone!",exact=False).first.wait_for()
    for width in (320,390,1366):
        for p in (desk,page):
            p.set_viewport_size({'width':width,'height':800})
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),(p.url,width)
    desk.get_by_role("button",name="Finish meeting").click()
    desk.get_by_text("Finished",exact=False).first.wait_for()
    page.reload(wait_until="domcontentloaded")
    page.on("dialog",lambda d:d.accept())
    page.get_by_role("button",name="Choose Guest "+f[:6]).click()
    page.get_by_text("Waiting for your chosen guest",exact=False).wait_for()
    post(second,"confirm",409,host=h)
    post(first,"confirm",host=h)
    assert post(host,'read')['events'][0]['session']['confirmed']
    other=post(second,'read')['events'][0]['session']
    assert 'choice' not in other and not other['confirmed']
    post(first,"report",host=h,target=h)
    assert post(admin,"read")["log"][0]["action"]=="report"
    for ctx in (host,first,second):assert post(ctx,'withdraw')["me"] is None
    desk.close()
    page.close()
    print("MFA admin, consent, member requests, two guests, moderated session, private choice, reporting and withdrawal passed.")
