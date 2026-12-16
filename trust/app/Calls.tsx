"use client"
import {useState,useRef,useEffect} from "react"
import {PhoneOff} from "lucide-react"
import {mediaRoute,relayAvailable} from "../lib/media-route"
import {useEffectEvent} from "./event"
import {linkHealth} from "../lib/link-health"
import {stageMix} from "./stageMix"
import {api} from "./site"
type Friend={id:string;name:string;accepted:number}
type Invite={id:string;host:string;mode:string}
const signal=(action:string,params:object={})=>api("creators/calls",{action,...params})
class NetworkUnavailable extends Error {}
async function gather(pc:RTCPeerConnection,s:RTCSessionDescriptionInit){
 await pc.setLocalDescription(s)
 if(pc.iceGatheringState!=="complete")await new Promise<void>(resolve=>{
  const timer=setTimeout(resolve,4000)
  pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==="complete"){clearTimeout(timer);resolve()}}
 })
 const sdp=pc.localDescription?.sdp
 if(!sdp||!/^a=candidate:/m.test(sdp))throw new NetworkUnavailable()
 return sdp
}
export default function Calls({friends}:{friends:Friend[]}){
 const [inbox,receive]=useState<Invite[]>([]),[selected,pick]=useState<string[]>([]),[mode,choose]=useState("video"),[active,set]=useState(""),[note,say]=useState(""),[count,show]=useState(0)
 const local=useRef<HTMLVideoElement>(null),remote=useRef<HTMLVideoElement>(null),media=useRef<MediaStream|null>(null)
 const waiting=useRef(new Map<string,number>())
 const [privateRoute,requireRelay]=useState(false),[route,reportRoute]=useState("")
 const [phase,setPhase]=useState("")
 const occupied=useRef(false)
 const [interrupted,interrupt]=useState(false)
 const peers=useRef(new Map<string,RTCPeerConnection>()),generation=useRef(0)
 const [muted,mute]=useState(false),[off,disable]=useState(false),[blocked,block]=useState(false)
 const [seats,renderSeats]=useState<Record<string,string>>({}),[pending,wait]=useState(false)
 const [names,setNames]=useState(new Map<string,string>())
 const [onStage,setOnStage]=useState(false)
 const guestId=useRef(""),watching=useRef("")
 const stage=useRef<Record<string,string>>({}),busy=useRef(false)
 const mixer=useRef<ReturnType<typeof stageMix>|null>(null),audio=useRef<AudioContext|null>(null)
 function releaseStage(){
  const id=guestId.current
  guestId.current="";setOnStage(false)
  if(!id)return
  if(watching.current){
   media.current?.getTracks().forEach(t=>t.stop());media.current=null
   if(local.current)local.current.srcObject=null
   mute(false);disable(false)
  }else{
   mixer.current?.stop();mixer.current=null
   if(remote.current)remote.current.srcObject=null
   peers.current.forEach((pc,key)=>{
    if(key!==id)for(const sender of pc.getSenders()){
     const original=media.current?.getTracks().find(t=>t.kind===sender.track?.kind)
     if(original)void sender.replaceTrack(original).catch(()=>close(key))
    }
   })
  }
 }
 function status(id:string,value:string){
  if(!peers.current.has(id))return
  if(value!=="live"&&guestId.current===id)releaseStage()
  stage.current={...stage.current,[id]:value};renderSeats({...stage.current})
 }
 async function relay(id:string,pc:RTCPeerConnection){
  if(guestId.current||!remote.current||!local.current||!media.current)return
  const tracks=pc.getReceivers().map(r=>r.track)
  if(!tracks.some(t=>t.kind==="video")||!tracks.some(t=>t.kind==="audio"))return
  const other=new MediaStream(tracks)
  guestId.current=id;setOnStage(true)
  remote.current.srcObject=other
  void remote.current.play().catch(()=>say("Press play to hear your guest."))
  try{
   if(!audio.current)throw Error()
   const mix=stageMix(local.current,remote.current,media.current,other,audio.current)
   mixer.current=mix
   await Promise.all([...peers.current].filter(([key])=>key!==id).flatMap(([,viewer])=>viewer.getSenders().map(sender=>{
    const track=mix.stream.getTracks().find(t=>t.kind===sender.track?.kind)
    if(!track)throw Error()
    return sender.replaceTrack(track)
   })))
  }catch{
   if(guestId.current===id){
    status(id,"closed")
    void signal("dismiss",{id}).catch(()=>close(id))
    say("Could not share the guest feed. Guest removed.")
   }
  }
 }
 async function seatAction(id:string,action:string){
  const pc=peers.current.get(id)
  if(!pc||busy.current)return
  const epoch=generation.current
  let stream:MediaStream|undefined
  busy.current=true;wait(true)
  try{
   if(action==="approve"){
    if(!document.createElement("canvas").captureStream)throw Error()
    audio.current??=new AudioContext()
    await audio.current.resume()
   }
   if(action==="publish"){
    stream=await navigator.mediaDevices.getUserMedia({audio:true,video:true})
    if(epoch!==generation.current||stage.current[id]!=="approved")return
   }
   if(action==="dismiss"&&guestId.current===id){releaseStage();renderSeats({...stage.current})}
   if(epoch!==generation.current||!peers.current.has(id))return
   const result=await signal(action,{id})
   if(epoch!==generation.current||!peers.current.has(id))return
   status(id,result.stage)
   if(stream){
    guestId.current=id;setOnStage(true)
    media.current=stream
    if(local.current)local.current.srcObject=stream
    await Promise.all(stream.getTracks().map(track=>{
     const trans=pc.getTransceivers().find(t=>t.receiver.track.kind===track.kind)
     if(!trans||trans.currentDirection!=="sendrecv")throw Error()
     return trans.sender.replaceTrack(track)
    }))
    stream=undefined
   }
  }catch{
   if(epoch===generation.current){
    if(action==="publish"||action==="dismiss"){
     status(id,"closed");void signal("dismiss",{id}).catch(()=>close(id))
    }
    say("Guest action unavailable. Check permission, connection and invitation status.")
   }
  }finally{
   stream?.getTracks().forEach(t=>t.stop())
   if(epoch===generation.current){busy.current=false;wait(false)}
  }
 }
 function close(id:string){
   if(id===guestId.current)releaseStage()
   waiting.current.delete(id)
   setNames(old=>{const next=new Map(old);next.delete(id);return next})
   delete stage.current[id];renderSeats({...stage.current})
   const pc=peers.current.get(id);peers.current.delete(id);pc?.close()
   void signal("leave",{id}).catch(()=>{})
 }
 function end(){
   occupied.current=false;setPhase("");interrupt(false);reportRoute("")
   generation.current++
   releaseStage();watching.current="";busy.current=false;wait(false)
   if(audio.current)void audio.current.close().catch(()=>{})
   audio.current=null
   stage.current={};renderSeats({});receive([])
   peers.current.forEach((_,id)=>close(id))
   media.current?.getTracks().forEach(t=>t.stop());media.current=null
   if(local.current)local.current.srcObject=null
   if(remote.current)remote.current.srcObject=null
   set("");show(0);mute(false);disable(false)
 }
 const onClose=useEffectEvent(close),onEnd=useEffectEvent(end)
 const onStatus=useEffectEvent(status),onRelay=useEffectEvent(relay)
 useEffect(()=>{
   let alive=true,running=false
   async function poll(){
    if(!alive||running)return
    running=true
    try{
     if(!occupied.current&&!document.hidden){
       const epoch=generation.current
       const rows=await signal("list");if(alive&&epoch===generation.current){receive(rows);block(false)}
     }
     let recovering=false
     for(const [id,pc] of [...peers.current]){
       let expired=false
       try{
        const before=stage.current[id]
        const c=await signal("check",{id})
        if(!alive||peers.current.get(id)!==pc)continue
        if(c.answer&&!pc.remoteDescription){
         await pc.setRemoteDescription({type:"answer",sdp:c.answer})
         if(!alive||peers.current.get(id)!==pc)continue
         setPhase("Connecting media…")
        }
        if(c.stage&&!busy.current&&before===stage.current[id]){
         onStatus(id,c.stage)
         if(!watching.current&&c.stage==="live"&&pc.connectionState==="connected")await onRelay(id,pc)
        }
        const health=linkHealth(pc.connectionState,!!pc.remoteDescription,waiting.current.get(id),Date.now())
        if(health.expired){expired=true;onClose(id)}
        else if(health.since!==undefined){
         waiting.current.set(id,health.since)
         if(health.interrupted)recovering=true
        }else waiting.current.delete(id)
       }catch{if(!alive||peers.current.get(id)!==pc)continue;onClose(id)}
       if(alive&&!peers.current.size){onEnd();say(expired?"Media connection failed. Try a different network and invite again.":"Call ended or connection lost.")}
     }
     if(alive)interrupt(recovering&&peers.current.size>0)
     if(alive){
       const connected=[...peers.current.values()].filter(p=>p.connectionState==="connected")
       show(connected.length)
       const token=generation.current
       if(!connected.length)reportRoute("")
       else void Promise.all(connected.map(mediaRoute)).then(routes=>{
         if(!alive||generation.current!==token||connected.some(pc=>pc.connectionState!=="connected"))return
         const relayed=routes.filter(r=>r==="relay").length
         const direct=routes.filter(r=>r==="direct").length
         reportRoute("Media paths · "+relayed+" relayed · "+direct+" direct · "+(routes.length-relayed-direct)+" unknown")
       })
     }
    }catch{if(alive)block(true)}finally{running=false}
   }
   void poll();const interval=setInterval(poll,3000)
   window.addEventListener("pagehide",onEnd)
   return ()=>{alive=false;clearInterval(interval);window.removeEventListener("pagehide",onEnd);onEnd()}
 },[])
 async function start(invite?:Invite,direct?:{peer:string;kind:"audio"|"video"}){
  if(occupied.current)return
  occupied.current=true
  setPhase("Checking connection…")
  receive([])
  document.getElementById("call-panel")?.scrollIntoView()
  block(false)
  const kind=invite?.mode||direct?.kind||mode,watch=!!invite&&kind==="broadcast"
  const epoch=++generation.current
  watching.current=watch?invite!.id:""
  set(watch?"Watching":kind);say("")
  try{
   const config=await fetch("/api/v1/rtc",{method:"POST",cache:"no-store",signal:AbortSignal.timeout(8000)})
   if(!config.ok)throw Error()
   const {iceServers}=await config.json()
   if(generation.current!==epoch)return
   const available=relayAvailable(iceServers)
   if(privateRoute&&!available){
     end();say("Relay unavailable. No direct connection attempted. Try again later.");return
   }
   say(privateRoute?"Relay only":available?"Relay available":"Direct connection only. Restrictive networks may block this call.")
   if(!watch){
    setPhase(kind==="audio"?"Waiting for microphone…":"Waiting for camera and microphone…")
    const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:kind!=="audio"})
    if(epoch!==generation.current){stream.getTracks().forEach(t=>t.stop());return}
    media.current=stream;if(local.current)local.current.srcObject=stream
   }
   setPhase(invite?"Answering…":"Preparing invitation…")
   for(const peer of invite?[invite.host]:direct?[direct.peer]:selected){
    if(generation.current!==epoch)return
    const pc=new RTCPeerConnection({iceServers,iceTransportPolicy:privateRoute?"relay":"all"})
    try{
     pc.ontrack=e=>{
      if(remote.current&&epoch===generation.current&&(kind!=="broadcast"||watch)&&e.streams[0])remote.current.srcObject=e.streams[0]
     }
     media.current?.getTracks().forEach(track=>{
       if(kind==="broadcast")pc.addTransceiver(track,{direction:"sendrecv",streams:[media.current!]})
       else pc.addTrack(track,media.current!)
     })
     let id:string
     if(invite){
       id=invite.id
       const c=await signal("check",{id})
       await pc.setRemoteDescription({type:"offer",sdp:c.offer})
       // Negotiate a silent return path. No local tracks are attached until the viewer confirms.
       if(watch&&c.stage)for(const t of pc.getTransceivers())t.direction="sendrecv"
       const answer=await gather(pc,await pc.createAnswer())
       if(epoch!==generation.current){pc.close();return}
       await signal("answer",{id,answer})
     }else{
       const offer=await gather(pc,await pc.createOffer())
       if(epoch!==generation.current){pc.close();return}
       id=(await signal("invite",{offer,mode:kind,peer,allowGuest:kind==="broadcast"})).id
     }
     if(epoch!==generation.current){pc.close();void signal("leave",{id}).catch(()=>{});return}
     peers.current.set(id,pc)
     setPhase(invite?"Connecting media…":kind==="broadcast"?"Waiting for viewers…":"Calling "+(friends.find(f=>f.id===peer)?.name||"friend")+" · Waiting for an answer (up to 90 seconds)")
     setNames(old=>new Map(old).set(id,friends.find(f=>f.id===peer)?.name||"Friend"))
    }catch(err){pc.close();throw err}
   }
  }catch(error){if(epoch===generation.current){end();say(error instanceof Error&&error.message==="Incoming call pending"?"Your friend is already calling. Wait for the invitation and select Answer.":error instanceof NetworkUnavailable?"No media route available. Try another network or ask the administrator to check the relay.":"Could not connect. Check permissions, invitation and network.")}}
 }
 const people=friends.filter(f=>f.accepted)
 useEffect(()=>{
   if(new URLSearchParams(location.search).get("view")!=="live")return
   const frame=requestAnimationFrame(()=>{document.getElementById("call-panel")?.scrollIntoView()})
   return ()=>cancelAnimationFrame(frame)
 },[])
 return <section className="panel" id="call-panel" data-occupied={!!active||inbox.length>0} style={{scrollMarginTop:120}}>
 <h3>Calls and private broadcasts</h3>
 <p>Keep Social Hub open to receive calls. Only the caller starts a call. The other friend selects Answer. Watching does not share your camera or microphone. You can request one guest spot per invitation. Requests and approvals expire after 90 seconds.</p>
 <p>Starting or answering uses Cloudflare for network discovery. Direct connections can reveal network addresses to invited friends. Use trusted contacts on a compatible network. Invitations expire in 90 seconds. Sessions last up to 30 minutes. No replay.</p>
 {active&&route&&<p role="status">{route}</p>}
 {!active&&<>
 <label><input type="checkbox" checked={privateRoute} onChange={e=>requireRelay(e.target.checked)}/> Require a relay for this device</label>
 <p>Prevents a direct media connection. If a relay is unavailable, the call will stop. This preference resets when you leave the page.</p>
 {inbox.some(i=>people.some(f=>f.id===i.host))&&
 <div role="alert" style={{position:"fixed",top:"12vh",left:"50%",transform:"translateX(-50%)",width:"min(92vw,430px)",maxHeight:"60vh",overflowY:"auto",background:"#10243c",color:"white",padding:16,border:"2px solid #60e4d9",borderRadius:16,zIndex:10000}}>
 {inbox.map(i=>{
   const host=people.find(f=>f.id===i.host)
   return host&&<div key={i.id}>
    <strong>{i.mode==="broadcast"?"Private broadcast":i.mode==="audio"?"Incoming voice call":"Incoming video call"} from {host.name}</strong>
    <div className="row"><button onClick={()=>start(i)}>{i.mode==="broadcast"?"Watch":"Answer"}</button>
    <button onClick={()=>{close(i.id);receive(inbox.filter(x=>x.id!==i.id))}}>Decline</button></div>
   </div>
 })}
 </div>}
 <h4>Call a friend</h4>
 {!people.length&&<p>Accept a friend request to invite someone.</p>}
 {people.map(f=>{
   const incoming=inbox.some(i=>i.host===f.id)
   return <div className="row" key={f.id}>
     <strong>{f.name}</strong>
     <button disabled={incoming} aria-label={"Voice call "+f.name} onClick={()=>start(undefined,{peer:f.id,kind:"audio"})}>Voice call</button>
     <button disabled={incoming} aria-label={"Video call "+f.name} onClick={()=>start(undefined,{peer:f.id,kind:"video"})}>Video call</button>
   </div>
 })}
 <hr/>
 <button type="button" aria-expanded={mode==="broadcast"} onClick={()=>{choose(mode==="broadcast"?"video":"broadcast");pick([])}}>{mode==="broadcast"?"Close broadcast setup":"Go live with friends"}</button>
 {mode==="broadcast"&&<>
 <p>Private live · Select up to three friends, then start. Viewers can ask to join on camera. Approve one guest at a time. Everyone invited can see and hear the guest.</p>
 <div className="row">{people.map(f=><button key={f.id} aria-pressed={selected.includes(f.id)} disabled={!selected.includes(f.id)&&selected.length>=3} onClick={()=>pick(selected.includes(f.id)?selected.filter(x=>x!==f.id):[...selected,f.id].slice(-3))}>{selected.includes(f.id)?"✓ ":""}{f.name}</button>)}</div>
 <button disabled={!selected.length||selected.some(id=>!people.some(f=>f.id===id))} onClick={()=>start()}>Start private broadcast</button></>}</>}
 <div className="row"><video aria-label="My camera" autoPlay muted playsInline hidden={!active||active==="Watching"&&!onStage||active==="audio"} ref={local} style={{width:200}}/>
 <video aria-label="Incoming live media" autoPlay controls playsInline hidden={!active||active==="broadcast"&&!onStage} ref={remote} style={{width:"min(100%,480px)"}}/></div>
 {active&&<div className="row"><strong role="status">{count?"Connected · "+count:phase} · {active}</strong>
 {(active!=="Watching"||!!onStage)&&<><button onClick={()=>{media.current?.getAudioTracks().forEach(t=>t.enabled=muted);mute(!muted)}}>{muted?"Unmute":"Mute"}</button>
 {active!=="audio"&&<button onClick={()=>{media.current?.getVideoTracks().forEach(t=>t.enabled=off);disable(!off)}}>{off?"Camera on":"Camera off"}</button>}</>}
 <button type="button" className="hang-up" onClick={()=>{end();say(active==="broadcast"?"Broadcast ended.":active==="Watching"?"You left the broadcast.":"Call ended.")}}>
   <PhoneOff aria-hidden="true" size={20}/>
   {active==="broadcast"?"End broadcast":active==="Watching"?"Leave broadcast":"End call"}
 </button></div>}
 <StageControls active={active} count={count} seats={seats} names={names} pending={pending} seatAction={seatAction}/>
 {interrupted&&<p role="status">Connection interrupted. Waiting up to 30 seconds for media to return.</p>}
 <output>{blocked?"Invitation service unavailable":note}</output>
 </section>
}

