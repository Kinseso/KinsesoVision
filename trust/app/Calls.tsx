"use client"
import {useState,useRef,useEffect} from "react"
import {api} from "./site"
type Friend={id:string;name:string;accepted:number}
type Invite={id:string;host:string;mode:string}
const signal=(action:string,params:object={})=>api("creators/calls",{action,...params})
async function gather(pc:RTCPeerConnection,s:RTCSessionDescriptionInit){
 await pc.setLocalDescription(s)
 if(pc.iceGatheringState!=="complete")await new Promise<void>(resolve=>{
  const timer=setTimeout(resolve,4000)
  pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==="complete"){clearTimeout(timer);resolve()}}
 })
 return pc.localDescription!.sdp
}
export default function Calls({friends}:{friends:Friend[]}){
 const [inbox,receive]=useState<Invite[]>([]),[selected,pick]=useState<string[]>([]),[mode,choose]=useState("video"),[active,set]=useState(""),[note,say]=useState(""),[count,show]=useState(0)
 const local=useRef<HTMLVideoElement>(null),remote=useRef<HTMLVideoElement>(null),media=useRef<MediaStream|null>(null)
 const peers=useRef(new Map<string,RTCPeerConnection>()),generation=useRef(0)
 const [muted,mute]=useState(false),[off,disable]=useState(false),[blocked,block]=useState(false)
 function close(id:string){
   const pc=peers.current.get(id);peers.current.delete(id);pc?.close()
   void signal("leave",{id}).catch(()=>{})
 }
 function end(){
   generation.current++
   peers.current.forEach((_,id)=>close(id))
   media.current?.getTracks().forEach(t=>t.stop());media.current=null
   if(local.current)local.current.srcObject=null
   if(remote.current)remote.current.srcObject=null
   set("");show(0);mute(false);disable(false)
 }
 useEffect(()=>{
   let alive=true,running=false
   async function poll(){
    if(!alive||running)return
    running=true
    try{
     if(!media.current&&!peers.current.size&&!document.hidden){
       const rows=await signal("list");if(alive){receive(rows);block(false)}
     }
     for(const [id,pc] of [...peers.current]){
       try{
        const c=await signal("check",{id})
        if(!alive||!peers.current.has(id))continue
        if(c.answer&&!pc.remoteDescription)await pc.setRemoteDescription({type:"answer",sdp:c.answer})
        if(pc.connectionState==="failed"||pc.connectionState==="closed")close(id)
       }catch{close(id)}
       if(alive&&!peers.current.size){end();say("Call ended or connection lost.")}
     }
     if(alive)show([...peers.current.values()].filter(p=>p.connectionState==="connected").length)
    }catch{if(alive)block(true)}finally{running=false}
   }
   void poll();const interval=setInterval(poll,5000)
   window.addEventListener("pagehide",end)
   return ()=>{alive=false;clearInterval(interval);window.removeEventListener("pagehide",end);end()}
 },[])
 async function start(invite?:Invite){
  const kind=invite?.mode||mode,watch=!!invite&&kind==="broadcast"
  const epoch=++generation.current
  set(watch?"Watching":kind);say("")
  try{
   if(!watch){
    const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:kind!=="audio"})
    if(epoch!==generation.current){stream.getTracks().forEach(t=>t.stop());return}
    media.current=stream;if(local.current)local.current.srcObject=stream
   }
   const config=await fetch("/api/v1/rtc",{method:"POST",cache:"no-store"})
   if(!config.ok)throw Error()
   const {iceServers}=await config.json()
   if(generation.current!==epoch)return
   say(iceServers.length>1?"Relay available":"Direct connection only. Restrictive networks may block this call.")
   for(const peer of invite?[invite.host]:selected){
    if(generation.current!==epoch)return
    const pc=new RTCPeerConnection({iceServers})
    try{
     pc.ontrack=e=>{if(remote.current&&epoch===generation.current)remote.current.srcObject=e.streams[0]}
     media.current?.getTracks().forEach(track=>{
       if(kind==="broadcast")pc.addTransceiver(track,{direction:"sendonly",streams:[media.current!]})
       else pc.addTrack(track,media.current!)
     })
     let id:string
     if(invite){
       id=invite.id
       const c=await signal("check",{id})
       await pc.setRemoteDescription({type:"offer",sdp:c.offer})
       const answer=await gather(pc,await pc.createAnswer())
       if(epoch!==generation.current){pc.close();return}
       await signal("answer",{id,answer})
     }else{
       const offer=await gather(pc,await pc.createOffer())
       if(epoch!==generation.current){pc.close();return}
       id=(await signal("invite",{offer,mode:kind,peer})).id
     }
     if(epoch!==generation.current){pc.close();void signal("leave",{id}).catch(()=>{});return}
     peers.current.set(id,pc)
    }catch(err){pc.close();throw err}
   }
  }catch{if(epoch===generation.current){end();say("Could not connect. Check permissions, invitation and network.")}}
 }
 const people=friends.filter(f=>f.accepted)
 useEffect(()=>{if(new URLSearchParams(location.search).get("view")==="live")document.getElementById("call-panel")?.scrollIntoView()},[])
 return <section className="panel" id="call-panel" data-occupied={!!active||inbox.length>0} style={{scrollMarginTop:120}}>
 <h3>Calls and private broadcasts</h3>
 <p>Starting or answering uses Cloudflare for network discovery. Direct connections can reveal network addresses to invited friends. Use trusted contacts on a compatible network. Invitations expire in 90 seconds. Sessions last up to 30 minutes. No replay.</p>
 {!active&&<>
 {inbox.map(i=>{const host=people.find(f=>f.id===i.host);return host&&<div className="row" key={i.id}>{host.name} · {i.mode}
 <button onClick={()=>start(i)}>{i.mode==="broadcast"?"Watch":"Answer"}</button><button onClick={()=>{close(i.id);receive(inbox.filter(x=>x!==i))}}>Decline</button></div>})}
 <select aria-label="Call type" value={mode} onChange={e=>{choose(e.target.value);pick([])}}>
 <option value="video">Video call</option><option value="audio">Voice call</option><option value="broadcast">Broadcast to up to three friends</option></select>
 {!people.length&&<p>Accept a friend request to invite someone.</p>}
 <div className="row">{people.map(f=><button key={f.id} aria-pressed={selected.includes(f.id)} onClick={()=>pick(selected.includes(f.id)?selected.filter(x=>x!==f.id):mode==="broadcast"?[...selected,f.id].slice(-3):[f.id])}>{selected.includes(f.id)?"✓ ":""}{f.name}</button>)}</div>
 <button disabled={!selected.length||selected.some(id=>!people.some(f=>f.id===id))} onClick={()=>start()}>Start and invite</button></>}
 <div className="row"><video autoPlay muted playsInline hidden={!active||active==="Watching"||active==="audio"} ref={local} style={{width:200}}/>
 <video autoPlay controls playsInline hidden={!active||active==="broadcast"} ref={remote} style={{width:"min(100%,480px)"}}/></div>
 {active&&<div className="row"><strong>{count?"Connected · "+count:"Connecting…"} · {active}</strong>
 {active!=="Watching"&&<><button onClick={()=>{media.current?.getAudioTracks().forEach(t=>t.enabled=muted);mute(!muted)}}>{muted?"Unmute":"Mute"}</button>
 {active!=="audio"&&<button onClick={()=>{media.current?.getVideoTracks().forEach(t=>t.enabled=off);disable(!off)}}>{off?"Camera on":"Camera off"}</button>}</>}
 <button onClick={end}>End session</button></div>}
 <output>{blocked?"Invitation service unavailable":note}</output>
 </section>
}
