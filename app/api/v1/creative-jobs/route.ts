import {randomUUID} from "node:crypto"
import {category,type Category} from "@/app/lib/creative/credits"
import {after} from "next/server"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import {prisma} from "@/lib/prisma"
import {current} from "@/app/lib/config-store"
import {allowance as entitlement} from "@/app/lib/business-settings"
import {activeTier,resourcesEnabled} from "@/app/lib/entitlements"
import {budget,checkReservation,requestSchema,pcmAudio,kinds,type Usage} from "@/app/lib/creative/policy"
import {generate,configured,modelFor,authorised,vendor,premium} from "@/app/lib/creative/provider"
import type {Prisma} from "@prisma/client"

export const runtime="nodejs"
export const dynamic="force-dynamic"
export const maxDuration=180
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
type Tx=Prisma.TransactionClient
async function usage(tx:Tx,user:string){
 const [row]=await tx.$queryRaw<Usage[]>`
 SELECT coalesce(sum(greatest(j.pence,coalesce(c.actual,0))) FILTER(WHERE j.created>=date_trunc('day',now(),'UTC')),0)::int AS day,
 coalesce(sum(greatest(j.pence,coalesce(c.actual,0))) FILTER(WHERE j.created>=date_trunc('month',now(),'UTC')),0)::int AS month,
 count(*) FILTER(WHERE j.owner=${user} AND NOT coalesce(u.supplemental,false) AND kind IN ('image','edit','cutout') AND j.created>=date_trunc('month',now(),'UTC'))::int AS images,
 count(*) FILTER(WHERE j.owner=${user} AND NOT coalesce(u.supplemental,false) AND kind NOT IN ('image','edit','cutout','video','voice') AND j.created>=date_trunc('month',now(),'UTC'))::int AS other,
 count(*) FILTER(WHERE j.owner=${user} AND NOT coalesce(u.supplemental,false) AND kind='voice' AND j.created>=date_trunc('month',now(),'UTC'))::int AS voice,
 count(*) FILTER(WHERE j.owner=${user} AND j.created>now()-interval '1 minute')::int AS minute,
 (SELECT coalesce(sum(credits),0) FROM "CreativeVideoPurchases" WHERE owner=${user})::int -
 count(*) FILTER(WHERE j.owner=${user} AND NOT coalesce(u.supplemental,false) AND kind='video')::int AS videos
 FROM "CreativeJobs" j LEFT JOIN "StudioUsage" u ON u.owner=j.owner AND u.job=j.id
 LEFT JOIN "StudioCharges" c ON c.reference=u.reference`
 const credits=await tx.$queryRaw<{category:Category,balance:number}[]>`
    SELECT category,sum(n)::int AS balance FROM (
     SELECT category,credits AS n FROM "StudioCredits" WHERE owner=${user}
     UNION ALL SELECT category,-1 AS n FROM "StudioUsage" WHERE owner=${user} AND supplemental
    ) credits GROUP BY category`
 const extra={image:0,text:0,voice:0,video:0}
 for(const c of credits)extra[c.category]=c.balance
 return {...row,extra}
}
async function allowance(tx:Tx,userId:string,settings:Awaited<ReturnType<typeof current>>["settings"]){
 const tier=resourcesEnabled()?activeTier(await tx.billingAccount.findUnique({where:{userId}})):null
 return tier&&settings.plans[tier].creative?entitlement(settings,tier):null
}
async function handle(req:Request){
 const user=(await getServerSession(authOptions))?.user as {id?:string}|undefined
 const owner=user?.id
 if(!owner)return reply({error:"Sign in required"},401)
 const url=new URL(req.url),id=url.searchParams.get("id")
 if(req.method!=="GET"&&req.headers.get("origin")!==url.origin)return reply({error:"Invalid origin"},403)
 const {settings,revision}=await current()
 const policy=budget()
 policy.enabled=policy.enabled&&settings.creativeEnabled&&!settings.maintenance&&settings.ai.provider==="openai"
 policy.day=Math.min(policy.day,settings.ai.dailyPence)
 policy.month=Math.min(policy.month,settings.ai.monthlyPence)
 policy.perMinute=settings.ai.perMinute
 const offers:Record<string,{quote:string,provider:string,model:string}>={}
 const verified=JSON.parse(process.env.CREATIVE_MODEL_MAX_PENCE||"{}")
 for(const kind of kinds){
  const model=modelFor(kind,settings.ai)
  const cost=verified[model]?.[kind]
  if((kind==="cutout"&&model==="gpt-image-2")||!policy.enabled||!authorised(model)||!Number.isSafeInteger(cost)||cost<=0||cost>policy.day){
   delete policy.rates[kind];continue
  }
  policy.rates[kind]=cost
  offers[kind]={model,provider:vendor(model),quote:[revision,kind,model,cost].join("/")}
 }
 const [tables]=await prisma.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('"CreativeJobs"') IS NOT NULL AND to_regclass('"CreativeVideoPurchases"') IS NOT NULL AS ready`
 if(req.method==="GET"&&id){
  if(!tables.ready)return reply({error:"Unavailable"},404)
  const [file]=await prisma.$queryRaw<{mime:string,asset:Uint8Array}[]>`SELECT mime,asset FROM "CreativeJobs" WHERE owner=${owner} AND id=${id} AND state='ready'`
  if(!file?.asset)return reply({error:"Unavailable"},404)
  return new Response(new Uint8Array(file.asset),{headers:{"Content-Type":file.mime,"Cache-Control":"private, no-store",
    "Content-Security-Policy":"default-src 'none'; sandbox","X-Content-Type-Options":"nosniff","Content-Disposition":"inline; filename=AI-generated"}})
 }
 if(req.method==="DELETE"){
  if(!id||!tables.ready)return reply({error:"Unavailable"},404)
  const used=await prisma.$queryRaw`SELECT 1 FROM "StudioProjects" WHERE owner=${owner} AND
    (body->>'music'=${id} OR EXISTS (SELECT 1 FROM jsonb_array_elements(body->'scenes') AS s WHERE s->>'media'=${id} OR s->>'voice'=${id})) LIMIT 1`
  if((used as unknown[]).length)return reply({error:"Detach from projects first"},409)
  await prisma.$executeRaw`UPDATE "CreativeJobs" SET state='deleted' ,asset=NULL WHERE owner=${owner} AND id=${id}`
  return reply({deleted:true})
 }
 if(req.method==="GET"){
  const plan=await allowance(prisma,owner,settings)
  if(!plan?.premiumModels)for(const kind of kinds){
   if(premium(modelFor(kind,settings.ai))){delete offers[kind];delete policy.rates[kind]}
  }
  const counts=tables.ready?await usage(prisma,owner):null
  const jobs=tables.ready?await prisma.$queryRaw`SELECT id,kind,pence,mime,created,CASE WHEN state='running' AND created<now()-interval '5 minutes' THEN 'interrupted' ELSE state END AS state FROM "CreativeJobs" WHERE owner=${owner} AND state!='deleted' ORDER BY created DESC LIMIT 20`:[]
  return reply({jobs,extra:counts?.extra,offers,textLimit:plan?.text??0,textUsed:counts?.other??0,voiceLimit:plan?.voice??0,voiceUsed:counts?.voice??0,enabled:!!plan&&tables.ready&&policy.enabled,rates:policy.rates,
    imageLimit:plan?.images??0,imagesUsed:counts?.images??0,videoCredits:counts?.videos??0})
 }
 if(!tables.ready||!policy.enabled)return reply({error:"Generation is disabled"},503)
 if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>2700000)return reply({error:"Unsupported request"},400)
 const parsed=requestSchema.safeParse(await req.json().catch(()=>null))
 if(!parsed.success)return reply({error:"Review the prompt, source file, rights and consent."},400)
 const input=parsed.data
 if(input.audio)try{pcmAudio(input.audio)}catch{return reply({error:"Use a mono 16-bit 16 kHz PCM WAV."},400)}
 if(input.image){
  const bytes=Buffer.from(input.image.split(",")[1],"base64")
  if(bytes.length>1900000||!(input.image.startsWith("data:image/png;")?bytes.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex")):bytes.subarray(0,3).equals(Buffer.from("ffd8ff","hex"))))return reply({error:"Unsupported photo"},400)
 }
 const offer=offers[input.kind]
 if(!offer||input.quote!==offer.quote)return reply({error:"Rate or model changed. Refresh and review."},409)
 if(offer.provider==="Runway"&&(!input.image||input.prompt.length>1000))return reply({error:"Runway needs a photo and up to 1000 characters."},400)
 // Reserve a conservative upper bound before any outbound work. A lost response
 // or interrupted process never replays a billable call or frees the reserve.
 const outcome=await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(81233992)`
  const plan=await allowance(tx,owner,settings)
  if(!plan||(!plan.premiumModels&&premium(offer.model)))return reply({error:"Subscription required"},403)
  const [existing]=await tx.$queryRaw`SELECT id FROM "CreativeJobs" WHERE owner=${owner} AND id=${input.requestId}` as {id:string}[]
  if(existing)return reply(existing)
  const totals=await usage(tx,owner)
  if(input.kind==="voice")totals.other=totals.voice??0
  policy.otherLimit=input.kind==="voice"?plan.voice:plan.text
  const group=category(input.kind)
  const needsExtra=group==="video"?totals.videos<1:group==="image"?totals.images>=plan.images:totals.other>=policy.otherLimit
  const supplemental=needsExtra&&totals.extra[group]>0
  if(supplemental){
   if(group==="video")totals.videos=1
   if(group==="text"||group==="voice")policy.otherLimit=totals.other+1
  }
  const reason=checkReservation(input.kind,totals,supplemental?totals.images+1:plan.images,policy)
  if(reason)return reply({error:reason},429)
  await tx.$executeRaw`INSERT INTO "CreativeJobs"(id,owner,kind,pence) VALUES(${input.requestId},${owner},${input.kind},${policy.rates[input.kind]})`
  await tx.$executeRaw`INSERT INTO "StudioUsage"(reference,owner,job,model,category,supplemental)
   VALUES(${randomUUID()}::uuid,${owner},${input.requestId},${offer.model},${group},${supplemental})`
  return null
 })
 if(outcome)return outcome
 after(async()=>{
  try{
   const fresh=budget()
   if((await current()).revision!==revision||!fresh.enabled||!authorised(offer.model)||JSON.parse(process.env.CREATIVE_MODEL_MAX_PENCE||"{}")[offer.model]?.[input.kind]!==policy.rates[input.kind]||!await allowance(prisma,owner,settings))throw Error()
   const result=await generate(configured(settings.ai),input)
   await prisma.$executeRaw`UPDATE "CreativeJobs" SET state='ready',asset=${result.bytes},mime=${result.mime} WHERE owner=${owner} AND id=${input.requestId} AND state='running'`
  }catch{
   await prisma.$executeRaw`UPDATE "CreativeJobs" SET state='failed' WHERE owner=${owner} AND id=${input.requestId} AND state='running'`
  }
 })
 return reply({id:input.requestId},202)
}
async function route(req:Request){
 try{return await handle(req)}catch{return reply({error:"Creative service unavailable"},503)}
}
export {route as GET,route as POST,route as DELETE}
