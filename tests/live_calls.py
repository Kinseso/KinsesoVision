"""Disposable local accounts and Chromium fake media. Optional authenticated loopback TURN over TCP. No external invitations."""
def check_calls(url,host,guest,viewer):
    def send(ctx,path,body):
        r=ctx.request.post(url+'/api/v1/creators/'+path,headers={'origin':url},data=body)
        assert r.ok,(r.status,path)
        return r.json()['data']
    import os
    relay=os.getenv("LOCAL_RTC_TEST_PASSWORD")
    servers=[{"urls":"turn:127.0.0.1:34871?transport=tcp","username":"fixture","credential":relay}] if relay else []
    accounts=[host,guest,viewer]
    ids=[]
    pages=[]
    errors=[]
    for ctx,name in zip(accounts,['HostQA','GuestQA','ViewerQA']):
        send(ctx,"profile",{'name':name})
        ids.append(ctx.request.get(url+'/api/v1/creators').json()['data']['profile']['id'])
        ctx.route("**/api/v1/rtc",lambda route:route.fulfill(json={"iceServers":servers}))
        ctx.add_init_script("""window.captures=[];window.pcs=[];
          const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          navigator.mediaDevices.getUserMedia=async options=>{
            const s=await capture(options);window.captures.push(s);return s
          };
          const Peer=window.RTCPeerConnection;
          window.RTCPeerConnection=class extends Peer {
            get localDescription(){
              const desc=super.localDescription;
              return window.noCandidates && desc ? {type:desc.type,sdp:desc.sdp.replace(/^a=candidate:.*$/gm,'')} : desc
            }
            constructor(config){
              super(config)
              window.pcs.push(this)
            }
          };
        """)
    for i in (1,2):
        send(host,'friends',dict(action='send',peer=ids[i]))
        send(accounts[i],'friends',dict(action='accept',peer=ids[0]))
    for ctx in accounts:
        p=ctx.new_page()
        p.set_default_timeout(24000)
        p.on('pageerror',lambda e:errors.append(type(e).__name__))
        p.goto(url+'/trust/creators?view=live',wait_until="domcontentloaded")
        p.locator('#call-panel').wait_for()
        pages.append(p)
    h,g,v=pages
    def panel(p):return p.locator('#call-panel')
    def click(p,name):panel(p).get_by_role('button',name=name,exact=True).click()
    def label(p,name):panel(p).get_by_text(name,exact=False).first.wait_for()
    def released(p):p.wait_for_function("captures.every(s=>s.getTracks().every(t=>t.readyState==='ended'))")
    def media(p):
        p.wait_for_function("""()=>{const r=document.querySelector('#call-panel video:last-of-type');return r.srcObject && r.videoWidth>0 && r.currentTime>0 && r.srcObject.getAudioTracks().length===1}""")
    def dump():
        for i,p in enumerate(pages):
            print(i,panel(p).inner_text()[-360:],p.evaluate("""()=>[captures.length,pcs.map(pc=>[pc.connectionState,pc.signalingState,pc.iceGatheringState,pc.localDescription?.sdp.split("a=candidate").length,pc.remoteDescription?.sdp.split("a=candidate").length]),Array.from(document.querySelectorAll('#call-panel video'),x=>[x.videoWidth,x.videoHeight,!!x.srcObject])]"""))
    try:
        label(h,"Call a friend")
        assert not panel(h).get_by_text("Start private broadcast").count()
        click(h,"Go live with friends")
        h.set_viewport_size(dict(width=1366,height=850))
        option="Require a relay for this device"
        panel(h).get_by_label(option).check()
        h.route("**/api/v1/rtc",lambda route:route.fulfill(json={"iceServers":[]}),times=1)
        click(h,'GuestQA');click(h,'Start private broadcast')
        label(h,'Relay unavailable. No direct connection attempted.')
        assert h.evaluate("captures.length===0 && pcs.length===0")
        click(h,'✓ GuestQA')
        print('Missing relay stopped before capture or connection')
        for p in pages:
            panel(p).get_by_label(option).set_checked(bool(relay))
        h.evaluate("window.noCandidates=true")
        click(h,'GuestQA');click(h,'Start private broadcast')
        label(h,'No media route available');released(h)
        h.evaluate("window.noCandidates=false")
        click(h,'✓ GuestQA')
        print('No route warning and device release passed')
        click(h,'GuestQA');click(h,'ViewerQA');click(h,'Start private broadcast')
        click(g,'Watch');click(v,'Watch')
        label(h,'Connected · 2')
        media(g);media(v)
        if relay:
            label(h,"2 relayed · 0 direct · 0 unknown")
            for endpoint in [g,v]:
                label(endpoint,"1 relayed · 0 direct · 0 unknown")
                assert endpoint.evaluate("pcs.every(pc=>pc.getConfiguration().iceTransportPolicy==='relay')")
                assert endpoint.evaluate("""async()=>{
                    for(const pc of pcs){
                        if(pc.connectionState!=='connected')continue
                        const stats=await pc.getStats()
                        for(const row of stats.values()){
                            if(row.type!=='transport'||!row.selectedCandidatePairId)continue
                            const pair=stats.get(row.selectedCandidatePairId)
                            const candidate=stats.get(pair.localCandidateId)
                            if(candidate?.candidateType==='relay'&&candidate.relayProtocol==='tcp')return true
                        }
                    }
                    return false
                }""")
            print("Both viewers negotiated a verified loopback TURN relay over TCP")
        assert all(p.evaluate("captures.length===0") for p in [g,v])
        click(g,'Request to join live')
        click(h,'Approve guest')
        label(g,"The host approved")
        assert g.evaluate("captures.length===0")
        click(g,'Join with camera and microphone')
        label(h,'Live guest')
        media(h)
        v.wait_for_function("""()=>{const x=document.querySelector('#call-panel video:last-of-type');return x.videoWidth===640 && x.videoHeight===360 && x.currentTime>0}""")
        assert h.evaluate("pcs.some(pc=>pc.getSenders().some(s=>s.track?.kind==='audio'&&!captures.some(c=>c.getTracks().includes(s.track))))")
        print('Two viewers, no early capture, host approval, guest camera, split video and mixed audio track passed')
        click(v,'Request to join live');click(h,'Decline guest')
        label(v,'Watching only')
        assert v.evaluate("captures.length===0")
        media(h)
        assert v.evaluate("document.querySelector('#call-panel video:last-of-type').videoHeight===360")
        click(g,'Mute');assert g.evaluate("!captures[0].getAudioTracks()[0].enabled")
        click(g,'Camera off');assert g.evaluate("!captures[0].getVideoTracks()[0].enabled")
        click(h,'Remove from stage')
        released(g)
        label(g,'Watching only')
        v.wait_for_function("document.querySelector('#call-panel video:last-of-type').videoHeight!==360")
        assert v.evaluate("captures.length===0")
        for p in pages:
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        for viewer in [g,v]:label(viewer,"Leave broadcast")
        click(h,'End broadcast')
        for p in pages:
            released(p)
            label(p,"Call a friend")
        print('Mute, camera off, removal, declined request, host feed restoration and shutdown passed')
        captures=g.evaluate("captures.length")
        g.evaluate("window.scrollTo(0,document.body.scrollHeight)")
        click(h,"Voice call GuestQA")
        label(g,"Incoming voice call from HostQA")
        assert panel(g).get_by_role("alert").bounding_box()["y"]<844
        click(g,"Decline")
        label(h,"Call a friend")
        released(h)
        assert g.evaluate("captures.length")==captures
        print("Decline from a scrolled phone view without capture passed")
        for mode in ['audio','video']:
            kind="Voice" if mode=="audio" else "Video"
            captures=g.evaluate("captures.length")
            click(h,kind+" call GuestQA")
            label(h,"Waiting for an answer")
            label(g,"Incoming "+kind.lower()+" call from HostQA")
            assert g.evaluate("captures.length")==captures
            assert panel(g).get_by_role("button",name=kind+" call HostQA").is_disabled()
            click(g,'Answer')
            label(h,'Connected · 1');label(g,'Connected · 1')
            for p in (h,g):
                if relay:label(p,"1 relayed · 0 direct · 0 unknown")
                assert p.evaluate("captures.at(-1).getVideoTracks().length")==int(mode=='video')
                p.wait_for_function("document.querySelector('#call-panel video:last-of-type').srcObject?.getAudioTracks().some(t=>!t.muted)")
                if mode=='video':media(p)
                p.evaluate("window.scrollTo({top: document.body.scrollHeight,behavior: 'instant'})")
                button=panel(p).get_by_role("button",name="End call",exact=True)
                assert button.evaluate("""el=>{
                    const r=el.getBoundingClientRect()
                    return getComputedStyle(el).position==="fixed" && r.height>=44 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
                      el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
                }""")
            ending_device=h if mode=="video" else g
            click(ending_device,"End call")
            label(ending_device,"Call ended.")
            for p in (g,h):
                released(p)
                label(p,"Call a friend")
            print(mode,"one-to-one connection and hangup passed")
        assert not errors,errors
    except Exception:
        dump()
        raise
    finally:
        for p in pages:p.close()