function StageControls({active,count,seats,names,pending,seatAction}:{
 active:string;count:number;seats:Record<string,string>;names:Map<string,string>
 pending:boolean;seatAction:(id:string,action:string)=>Promise<void>
}){
 return <>
 {active==="Watching"&&count>0&&Object.entries(seats).map(([id,value])=><div key={id} className="row">
  {value==="watching"&&<button disabled={pending} onClick={()=>seatAction(id,"request")}>Request to join live</button>}
  {value==="requested"&&<span role="status">Waiting for host approval</span>}
  {value==="approved"&&<><p>The host approved you. Joining shares your microphone and camera with the host and all invited viewers.</p>
   <button disabled={pending} onClick={()=>seatAction(id,"publish")}>Join with camera and microphone</button></>}
  {value==="live"&&<strong>On air · Visible to the private audience</strong>}
  {["requested","approved","live"].includes(value)&&<button disabled={pending} onClick={()=>seatAction(id,"dismiss")}>{value==="live"?"Leave the stage":"Cancel request"}</button>}
  {value==="closed"&&<span>Guest spot closed · Watching only</span>}
 </div>)}
 {active==="broadcast"&&Object.entries(seats).map(([id,value])=><div className="row" key={id}>
  <strong>{names.get(id)}</strong>
  {value==="requested"&&<><span>Wants to go live</span><button disabled={pending||Object.values(seats).some(s=>s==="approved"||s==="live")} onClick={()=>seatAction(id,"approve")}>Approve guest</button></>}
  {value==="approved"&&<span>Waiting for guest confirmation</span>}
  {value==="live"&&<span>Live guest</span>}
  {["requested","approved","live"].includes(value)?<button disabled={pending} onClick={()=>seatAction(id,"dismiss")}>{value==="live"?"Remove from stage":"Decline guest"}</button>:<span>Viewer</span>}
 </div>)}
 </>
}
