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
