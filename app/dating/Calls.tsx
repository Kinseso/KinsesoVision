"use client"
import {useEffect,useRef,useState} from "react"
import type {View} from "./model"
export type Send=(action:Record<string,unknown>)=>Promise<boolean>
export default function Calls({view,target,send}:{view:View,target:string,send:Send}){
 const call=view.call
 const pc=useRef<RTCPeerConnection|null>(null),stream=useRef<MediaStream|null>(null),remote=useRef<HTMLVideoElement>(null),local=useRef<HTMLVideoElement>(null)
 const [status,set]=useState(""),[muted,mute]=useState(false)
 const generation=useRef(0)
 function stop(){
  generation.current++
  pc.current?.close();pc.current=null
  stream.current?.getTracks().forEach(t=>t.stop());stream.current=null
  if(remote.current)remote.current.srcObject=null
  if(local.current)local.current.srcObject=null
  set("");mute(false)
 }
 useEffect(()=>{
  const close=()=>stop()
  window.addEventListener("pagehide",close)
  return ()=>{window.removeEventListener("pagehide",close);stop()}
 },[])
 useEffect(()=>{
  const peer=pc.current
  if(!call){stop();return}
  if(call.answer&&peer?.signalingState==="have-local-offer"){
   peer.setRemoteDescription({type:"answer",sdp:call.answer}).catch(()=>stop())
  }
 },[call?.id,call?.answer])
 async function start(video:boolean){
  if(pc.current||status)return
  const n=++generation.current
  set("Requesting device access…")
  try{
   const cfg=await fetch("/api/v1/rtc",{method:"POST"})
   if(!cfg.ok)throw Error()
   const config=await cfg.json()
   if(generation.current!==n)return
   const media=await navigator.mediaDevices.getUserMedia({audio:true,video})
   if(generation.current!==n){media.getTracks().forEach(t=>t.stop());return}
   stream.current=media
   if(local.current)local.current.srcObject=media
   const peer=pc.current=new RTCPeerConnection(config)
   peer.ontrack=e=>{if(remote.current)remote.current.srcObject=e.streams[0]}
   peer.onconnectionstatechange=()=>{
    if(peer!==pc.current)return
    if(peer.connectionState==="failed")stop()
    else set(peer.connectionState)
   }
   media.getTracks().forEach(t=>peer.addTrack(t,media))
   if(call)await peer.setRemoteDescription({type:"offer",sdp:call.offer})
   await peer.setLocalDescription(call?await peer.createAnswer():await peer.createOffer())
   if(peer.iceGatheringState!=="complete")await new Promise<void>(done=>{
    const timer=setTimeout(done,4500)
    peer.onicegatheringstatechange=()=>{if(peer.iceGatheringState==="complete"){clearTimeout(timer);done()}}
   })
   if(n!==generation.current)return
   set(call?"Connecting…":"Ringing…")
   if(!await send({op:call?"answer":"offer",target,video,call:call?.id,sdp:peer.localDescription?.sdp}))stop()
  }catch{if(n===generation.current){stop();set("Call unavailable. Check permissions and connection.")}}
 }
 return <div>
 <small>Direct calls may reveal network information to the other tester. Use only with a trusted adult. Calls end after 30 minutes.</small>
 <div className="kd-row">
 {!call&&!status&&<><button onClick={()=>start(false)}>Voice call</button><button onClick={()=>start(true)}>Video call</button></>}
 {call&&!call.answer&&call.to===view.id&&!status&&<button onClick={()=>start(call.video)}>Accept {call.video?"video":"voice"} call</button>}
 {stream.current&&<button onClick={()=>{stream.current?.getAudioTracks().forEach(t=>t.enabled=muted);mute(!muted)}}>{muted?"Unmute":"Mute"}</button>}
 {(call||status)&&<button onClick={()=>{stop();if(call)void send({op:"end",target,call:call.id})}}>{call?"End / decline":"Close"}</button>}
 </div><p role="status">{status}</p>
 <div hidden={!status}><video playsInline autoPlay controls ref={remote}/><video playsInline autoPlay muted ref={local}/></div></div>
}
