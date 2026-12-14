import {z} from "zod"
export const kinds=["assistant","storyboard","image","edit","script","story","subtitles","caption","hashtags","advert","brief","video","voice"] as const
export type Kind=typeof kinds[number]
export const requestSchema=z.object({
 kind:z.enum(kinds),prompt:z.string().trim().min(1).max(1500),
 requestId:z.string().uuid(),rights:z.literal(true),consent:z.literal(true),
 voice:z.enum(["alloy","nova","onyx","shimmer"]).optional(),
 quote:z.string().max(140).optional(),
 image:z.string().max(2600000).regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/).optional()
}).strict().refine(x=>x.kind==="edit"?!!x.image:!x.image||x.kind==="video")
export type JobInput=z.infer<typeof requestSchema>
export type Usage={day:number,month:number,images:number,other:number,voice?:number,minute:number,videos:number}
export type Rates=Partial<Record<Kind,number>>
export function budget(env=process.env){
 const live=env.VERCEL_ENV==="production"
 const rates:Rates={}
 if(env.CREATIVE_MAX_PENCE){
  const raw=JSON.parse(env.CREATIVE_MAX_PENCE)
  for(const k of kinds)if(Number.isSafeInteger(raw[k])&&raw[k]>0)rates[k]=raw[k]
 }
 const otherLimit=Number(env.CREATIVE_MONTHLY_OTHER_LIMIT||0)
 return {perMinute:3,day:live?5000:200,month:live?5000:2000,rates,
  otherLimit:Number.isSafeInteger(otherLimit)&&otherLimit>0?otherLimit:0,
  enabled:env.CREATIVE_SPEND_APPROVED===(live?"production":"preview")&&!!env.OPENAI_API_KEY&&
    !!env.CREATIVE_RATES_VALID_UNTIL&&Date.parse(env.CREATIVE_RATES_VALID_UNTIL)>Date.now()}
}
export function checkReservation(kind:Kind,usage:Usage,images:number,policy:ReturnType<typeof budget>){
 const cost=policy.rates[kind]
 if(!policy.enabled||!cost)return "Generation disabled"
 if(usage.minute>=policy.perMinute)return "Rate limit reached"
 if(usage.day+cost>policy.day||usage.month+cost>policy.month)return "Spending limit reached"
 if(kind==="video")return usage.videos<1?"Separate video credit required":null
 if(kind==="image"||kind==="edit")return usage.images>=images?"Monthly image credits used":null
 return usage.other>=policy.otherLimit?"Monthly creative quota reached":null
}
