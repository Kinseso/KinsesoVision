import {rateDefaults} from "./recording-cost.ts"
import {z} from "zod"
import {tiers,type Tier} from "./entitlements.ts"
import {monthlyPence} from "./subscription-summary.ts"

const count=z.number().int().min(0)
const label=z.string().trim().min(1).max(64).regex(/^[\p{L}\p{N} .&'()-]+$/u)
const tier=z.object({
 name:label,pence:count.min(50).max(100000),period:z.enum(["month","year"]),
 eventMinutes:count.min(1).max(1440).default(5),storageGB:count.min(1).max(1000),cameras:count.min(1).max(50),days:count.min(1).max(365),
 images:count.max(1000),team:count.max(50),advanced:z.boolean(),analytics:z.enum(["none","basic","advanced"]),
 premiumModels:z.boolean().default(false),priority:z.boolean(),available:z.boolean(),recording:z.boolean(),arrival:z.boolean(),creative:z.boolean(),
 voice:count.max(5000),text:count.max(5000)
}).strict()
export const schema=z.object({
 plans:z.object({essential:tier,professional:tier,premium:tier}).strict(),
 mediaRates:z.object({
  storageMicrosUSD:count.min(1).max(1000000),egressMicrosUSD:count.max(1000000),
  writeCentsPerMillion:count.max(100000),readCentsPerMillion:count.max(100000),
  segmentSeconds:count.min(1).max(600),usdToPence:count.min(1).max(500),
  reservePercent:count.max(100),targetMarginPercent:count.max(95),monthlyOverheadPence:count.max(1000000)
 }).strict().default(rateDefaults),
 approvedRevision:count.default(0),
 trialDays:count.max(90),trialEligible:z.boolean(),maintenance:z.boolean(),checkout:z.boolean(),
 upgrades:z.boolean(),downgrades:z.boolean(),promotionCodes:z.boolean(),coupon:z.string().regex(/^[a-zA-Z0-9_-]{0,80}$/),
 alerts:z.boolean(),storageAlert:count.min(1).max(100),creativeEnabled:z.boolean(),
 ai:z.object({provider:z.enum(["openai","disabled"]),textModel:z.enum(["gpt-4.1-mini","gpt-4.1-nano","gemini-2.5-flash","disabled"]),
  transcriptionModel:z.enum(["disabled","whisper-1"]).default("disabled"),imageModel:z.enum(["gpt-image-2","gpt-image-2.6-flare","gpt-image-1","gpt-image-1-mini","disabled"]),voiceModel:z.enum(["gpt-4o-mini-tts","tts-1","eleven_multilingual_v2","disabled"]),videoModel:z.enum(["disabled","sora-2","veo-3.0-generate-001","gen4_turbo"]),
  dailyPence:count.max(5000),monthlyPence:count.max(5000),perMinute:count.min(1).max(10)}).strict(),
 packages:z.array(z.object({name:label,kind:z.enum(["image","video","text","voice"]),credits:count.min(1).max(500),pence:count.min(50).max(100000)}).strict()).max(12),
 monthlyCostPence:count.max(100000000).nullable()
}).strict().refine(s=>!(s.promotionCodes&&s.coupon),"Choose one promotion method")
export type Settings=z.infer<typeof schema>
export const tierKeys=Object.keys(tiers) as Tier[]
export function defaults(live=false):Settings{
 const plan=(key:Tier)=>({...tiers[key],eventMinutes:key==="essential"?10:5,pence:monthlyPence[key],period:"month" as const,available:true,premiumModels:false,recording:true,arrival:true,creative:true,voice:0,text:0})
 return {plans:{essential:plan("essential"),professional:plan("professional"),premium:plan("premium")},
  mediaRates:{...rateDefaults},approvedRevision:0,trialDays:14,trialEligible:true,maintenance:false,checkout:true,upgrades:true,downgrades:true,
  promotionCodes:false,coupon:"",alerts:true,storageAlert:80,creativeEnabled:false,
  ai:{provider:"openai",textModel:"gpt-4.1-mini",transcriptionModel:"disabled",imageModel:"gpt-image-2",voiceModel:"gpt-4o-mini-tts",videoModel:"disabled",perMinute:3,
   dailyPence:live?5000:200,monthlyPence:live?5000:2000},packages:[],monthlyCostPence:null}
}
export function validate(input:unknown,live:boolean){
 const s=schema.parse(input)
 if(!live&&(s.ai.dailyPence>200||s.ai.monthlyPence>2000))throw Error("Development budget ceiling exceeded")
 if(new Set(tierKeys.map(k=>s.plans[k].name.toLowerCase())).size!==3)throw Error("Duplicate name")
 return s
}
// Keep existing public pilot accounts usable while paid resources are closed.
// These limits are scoped to TrustCloud and never grant paid Studio credits.
export function pilotAllowance(s:Settings){
 return {...allowance(s,null),name:"Free pilot",recording:true,arrival:true,advanced:true,
   cameras:5,storageBytes:96_000_000,days:30}
}
export function allowance(s:Settings,tier:Tier|null){
 if(!tier)return {name:"Free",storageGB:0,storageBytes:0,cameras:0,days:0,images:0,team:0,advanced:false,analytics:"none",priority:false,premiumModels:false,recording:false,arrival:false,creative:false,voice:0,text:0}
 const p=s.plans[tier]
 return {...p,storageBytes:p.recording?p.storageGB*1e9:0,cameras:p.recording?p.cameras:0}
}
