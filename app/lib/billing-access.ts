import {prisma} from "@/lib/prisma"
import {activeTier,limits,resourcesEnabled,type Account} from "./entitlements"
export function hasPaidAccess(account:Account,now=new Date()){
 return activeTier(account,now)!==null
}
export async function billingAccess(userId:string){
 const account=await prisma.billingAccount.findUnique({where:{userId},select:{plan:true,status:true,accessUntil:true}})
 const tier=activeTier(account)
 return {plan:tier??"free",paid:!!tier,limits:limits(resourcesEnabled()?tier:null),status:account?.status??"inactive",accessUntil:account?.accessUntil??null}
}
