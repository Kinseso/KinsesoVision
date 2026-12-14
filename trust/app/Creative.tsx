"use client";
import CreativeBrief from "./CreativeBrief"
import MediaGuide from "../../app/MediaGuide"
import {useEffect,useRef,useState} from "react";
export default function Creative({draft}:{draft:(v:string)=>void}){
 const [mode,show]=useState(""),[idea,edit]=useState(""),[color,tint]=useState("#164564"),[url,setUrl]=useState(""),[note,say]=useState(""),[busy,setBusy]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null),video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),picture=useRef<HTMLImageElement|null>(null)
 const [audio,mic]=useState(false),[camera,cam]=useState(true)
 function stop(){
   stream.current?.getTracks().forEach(t=>t.stop())
   stream.current=null
   if(video.current)video.current.srcObject=null
 }
 useEffect(()=>{const v=new URLSearchParams(location.search).get("view");if(v==="design")show(v)
 window.addEventListener("pagehide",stop);return ()=>{stop();window.removeEventListener("pagehide",stop)}},[])
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
 function paint(frame=0){
   const c=canvas.current?.getContext("2d");if(!c)return
   c.fillStyle=color;c.fillRect(0,0,900,900)
   const img=picture.current
   if(img){
    const k=Math.max(900/img.width,900/img.height)*(1+frame*.08)
    c.drawImage(img,(900-k*img.width)/2,(900-k*img.height)/2,img.width*k,img.height*k)
    c.fillStyle="#00102599";c.fillRect(0,0,900,900)
   }
   c.fillStyle="#6fffe044";c.beginPath();c.arc(830-frame*130,80,265,0,7);c.fill()
   c.fillStyle="white";c.font="bold 28px sans-serif";c.fillText("KINSESO   /   COMMUNITY",65,100)
   c.font="bold 63px sans-serif"
   let line="",y=290-frame*35
   for(const ch of (idea||"Your message")){
    if(c.measureText(line+ch).width>755){c.fillText(line,65,y);line="";y+=75}
    line+=ch
   }
   c.fillText(line,65,y)
 }
 useEffect(()=>{paint();setUrl("")},[idea,color,mode])
 async function preview(){
  stop();say("")
  try{
   const s=await navigator.mediaDevices.getUserMedia({video:true,audio:true})
   if(!video.current){s.getTracks().forEach(t=>t.stop());return}
   stream.current=s;mic(false);cam(true);s.getAudioTracks().forEach(t=>t.enabled=false);video.current.srcObject=s
  }catch{say("Camera or microphone unavailable. Check browser permissions.")}
 }
 function render(){
  const c=canvas.current!
  if(!window.MediaRecorder || !MediaRecorder.isTypeSupported("video/webm") || !c.captureStream){say("Use a browser with WebM recording support.");return}
  const s=c.captureStream(24),r=new MediaRecorder(s,{mimeType:"video/webm"}),parts:Blob[]=[]
  r.ondataavailable=e=>parts.push(e.data)
  r.onstop=()=>{s.getTracks().forEach(t=>t.stop());if(canvas.current)setUrl(URL.createObjectURL(new Blob(parts,{type:"video/webm"})));setBusy(false);paint()}
  r.start();setBusy(true)
  const start=Date.now()
  const id=setInterval(()=>{const f=(Date.now()-start)/5000;paint(f);if(f>=1||!canvas.current){clearInterval(id);r.stop()}},42)
 }
 return <section id="social-design" className="panel"><MediaGuide name="create"/>
 <a href="/studio" className="underline">Open AI Creative Pilot · projects and timeline</a>
 <div className="row">{[["design","Design a post"],["live","Camera rehearsal"]].map(([v,title])=><button type="button" disabled={busy} key={v} onClick={()=>{stop();say("");show(mode===v?"":v)}}>{title}</button>)}</div>
 {mode==="live"&&<><p>Private rehearsal only. Use Calls and private broadcasts above for invitations. No recording or upload.</p>
 <video style={{maxWidth:"100%",maxHeight:320}} autoPlay playsInline muted ref={video}/>
 <div className="row"><button onClick={preview}>Preview camera</button><button onClick={()=>{stream.current?.getAudioTracks().forEach(t=>t.enabled=!audio);mic(!audio)}}>{audio?"Mute":"Unmute"}</button>
 <button onClick={()=>{stream.current?.getVideoTracks().forEach(t=>t.enabled=!camera);cam(!camera)}}>{camera?"Camera off":"Camera on"}</button><button onClick={()=>{stop();show("")}}>End rehearsal</button></div></>}
 {mode==="design"&&<fieldset disabled={busy}><p>Private template editor · export your own artwork or copy the caption into New post.</p>
 <label>Headline<input maxLength={90} value={idea} onChange={e=>edit(e.target.value)}/></label>
 <CreativeBrief idea={idea} edit={edit} draft={draft}/>
 <label>Colour<input type="color" value={color} onChange={e=>tint(e.target.value)}/></label>
 <label>Optional background photo you own<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
  const f=e.target.files?.[0];if(!f)return
  const img=new Image();img.src=URL.createObjectURL(f);img.onload=()=>{URL.revokeObjectURL(img.src);picture.current=img;paint();setUrl("")};img.onerror=()=>{URL.revokeObjectURL(img.src);say("Invalid photo")}
 }}/></label>
 <canvas ref={canvas} width={900} height={900} style={{width:"min(100%,360px)"}}/>
 <div className="row"><button onClick={()=>{const a=document.createElement("a");a.href=canvas.current!.toDataURL();a.download="kinseso.png";a.click()}}>Save PNG</button>
 <button onClick={render}>{busy?"Rendering…":"Create 5s clip"}</button>
 <button disabled={!idea} onClick={()=>{draft(idea);say("Caption copied to New post. Review before publishing.")}}>Use headline as caption</button></div>
 {url&&<><video controls src={url} style={{width:300}}/><a download="kinseso.webm" href={url}>Save video</a></>}
 </fieldset>}
 <output>{note}</output></section>
}
