// Disposable loopback PostgreSQL only. No live provider and no production records.
import assert from "node:assert/strict"
import {PrismaClient} from "@prisma/client"
import {reservePlannerQuota} from "../trust/lib/planner-quota.ts"
import {dailyMemberLimit,dailyGlobalLimit} from "../trust/lib/model-planner.ts"
const url=new URL(process.env.DATABASE_URL||"invalid:")
if(process.env.TRUSTCLOUD_DISPOSABLE_POSTGRES!=="yes"||url.hostname!=="127.0.0.1"||url.port!=="55437"||url.pathname!=="/postgres"||process.env.VERCEL)throw Error("Requires isolated loopback PostgreSQL fixture")
const db=new PrismaClient()
try{
 const day=new Date("2030-01-01T12:00:00Z"),next=new Date("2030-01-02T12:00:00Z")
 const owner="synthetic-member-a"
 const same=await Promise.all(Array.from({length:8},()=>reservePlannerQuota(db,owner,day)))
 assert.equal(same.filter(Boolean).length,dailyMemberLimit)
 let total=same.filter(Boolean).length
 for(let batch=0;batch<7;batch++){
  const requests=Array.from({length:9},(_,n)=>reservePlannerQuota(db,"synthetic-member-"+(batch*3+Math.floor(n/3)),day))
  total+=(await Promise.all(requests)).filter(Boolean).length
 }
 assert.equal(total,dailyGlobalLimit)
 const rows=await db.kseePlannerQuota.findMany({where:{day:"2030-01-01"}})
 assert.equal(rows.find(r=>r.subject==="global").count,dailyGlobalLimit)
 assert.equal(rows.filter(r=>r.subject!=="global").reduce((a,r)=>a+r.count,0),dailyGlobalLimit)
 assert(rows.filter(r=>r.subject!=="global").every(r=>r.count<=dailyMemberLimit&&/^[a-f0-9]{64}$/.test(r.subject)))
 assert(rows.every(r=>Object.keys(r).sort().join(",")==="count,day,subject"))
 assert.equal(await reservePlannerQuota(db,"synthetic-new",day),false)
 assert.equal(await reservePlannerQuota(db,owner,next),true)
 assert.equal((await db.kseePlannerQuota.findMany({where:{day:"2030-01-01"}})).length,0)
 assert.equal((await db.kseePlannerQuota.findUnique({where:{day_subject:{day:"2030-01-02",subject:"global"}}})).count,1)
 console.log("Isolated PostgreSQL quota: concurrent per-member/global cap, hashed ledger and UTC-day cleanup passed; no model calls.")
}finally{await db.$disconnect()}
