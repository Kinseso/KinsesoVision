import {prisma} from "@/lib/prisma"
export const paidPlans = ["essential","professional","premium"] as const
export function hasPaidAccess(account:{plan:string,status:string,accessUntil:Date|null}|null, now=new Date()){
 return !!account && paidPlans.some(p=>p===account.plan) &&
 (account.status==="active"||account.status==="trialing") &&
 !!account.accessUntil && account.accessUntil.getTime()>now.getTime()
}
export async function billingAccess(userId:string){
 const account=await prisma.billingAccount.findUnique({where:{userId},select:{plan:true,status:true,accessUntil:true}})
 return {plan:hasPaidAccess(account)?account!.plan:"free",paid:hasPaidAccess(account),status:account?.status??"inactive",accessUntil:account?.accessUntil??null}
}
