"use client"
import {useEffect,useState} from "react"
import type {Kind} from "../../app/lib/creative/policy"

const path="/api/v1/creative-jobs"
const modes:Record<Kind,string>={transcribe:"Transcribe narration",cutout:"Remove background",assistant:"Creative assistant",storyboard:"Storyboard",story:"Story",subtitles:"Subtitles",image:"Image",edit:"Edit image",script:"Script",caption:"Caption",hashtags:"Hashtags",advert:"Advertising copy",brief:"Creative brief",video:"Video",voice:"Voice-over"}
type Job={id:string,kind:Kind,state:string,pence:number,mime:string}
type Summary={extra?:Record<string,number>,offers:Partial<Record<Kind,{quote:string,provider:string,model:string}>>,textLimit:number,textUsed:number,voiceLimit:number,voiceUsed:number,enabled:boolean,rates:Partial<Record<Kind,number>>,jobs:Job[],imagesUsed:number,imageLimit:number,videoCredits:number}
const asset=(id:string)=>path+"?id="+encodeURIComponent(id)
export default function CreativeJobs({prompt:brief,draft,apply,narration}:{prompt:string,narration?:string,draft:(text:string)=>void,apply?:(job:Job)=>void}){
 const [summary,set]=useState<Summary>()
 const [mode,choose]=useState<Kind>(apply?"storyboard":"image")
 const [question,ask]=useState("")
 const [thread,reply]=useState<{id:string,question:string,answer?:string}[]>([])
 const prompt=mode==="transcribe"?"Transcribe the supplied audio into timed captions.":mode==="cutout"?"Remove the background and preserve the subject.":mode==="assistant"?["Brief: "+brief.slice(0,350),...thread.filter(t=>t.answer).slice(-2).map(t=>"User: "+t.question+"\nAssistant: "+t.answer?.slice(0,250)),"User: "+question].join("\n").slice(-1500):mode==="voice"&&narration!==undefined?narration:brief
 const [voice,speak]=useState("alloy")
 const [audio,listen]=useState<string>()
 const [image,attach]=useState<string>()
 const [note,say]=useState("")
 const [busy,lock]=useState(false)
 const [approved,consent]=useState<{prompt:string,mode:Kind,image?:string,audio?:string}>()
 const rights=approved?.prompt===prompt&&approved.mode===mode&&approved.image===image&&approved.audio===audio
 const [preview,select]=useState<{id:string,text:string}>()
 async function refresh(){
  const r=await fetch(path,{cache:"no-store"})
  if(!r.ok)throw Error()
  set(await r.json())
 }
 const pending=summary?.jobs.some(j=>j.state==="running")
 useEffect(()=>{
  const update=()=>refresh().catch(()=>{set(undefined);say("Creative service unavailable.")})
  void update()
  if(pending){const timer=setInterval(update,8000);return ()=>clearInterval(timer)}
 },[pending])
 useEffect(()=>{
  let active=true
  for(const turn of thread){
   if(turn.answer)continue
   const job=summary?.jobs.find(j=>j.id===turn.id)
   if(!job||job.state==="running")continue
   const setAnswer=(answer:string)=>{if(active)reply(old=>old.map(t=>t.id===turn.id?{...t,answer}:t))}
   if(job.state!=="ready"){void Promise.resolve().then(()=>setAnswer("No response. Check job status."));continue}
   fetch(asset(turn.id)).then(r=>{if(!r.ok)throw Error();return r.text()}).then(setAnswer).catch(()=>setAnswer("Response unavailable."))
  }
  return ()=>{active=false}
 },[summary,thread])
 const price=summary?.rates[mode]
 const offer=summary?.offers[mode]
 const group=mode==='image'||mode==='edit'?'image':mode==='voice'||mode==='video'?mode:'text'
 const available=summary&&(summary.extra?.[group]||0)+(mode==="voice"?summary.voiceLimit-summary.voiceUsed:mode==="video"?summary.videoCredits:mode==="edit"||mode==="cutout"||mode==="image"?summary.imageLimit-summary.imagesUsed:summary.textLimit-summary.textUsed)
 async function submit(){
  if(!rights||!price||!offer||!summary?.enabled||!confirm("Send this material to OpenAI for moderation and "+offer.provider+" for generation with "+offer.model+"? Reserve up to £"+(price/100).toFixed(2)+" and one credit."))return
  lock(true)
  try{
   const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({kind:mode,prompt,image,audio,quote:offer.quote,voice:mode==="voice"&&offer.provider==="OpenAI"?voice:undefined,consent:true,rights,requestId:crypto.randomUUID()})})
   const data=await response.json()
   if(!response.ok){say(data.error);return}
   if(mode==="assistant"){reply(old=>[...old.slice(-9),{question,id:data.id}]);ask("")}
   consent(undefined);say("Job submitted. Review the result before use.");await refresh()
  }catch{say("Submission uncertain. Refresh your jobs before retrying.")}
  finally{lock(false)}
 }
 return <section>
  <h4>Private AI workspace</h4>
  {summary&&<p>Image credits used this month {summary.imagesUsed} / {summary.imageLimit} · Video {summary.videoCredits} left · Text {summary.textUsed}/{summary.textLimit} · Voice {summary.voiceUsed}/{summary.voiceLimit}</p>}
  {summary?.extra&&<p>Extra credits · {Object.entries(summary.extra).map(([k,n])=>k+" "+n).join(" · ")}</p>}
  <label>Output<select value={mode} onChange={e=>{choose(e.target.value as Kind);attach(undefined);listen(undefined);consent(undefined)}}>
    {Object.entries(modes).map(([k,label])=><option value={k} key={k}>{label}</option>)}
  </select></label>
  {mode==="assistant"&&<>
   {thread.map(turn=><div key={turn.id}><strong>{turn.question}</strong><p style={{whiteSpace:"pre-wrap"}}>{turn.answer||"Waiting for reply…"}</p></div>)}
   <label>Ask about your project<textarea value={question} maxLength={600} onChange={e=>ask(e.target.value)} placeholder="How should I open this campaign?"/></label>
   <p>The last two replies inform the next question. This conversation clears when you switch projects. Outputs stay in private history.</p>
  </>}
  {mode==="voice"&&narration!==undefined&&<p>Spoken text · {narration||"Add a scene narration script first."}</p>}
  {mode==="transcribe"&&<label>Speech file · mono PCM WAV, 16 kHz, 16-bit, up to 1.9 MB<input type="file" accept=".wav" disabled={!summary?.enabled} onChange={e=>{
   listen(undefined);consent(undefined)
   const file=e.target.files?.[0]
   if(!file)return
   if(file.size>1900000){say("Use up to 1.9 MB of audio.");return}
   const reader=new FileReader()
   reader.onload=()=>listen("data:audio/wav;base64,"+String(reader.result).split(",")[1]);reader.readAsDataURL(file)
  }}/></label>}
  {(mode==="cutout"||mode==="edit"||mode==="video")&&<label>Source photo · PNG or JPEG up to 1.9 MB<input type="file" accept="image/png,image/jpeg" disabled={!summary?.enabled} onChange={e=>{
   attach(undefined)
   const f=e.target.files?.[0]
   if(!f)return
   if(f.size>1900000){say("Photo exceeds 1.9 MB.");return}
   const reader=new FileReader()
   reader.onload=()=>attach(String(reader.result));reader.readAsDataURL(f)
  }}/></label>}
  {mode==="voice"&&offer?.provider==="OpenAI"&&<label>Voice<select value={voice} onChange={e=>{consent(undefined);speak(e.target.value)}}>{["alloy","nova","shimmer","onyx"].map(v=><option key={v}>{v}</option>)}</select></label>}
  {summary?.enabled&&price&&offer?<><p>{offer.provider} · {offer.model} · {Math.max(0,available||0)} credits left. Maximum budget reservation £{(price/100).toFixed(2)}. Uses the prompt above. Interrupted jobs retain the reservation.</p>
  <label><input type="checkbox" checked={rights} onChange={e=>consent(e.target.checked?{prompt,mode,image,audio}:undefined)}/> I own this material and have permission for every person’s likeness and voice.</label>
  <button type="button" disabled={busy||(mode==="assistant"&&!question.trim())||!available||available<1||!rights||!prompt.trim()||prompt.length>1500||(offer.provider==="Runway"&&(!image||prompt.length>1000))||((mode==="edit"||mode==="cutout")&&!image)||(mode==="transcribe"&&!audio)} onClick={submit}>{mode==="assistant"?"Ask assistant":"Generate private draft"}</button></>:<p>Generation is off for this format. You can still prepare a brief.</p>}
  <output>{note}</output>
  {summary?.jobs.map(j=><article key={j.id}>
   <p>AI-generated {modes[j.kind]} · {j.state} · £{(j.pence/100).toFixed(2)} reserved</p>
   {j.state==="ready"&&<>
    {/* Same-origin private assets require the active session cookie. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {j.mime==="image/png"?<img alt="AI-generated preview" style={{maxWidth:"100%"}} src={asset(j.id)}/>:
     j.mime==="audio/mpeg"?<audio controls src={asset(j.id)}/>:j.mime==="video/mp4"?<video controls style={{maxWidth:"100%"}} src={asset(j.id)}/>:
     <button type="button" onClick={async()=>{const r=await fetch(asset(j.id));if(r.ok)select({id:j.id,text:await r.text()})}}>Review text</button>}
    {preview?.id===j.id&&<><p style={{whiteSpace:"pre-wrap"}}>{preview.text}</p>
     <button type="button" disabled={j.mime==="text/vtt"||preview.text.length>1780} onClick={()=>{if(confirm("Approve this AI-generated draft for the post editor? Publishing requires another action."))draft("AI-generated · "+preview.text)}}>Approve for New post</button></>}
    {apply&&j.mime!=="text/vtt"&&<button type="button" onClick={()=>apply(j)}>Use in project</button>}
    <a href={asset(j.id)} download={"AI-generated-"+j.id+(j.mime==="text/vtt"?".vtt":"")}>Download</a>
   </>}
   <button type="button" onClick={async()=>{
    if(!confirm("Remove this private result? Usage remains recorded."))return
    const res=await fetch(asset(j.id),{method:"DELETE"})
    if(res.ok){select(undefined);await refresh()}else say("Could not remove result.")
   }}>Remove</button>
  </article>)}
 </section>
}
