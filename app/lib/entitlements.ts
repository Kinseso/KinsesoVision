export const tiers={
 essential:{name:"Personal",storageGB:10,cameras:1,days:7,images:5,team:0,advanced:false,analytics:"none",priority:false},
 professional:{name:"Professional",storageGB:50,cameras:3,days:30,images:20,team:0,advanced:true,analytics:"basic",priority:true},
 premium:{name:"Business",storageGB:150,cameras:10,days:90,images:50,team:5,advanced:true,analytics:"advanced",priority:true}
} as const
export type Tier=keyof typeof tiers
export type Account={plan:string,status:string,accessUntil:Date|null}|null
export function activeTier(account:Account,now=new Date()):Tier|null{
 if(!account||!Object.hasOwn(tiers,account.plan)||!["active","trialing"].includes(account.status)||
    !account.accessUntil||!(account.accessUntil.getTime()>now.getTime()))return null
 return account.plan as Tier
}
export function resourcesEnabled(env=process.env){
 return env.VERCEL_ENV==="production"?
   env.VERCEL_GIT_COMMIT_REF==="main"&&env.KINSESO_RESOURCE_COSTS_APPROVED==="true":
   env.VERCEL_ENV==="preview"&&env.VERCEL_GIT_COMMIT_REF==="trustcloud-development"&&env.KINSESO_BILLING_MODE==="test"
}
export function limits(tier:Tier|null,env=process.env){
 const base=tier?tiers[tier]:{name:"Free",storageGB:0,cameras:0,days:0,images:0,team:0,advanced:false,analytics:"none",priority:false}
 const value={...base}
 if(tier&&env.KINSESO_PLAN_LIMITS){
  const settings=JSON.parse(env.KINSESO_PLAN_LIMITS)[tier]??{}
  for(const key of ["storageGB","cameras","days","images","team"] as const){
   const n=settings[key]
   if(n===undefined)continue
   if(!Number.isSafeInteger(n)||n<0||n>base[key]||(n===0&&["days","storageGB","cameras"].includes(key)))throw Error("Invalid plan configuration")
   value[key]=n
  }
 }
 return {...value,storageBytes:value.storageGB*1_000_000_000}
}
export type Limits=ReturnType<typeof limits>
