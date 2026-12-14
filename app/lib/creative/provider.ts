import type {JobInput} from "./policy"
export type Result={mime:string,bytes:Buffer}
export interface CreativeProvider{
 moderate:(text:string,image?:string)=>Promise<boolean>
 create:(input:JobInput)=>Promise<Result>
}
const instructions={
 story:"Write a short original story.",subtitles:"Create a WebVTT subtitle draft from the supplied transcript. Mark estimated timings.",
 script:"Write a short original script.",caption:"Write a social caption under 400 characters.",
 hashtags:"Suggest up to eight relevant hashtags.",advert:"Write truthful short advertising copy without unsupported claims.",
 brief:"Draft a concise creative brief with audience, objective, message and visual direction."
}
export function openAI(key:string,send:typeof fetch=fetch,models={textModel:"gpt-4.1-mini",imageModel:"gpt-image-1",voiceModel:"gpt-4o-mini-tts",videoModel:"sora-2"}):CreativeProvider{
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
  async create({kind,prompt,image}){
   const form=new FormData()
   form.set("prompt",prompt)
   if(image){
    const png=image.startsWith("data:image/png;")
    const bytes=Buffer.from(image.split(",")[1],"base64")
    if(png?!bytes.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex")):bytes.readUInt16BE(0)!==0xffd8)throw Error()
    form.set(kind==="video"?"input_reference":"image",new Blob([new Uint8Array(bytes)],{type:png?"image/png":"image/jpeg"}),png?"image.png":"image.jpg")
   }
   if(kind==="image"||kind==="edit"){
    const options={model:models.imageModel,quality:"low",size:"1024x1024",prompt}
    for(const [k,v] of Object.entries(options))form.set(k,v)
    const result=await (await (kind==="edit"?call("images/edits",form):call("images/generations",options))).json()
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
    const audio=await call("audio/speech",{model:models.voiceModel,voice:"alloy",input:prompt})
    return {mime:"audio/mpeg",bytes:Buffer.from(await audio.arrayBuffer())}
   }
   const result=await (await call("responses",{model:models.textModel,store:false,max_output_tokens:400,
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
 if(result.mime==="text/plain"&&!await provider.moderate(result.bytes.toString()))throw Error("Review required")
 if(result.mime==="image/png"&&!await provider.moderate("Review generated image","data:image/png;base64,"+result.bytes.toString("base64")))throw Error("Review required")
 return result
}
