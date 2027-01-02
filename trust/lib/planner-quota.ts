import {createHash} from "node:crypto"
import type {PrismaClient} from "@prisma/client"
import {dailyMemberLimit,dailyGlobalLimit} from "./model-planner.ts"
export async function reservePlannerQuota(prisma:PrismaClient,owner:string,date=new Date()){
 // Serialize the tiny quota ledger in its own transaction. Never keep a DB lock during model IO.
 const day=date.toISOString().slice(0,10)
 const subject=createHash("sha256").update(owner).digest("hex")
 return prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(81233992)`
  await tx.kseePlannerQuota.deleteMany({where:{day:{lt:day}}})
  const [global,mine]=await Promise.all([
   tx.kseePlannerQuota.findUnique({where:{day_subject:{day,subject:"global"}}}),
   tx.kseePlannerQuota.findUnique({where:{day_subject:{day,subject}}})
  ])
  if((global?.count||0)>=dailyGlobalLimit||(mine?.count||0)>=dailyMemberLimit)return false
  for(const key of ["global",subject])await tx.kseePlannerQuota.upsert({
   where:{day_subject:{day,subject:key}},create:{day,subject:key,count:1},update:{count:{increment:1}}
  })
  return true
 })
}
