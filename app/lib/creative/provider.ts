import {pcmAudio,type JobInput,type Kind} from "./policy.ts"
export type Result={mime:string,bytes:Buffer}
export interface CreativeProvider{
 moderate:(text:string,image?:string)=>Promise<boolean>
 create:(input:JobInput)=>Promise<Result>
}
const instructions={
 assistant:"You are a creative director. Reply conversationally to the latest request. Recommend a format, specific scene sequence, script, visual style, licensed music direction, narration and publishing strategy. Never claim to have generated assets or published a post. Do not invent endorsements.",
 storyboard:'Return only valid JSON without markdown. Use {"ratio":"9:16","post":"social copy","scenes":[{"title":"opening","visual":"shot description","narration":"spoken script","caption":"one short subtitle","duration":5}]}. Choose 9:16, 16:9 or 1:1. Use 1 to 8 scenes of 1 to 30 integer seconds each and match requested total time up to 180 seconds. Keep each scene under 55 words. Include a clear closing action. No unsupported claims.',
 story:"Write a short original story.",subtitles:"Create a WebVTT subtitle draft from the supplied transcript. Mark estimated timings.",
 script:"Write a short original script.",caption:"Write a social caption under 400 characters.",
 hashtags:"Suggest up to eight relevant hashtags.",advert:"Write truthful short advertising copy without unsupported claims.",
 brief:"Draft a concise creative brief with audience, objective, message and visual direction."
}
export function openAI(key:string,send:typeof fetch=fetch,models:Models={textModel:"gpt-4.1-mini",imageModel:"gpt-image-1",voiceModel:"gpt-4o-mini-tts",transcriptionModel:"whisper-1",videoModel:"sora-2"}):CreativeProvider{
 if(!key)throw Error("Missing credentials")
 async function call(path:string,data?:FormData|object){
  const form=data instanceof FormData
  const res=await send("https://api.openai.com/v1/"+path,{
   method:data?"POST":"GET",headers:{Authorization:"Bearer "+key,...(data&&!form?{"Content-Type":"application/json"}:{})},
   body:form?data:data?JSON.stringify(data):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(60000)})
  if(!res.ok)throw Error("Provider unavailable")
  return res
 }
 return {
  async moderate(text,image){
   const input=image?[{type:"text",text},{type:"image_url",image_url:{url:image}}]:text
   const result=await (await call("moderations",{model:"omni-moderation-latest",input})).json()
   return result.results?.[0]?.flagged===false
  },
  async create({kind,prompt,image,voice,audio:wave}){
   const form=new FormData()
   if(kind==="transcribe"){
    const bytes=pcmAudio(wave||"")
    form.set("file",new Blob([new Uint8Array(bytes)],{type:"audio/wav"}),"narration.wav")
    form.set("model",models.transcriptionModel||"whisper-1")
    form.set("response_format","vtt")
    const result=await (await call("audio/transcriptions",form)).text()
    if(!result.trimStart().startsWith("WEBVTT")||!result.includes(" --> "))throw Error("No usable captions")
    return {mime:"text/vtt",bytes:Buffer.from(result)}
   }
   form.set("prompt",prompt)
   if(image){
    const png=image.startsWith("data:image/png;")
    const bytes=Buffer.from(image.split(",")[1],"base64")
    if(png?!bytes.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex")):bytes.readUInt16BE(0)!==0xffd8)throw Error()
    form.set(kind==="video"?"input_reference":"image",new Blob([new Uint8Array(bytes)],{type:png?"image/png":"image/jpeg"}),png?"image.png":"image.jpg")
   }
   if(kind==="image"||kind==="edit"||kind==="cutout"){
    const options={model:models.imageModel,quality:"low",size:"1024x1024",prompt}
    for(const [k,v] of Object.entries(options))form.set(k,v)
    if(kind==="cutout"){
     form.set("prompt","Remove only the background. Keep the foreground subject intact with transparent surroundings.")
     form.set("background","transparent");form.set("output_format","png")
    }
    const result=await (await (kind!=="image"?call("images/edits",form):call("images/generations",options))).json()
    return {mime:"image/png",bytes:Buffer.from(result.data[0].b64_json,"base64")}
   }
   if(kind==="video"){
    form.set("model",models.videoModel);form.set("seconds","4");form.set("size","1280x720")
    const {id}=await (await call("videos",form)).json()
    if(!/^video_[a-zA-Z0-9_-]+$/.test(id))throw Error()
    for(let i=0;i<20;i++){
     await new Promise(r=>setTimeout(r,5000))
     const {status}=await (await call("videos/"+id)).json()
     if(status==="failed")throw Error()
     if(status==="completed")return {mime:"video/mp4",bytes:Buffer.from(await (await call("videos/"+id+"/content")).arrayBuffer())}
    }
    throw Error("Video timed out")
   }
   if(kind==="voice"){
    const audio=await call("audio/speech",{model:models.voiceModel,voice:voice||"alloy",input:prompt})
    return {mime:"audio/mpeg",bytes:Buffer.from(await audio.arrayBuffer())}
   }
   const result=await (await call("responses",{model:models.textModel,store:false,max_output_tokens:kind==="storyboard"?2400:400,
     instructions:instructions[kind],input:prompt})).json()
   const text=result.output?.find((o:{type:string})=>o.type==="message")?.content?.find((c:{type:string})=>c.type==="output_text")?.text
   if(!text)throw Error()
   return {mime:"text/plain",bytes:Buffer.from(text)}
  }
 }
}
export async function generate(provider:CreativeProvider,input:JobInput){
 if(!input.rights||!input.consent||!await provider.moderate(input.prompt,input.image))throw Error("Review required")
 const result=await provider.create(input)
 if(!result.bytes.length||result.bytes.length>12_000_000)throw Error("Output unavailable")
 if(result.mime.startsWith("text/")&&!await provider.moderate(result.bytes.toString()))throw Error("Review required")
 if(result.mime==="image/png"&&!await provider.moderate("Review generated image","data:image/png;base64,"+result.bytes.toString("base64")))throw Error("Review required")
 return result
}

type Models={transcriptionModel?:string,textModel:string,imageModel:string,voiceModel:string,videoModel:string}
export function modelFor(k:Kind,m:Models){
 if(k==="transcribe")return m.transcriptionModel||"disabled"
 return k==="video"?m.videoModel:k==="voice"?m.voiceModel:k==="image"||k==="edit"||k==="cutout"?m.imageModel:m.textModel
}
export function premium(model:string){
 return model==="gen4_turbo"||model.startsWith("veo-")||model==="eleven_multilingual_v2"
}
export function vendor(model:string){
 if(model.startsWith("gemini-")||model.startsWith("veo-"))return "Google"
 if(model==="gen4_turbo")return "Runway"
 if(model==="eleven_multilingual_v2")return "ElevenLabs"
 return "OpenAI"
}
export function authorised(model:string,env=process.env){
 if(model==="disabled"||!env.OPENAI_API_KEY)return false
 const provider=vendor(model)
 if(provider==="Google"&&!env.GEMINI_API_KEY)return false
 if(provider==="Runway"&&!env.RUNWAY_API_SECRET)return false
 if(provider==="ElevenLabs"&&(!env.ELEVENLABS_API_KEY||!/^[a-zA-Z0-9]{20}$/.test(env.ELEVENLABS_LICENSED_STOCK_VOICE_ID||"")))return false
 return env.CREATIVE_APPROVED_MODELS?.split(",").includes(model)===true
}
// Only retry idempotent status reads. An ambiguous create must never be resubmitted.
export function configured(models:Models,env=process.env,send:typeof fetch=fetch,wait=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms))):CreativeProvider{
 const base=openAI(env.OPENAI_API_KEY!,send,models)
 async function request(url:string,headers:Record<string,string>,body?:object){
  for(let n=0;;n++){
   const response=await send(url,{method:body?"POST":"GET",headers:body?{...headers,"Content-Type":"application/json"}:headers,
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(body?45000:12000),redirect:"error",cache:"no-store"})
   if(response.ok)return response
   if(body||n>=2||(response.status!==429&&response.status<500))throw Error("Provider unavailable")
   await wait(500*(2**n))
  }
 }
 async function video(url:string,headers:Record<string,string>){
  const response=await request(url,headers)
  if(!response.headers.get("content-type")?.startsWith("video/mp4")||Number(response.headers.get("content-length"))>12000000)throw Error()
  const bytes=Buffer.from(await response.arrayBuffer())
  if(bytes.toString("ascii",4,8)!=="ftyp")throw Error()
  return {mime:"video/mp4",bytes}
 }
 return {moderate:base.moderate,async create(job){
  const {kind,prompt,image}=job,model=modelFor(kind,models)
  if(!authorised(model,env))throw Error("Unapproved model")
  const provider=vendor(model)
  if(provider==="OpenAI")return base.create(job)
  if(provider==="ElevenLabs"){
   const res=await request("https://api.elevenlabs.io/v1/text-to-speech/"+env.ELEVENLABS_LICENSED_STOCK_VOICE_ID+"?output_format=mp3_44100_128",
    {"xi-api-key":env.ELEVENLABS_API_KEY!},{model_id:model,text:prompt})
   if(!res.headers.get("content-type")?.startsWith("audio/mpeg"))throw Error()
   return {mime:"audio/mpeg",bytes:Buffer.from(await res.arrayBuffer())}
  }
  if(provider==="Runway"){
   if(!image||prompt.length>1000)throw Error()
   const root="https://api.dev.runwayml.com/v1/"
   const headers={Authorization:"Bearer "+env.RUNWAY_API_SECRET,"X-Runway-Version":"2024-11-06"}
   const {id}=await (await request(root+"image_to_video",headers,{model,promptImage:image,promptText:prompt,ratio:"1280:720",duration:5})).json()
   if(!/^[0-9a-f-]{36}$/i.test(id))throw Error()
   for(let i=0;i<18;i++){
    await wait(5000)
    const task=await (await request(root+"tasks/"+id,headers)).json()
    if(task.status==="FAILED"||task.status==="CANCELED")throw Error()
    if(task.status==="SUCCEEDED"){
     const url=new URL(task.output[0])
     if(url.protocol!=="https:"||!url.hostname.endsWith(".runwayml.com")||url.port||url.username||url.password)throw Error()
     return video(url.href,{})
    }
   }
   throw Error("Timed out")
  }
  const root="https://generativelanguage.googleapis.com/v1beta/"
  const headers={"x-goog-api-key":env.GEMINI_API_KEY!}
  if(kind==="video"){
   const input=image?{image:{bytesBase64Encoded:image.split(",")[1],mimeType:image.slice(5,image.indexOf(";"))}}:{}
   const {name}=await (await request(root+"models/"+model+":predictLongRunning",headers,
    {instances:[{prompt,...input}],parameters:{aspectRatio:"16:9",sampleCount:1}})).json()
   if(!/^models\/veo-3\.0-generate-001\/operations\/[\w-]+$/.test(name))throw Error()
   for(let i=0;i<18;i++){
    await wait(5000)
    const task=await (await request(root+name,headers)).json()
    if(task.error)throw Error()
    if(task.done){
     const url=new URL(task.response.generateVideoResponse.generatedSamples[0].video.uri)
     if(url.origin!=="https://generativelanguage.googleapis.com"||!/^\/download\/v1beta\/files\/[\w-]+:download$/.test(url.pathname))throw Error()
     return video(url.href,headers)
    }
   }
   throw Error("Timed out")
  }
  if(kind==="image"||kind==="edit"||kind==="voice"||kind==="transcribe"||kind==="cutout")throw Error()
  const res=await request(root+"models/"+model+":generateContent",headers,{
   systemInstruction:{parts:[{text:instructions[kind]}]},contents:[{parts:[{text:prompt}]}],
   generationConfig:{maxOutputTokens:kind==="storyboard"?3500:1200,...(kind==="storyboard"?{responseMimeType:"application/json"}:{})}
  })
  const text=(await res.json()).candidates?.[0]?.content?.parts?.[0]?.text
  if(typeof text!=="string")throw Error()
  return {mime:"text/plain",bytes:Buffer.from(text)}
 }}
}
