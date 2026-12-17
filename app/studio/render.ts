import {dimensions,duration,type Project,type Scene} from "../lib/creative/project"
export type Asset={id:string,mime:string,generated:boolean,local?:string}
export const source=(a:Asset)=>a.local?.startsWith("blob:")?a.local:a.generated?"/api/v1/creative-jobs?id="+a.id:"/api/v1/studio?asset="+a.id
export type Visual=HTMLImageElement|HTMLVideoElement
const palettes={Midnight:["#10172d","#14637c","#65f8d0"],Plum:["#241432","#733858","#fec2e8"],Forest:["#092622","#267059","#defc88"],Ember:["#391920","#954935","#ffde95"]}
export async function loadVisual(asset:Asset){
 if(asset.mime.startsWith("image/")){
  const img=new Image()
  img.src=source(asset);await img.decode()
  return img
 }
 const v=document.createElement("video")
 v.playsInline=true;v.muted=true;v.loop=true
 await new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error("Clip timed out")),12000)
  v.onloadeddata=()=>{clearTimeout(timer);resolve()}
  v.onerror=()=>{clearTimeout(timer);reject(Error("Unsupported clip"))}
  v.src=source(asset)
 })
 return v
}
export async function seek(v:HTMLVideoElement,t:number){
 if(!t&&v.currentTime===0)return
 if(t>=v.duration)throw Error("Trim starts after the end of this clip")
 await new Promise<void>((ok,fail)=>{
  const timer=setTimeout(()=>fail(Error("Cannot seek in this clip")),5000)
  v.onseeked=()=>{clearTimeout(timer);ok()};v.currentTime=t
 })
}
function lines(ctx:CanvasRenderingContext2D,text:string,width:number){
 const out:string[]=[]
 let row=""
 for(const part of text.split(/\s+/)){
  if(row&&ctx.measureText(row+" "+part).width>width){out.push(row);row=""}
  row+=(row?" ":"")+part
 }
 if(row)out.push(row)
 return out
}
export function paint(canvas:HTMLCanvasElement,p:Project,s:Scene,visual?:Visual,f=0,local=false){
 const [w,h]=dimensions(p)
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const c=canvas.getContext("2d",{willReadFrequently:s.effect==="Green screen"})!
 const [base,mid,accent]=palettes[s.look],unit=Math.min(w,h)
 const fill=c.createLinearGradient(0,h,w,0)
 fill.addColorStop(0,base);fill.addColorStop(1,mid)
 c.fillStyle=fill;c.fillRect(0,0,w,h)
 if(visual){
  const video=visual instanceof HTMLVideoElement
  const x=video?visual.videoWidth:visual.naturalWidth,y=video?visual.videoHeight:visual.naturalHeight
  const scale=Math.max(w/x,h/y)
  c.save()
  c.filter=s.effect==="Mono"?"grayscale(1)":s.effect==="Enhance"?"contrast(1.12) saturate(1.2)":"none"
  c.drawImage(visual,(w-x*scale)/2,(h-y*scale)/2,x*scale,y*scale);c.restore()
  if(s.effect==="Green screen"){
   const pixels=c.getImageData(0,0,w,h),d=pixels.data
   for(let i=0;i<d.length;i+=4)if(d[i+1]>90&&d[i+1]>1.45*Math.max(d[i],d[i+2]))d[i+3]=0
   c.putImageData(pixels,0,0);c.save();c.globalCompositeOperation="destination-over";c.fillStyle=fill;c.fillRect(0,0,w,h);c.restore()
  }
  const shade=c.createLinearGradient(0,0,0,h)
  shade.addColorStop(0,"#00000044");shade.addColorStop(.34,"#00000010");shade.addColorStop(.78,"#000000bb");shade.addColorStop(1,"#000000dd")
  c.fillStyle=shade;c.fillRect(0,0,w,h)
 }else{
  c.strokeStyle=accent+"55";c.lineWidth=unit*.004
  for(let i=0;i<9;i++){c.beginPath();c.arc(w*.84,h*.16,unit*(.17+.044*i+.04*f),0,Math.PI*2);c.stroke()}
 }
 const x=w*.075,max=w-2*x
 c.fillStyle=accent;c.fillRect(x,h*.08,unit*.085,unit*.009)
 c.fillStyle="white";c.font="bold "+unit*.025+"px sans-serif"
 c.fillText("KINSESO   /   CREATIVE PILOT",x+unit*.11,h*.092,max-unit*.11)
 let size=unit*.041
 c.font=size+"px sans-serif"
 while(lines(c,s.caption,max).length*size>h*.21&&size>unit*.022){size*=.92;c.font=size+"px sans-serif"}
 const copy=lines(c,s.caption,max)
 const y=h*.87-copy.length*size*1.2
 copy.forEach((l,i)=>c.fillText(l,x,y+(i+1)*size*1.2,max))
 size=unit*.096;c.font="bold "+size+"px sans-serif"
 while(lines(c,s.title,max).length*size>h*.33&&size>unit*.035){size*=.92;c.font="bold "+size+"px sans-serif"}
 const title=lines(c,s.title,max)
 title.forEach((l,i)=>c.fillText(l,x,y-unit*.03-(title.length-1-i)*size*1.1,max))
 c.fillStyle=accent;c.font="bold "+unit*.023+"px sans-serif";c.fillText(local?"LOCAL EDITOR   •   CREATIVE MEDIA":"AI-ASSISTED DESIGN   •   CREATIVE MEDIA",x,h*.956,max)
}
export function download(data:Blob,name:string){
 const a=document.createElement("a");a.href=URL.createObjectURL(data);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export async function movie(canvas:HTMLCanvasElement,p:Project,library:Asset[],progress:(n:number)=>void,signal:AbortSignal,local=false){
 if(!p.scenes.every(s=>s.approved))throw Error("Approve every scene before export")
 if(!window.MediaRecorder||!MediaRecorder.isTypeSupported("video/webm")||!canvas.captureStream)throw Error("Use a browser with WebM support")
 const find=(id:string)=>{
  const a=library.find(item=>item.id===id)
  if(!a)throw Error("Replace missing media")
  return a
 }
 const audio=new AudioContext(),output=audio.createMediaStreamDestination()
 const stream=canvas.captureStream(24)
 const videos:HTMLVideoElement[]=[]
 let recorder:MediaRecorder|undefined
 try{
  await audio.resume()
  const sounds=new Map<string,AudioBuffer>()
  async function sound(id:string){
   if(!sounds.has(id)){
    const res=await fetch(source(find(id)),{signal})
    if(!res.ok)throw Error("Audio unavailable")
    sounds.set(id,await audio.decodeAudioData(await res.arrayBuffer()))
   }
  }
  const visuals=new Map<string,Visual>()
  if(p.music)await sound(p.music)
  for(const s of p.scenes){
   signal.throwIfAborted()
   if(s.voice)await sound(s.voice)
   if(s.media&&!visuals.has(s.media)){
    const item=await loadVisual(find(s.media));visuals.set(s.media,item)
    if(item instanceof HTMLVideoElement)videos.push(item)
   }
  }
  if(sounds.size)stream.addTrack(output.stream.getAudioTracks()[0])
  const play=(key:string,level:number,loop:boolean)=>{
   const clip=audio.createBufferSource(),gain=audio.createGain()
   gain.gain.value=level;clip.buffer=sounds.get(key)!;clip.loop=loop
   clip.connect(gain).connect(output);clip.start()
   return clip
  }
  const chunks:Blob[]=[]
  const r=recorder=new MediaRecorder(stream,{mimeType:"video/webm",videoBitsPerSecond:p.size===1080?6000000:3000000})
  let failed=false
  const done=new Promise<void>(resolve=>{
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   r.onstop=()=>resolve()
   r.onerror=()=>{failed=true;resolve()}
  })
  let elapsed=0
  const total=duration(p)
  for(const s of p.scenes){
   signal.throwIfAborted()
   const v=s.media?visuals.get(s.media):undefined
   if(v instanceof HTMLVideoElement){await seek(v,s.trim);await v.play()}
   paint(canvas,p,s,v,0,local)
   if(!elapsed){r.start(500);if(p.music)play(p.music,.16,true)}
   const speech=s.voice?play(s.voice,1,false):null
   const start=performance.now()
   for(;;){
    signal.throwIfAborted()
    if(document.hidden||failed)throw Error("Keep this tab active during rendering")
    const t=(performance.now()-start)/1000
    if(t>=s.duration)break
    paint(canvas,p,s,v,t/s.duration,local);progress(Math.floor(100*(elapsed+t)/total))
    await new Promise(resolve=>setTimeout(resolve,40))
   }
   speech?.stop()
   if(v instanceof HTMLVideoElement)v.pause()
   elapsed+=s.duration
  }
  r.stop();await done
  if(failed||!chunks.length)throw Error("Export failed")
  return new Blob(chunks,{type:"video/webm"})
 }finally{
  if(recorder?.state==="recording")recorder.stop()
  for(const video of videos)video.pause()
  stream.getTracks().forEach(t=>t.stop());output.stream.getTracks().forEach(t=>t.stop())
  await audio.close()
 }
}
