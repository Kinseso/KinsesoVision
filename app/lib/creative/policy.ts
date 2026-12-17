import {z} from "zod"
export const kinds=["transcribe","cutout","assistant","storyboard","image","edit","script","story","subtitles","caption","hashtags","advert","brief","video","voice"] as const
export type Kind=typeof kinds[number]
export const requestSchema=z.object({
 kind:z.enum(kinds),prompt:z.string().trim().min(1).max(1500),
 requestId:z.string().uuid(),rights:z.literal(true),consent:z.literal(true),
 voice:z.enum(["alloy","nova","onyx","shimmer"]).optional(),
 quote:z.string().max(140).optional(),
 audio:z.string().max(2600000).regex(/^data:audio\/wav;base64,[A-Za-z0-9+/]+=*$/).optional(),
 image:z.string().max(2600000).regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/).optional()
}).strict().refine(x=>(x.kind==="transcribe")===!!x.audio&&(["edit","cutout"].includes(x.kind)?!!x.image:!x.image||x.kind==="video"))
export type JobInput=z.infer<typeof requestSchema>
export type Usage={day:number,month:number,images:number,other:number,voice?:number,minute:number,videos:number}
export type Rates=Partial<Record<Kind,number>>
export function budget(env=process.env){
 const live=env.VERCEL_ENV==="production"
 const scoped=live?env.VERCEL_GIT_COMMIT_REF==="main":
  env.VERCEL_ENV==="preview"&&env.VERCEL_GIT_COMMIT_REF==="trustcloud-development"
 const rates:Rates={}
 if(env.CREATIVE_MAX_PENCE){
  const raw=JSON.parse(env.CREATIVE_MAX_PENCE)
  for(const k of kinds)if(Number.isSafeInteger(raw[k])&&raw[k]>0)rates[k]=raw[k]
 }
 const otherLimit=Number(env.CREATIVE_MONTHLY_OTHER_LIMIT||0)
 return {perMinute:3,day:live?5000:200,month:live?5000:2000,rates,
  otherLimit:Number.isSafeInteger(otherLimit)&&otherLimit>0?otherLimit:0,
  enabled:scoped&&env.CREATIVE_SPEND_APPROVED===(live?"production":"preview")&&!!env.OPENAI_API_KEY&&
    !!env.CREATIVE_RATES_VALID_UNTIL&&Date.parse(env.CREATIVE_RATES_VALID_UNTIL)>Date.now()}
}
export function checkReservation(kind:Kind,usage:Usage,images:number,policy:ReturnType<typeof budget>){
 const cost=policy.rates[kind]
 if(!policy.enabled||!cost)return "Generation disabled"
 if(usage.minute>=policy.perMinute)return "Rate limit reached"
 if(usage.day+cost>policy.day||usage.month+cost>policy.month)return "Spending limit reached"
 if(kind==="video")return usage.videos<1?"Separate video credit required":null
 if(kind==="image"||kind==="edit"||kind==="cutout")return usage.images>=images?"Monthly image credits used":null
 return usage.other>=policy.otherLimit?"Monthly creative quota reached":null
}

// Restrict transcription to bounded uncompressed PCM. The byte length of a
// compressed upload is not a reliable upper bound on billable audio seconds.
export function pcmAudio(uri:string){
 const b=Buffer.from(uri.split(",")[1]||"","base64")
 if(b.length<=44||b.length>1900000||b.toString("ascii",0,4)!=="RIFF"||
    b.readUInt32LE(4)!==b.length-8||b.toString("ascii",8,16)!=="WAVEfmt "||
    b.readUInt32LE(16)!==16||b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||
    b.readUInt32LE(24)!==16000||b.readUInt32LE(28)!==32000||b.readUInt16LE(32)!==2||
    b.readUInt16LE(34)!==16||b.toString("ascii",36,40)!=="data"||b.readUInt32LE(40)!==b.length-44||b.length%2)throw Error("Invalid PCM")
 return b
}
