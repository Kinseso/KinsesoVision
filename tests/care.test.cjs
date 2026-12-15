const test=require("node:test"),assert=require("node:assert/strict")
const {datePlus,summary,schedule,totalPence,days,needs}=require("../app/health-care/plan.ts")
const {protect,restore}=require("../app/health-care/file.ts")
const plan={type:"Home visits",start:"2028-02-23",end:"2028-03-07",days,needs:[needs[0],needs[3]],visits:{slots:["Morning","Evening"],minutes:45}}
test("care period includes leap day, counts selected weekdays, visits and fees",()=>{
 assert.equal(datePlus(plan.start,13),plan.end)
 assert.equal(datePlus("2027-02-29",0),"")
 assert.equal(datePlus("",13),"")
 assert.deepEqual(summary(schedule.parse(plan)),{span:14,count:14,visits:28,hours:21})
 assert.equal(summary({...plan,days:days.slice(0,5)}).count,10)
 for(const [basis,price] of [["Hour",42100],["Visit",56100],["Day or night",28100],["Whole period",2100]])
  assert.equal(totalPence(plan,2000,basis,100),price)
 const live=schedule.parse({...plan,type:"Live-in care",visits:null})
 assert.equal(totalPence(live,10000,"Day or night",0),140000)
 assert.equal(totalPence(live,10000,"Hour",0),null)
})
test("care plans reject unscheduled days, inconsistent visits, extra personal data and unknown services",()=>{
 for(const update of [{days:[]},{needs:[]},{days:["Mon","Mon"]},{end:"2028-01-01"},{end:"2030-03-01"},{start:"2028-02-31"},{days:["Tue"],end:plan.start},{name:"X"},{needs:["unknown"]},{visits:null},{type:"Live-in care"},{visits:{slots:[],minutes:30}}])
  assert.equal(schedule.safeParse({...plan,...update}).success,false)
})
test("encrypted private backups, agency requests and responses are separate and authenticated",async()=>{
 const id=crypto.randomUUID(),secret=crypto.randomUUID(),offer={agency:"Sample",total:64000}
 const req={kind:"request",id,plan}
 for(const data of [req,{id,plan,person:"Dad",quotes:[offer]},{kind:"quote",id,plan,offer}]){
  const file=await protect(data,secret)
  assert.deepEqual(await restore(file,secret),data)
  const raw=new Uint8Array(await file.arrayBuffer())
  assert.equal(Buffer.from(raw).includes(Buffer.from(plan.start)),false)
  raw[raw.length-1]^=1
  await assert.rejects(restore(new Blob([raw]),secret))
  await assert.rejects(restore(file,crypto.randomUUID()))
 }
 await assert.rejects(protect({...req,person:"Dad"},secret))
 await assert.rejects(protect({...req,quotes:[offer]},secret))
 await assert.rejects(protect(req,"short"))
})
