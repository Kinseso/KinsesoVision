// Dedicated test receiver. No provider tokens, account lookups or billing writes.
import {createHash,createHmac,timingSafeEqual} from "node:crypto"

const hash=value=>createHash("sha256").update(value).digest("hex")
const targets={payments:"payment",mandates:"mandate",subscriptions:"subscription",billing_requests:"billing_request"}
const reply=status=>new Response(null,{status,headers:{"Cache-Control":"no-store"}})

export async function receive(request,env,save){
  if(new URL(request.url).pathname!=="/api/billing/webhook")return reply(404)
  if(request.method!=="POST")return reply(405)
  const h=request.headers
  if(h.get("origin")!=="https://api-sandbox.gocardless.com")return reply(403)
  if(h.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply(415)
  // A replay key can never satisfy a dashboard delivery or populate its ledger.
  const replay=h.get("x-kinseso-rehearsal")
  if(replay!==null && replay!=="1")return reply(400)
  const key=replay?env.BACS_QA_REPLAY_KEY:env.GOCARDLESS_SANDBOX_WEBHOOK_SECRET
  if(!key || key.length<16 || env.BACS_QA_REPLAY_KEY===env.GOCARDLESS_SANDBOX_WEBHOOK_SECRET)return reply(503)
  const supplied=h.get("webhook-signature")||""
  if(!/^[a-f0-9]{64}$/i.test(supplied))return reply(498)
  if(Number(h.get("content-length"))>262144)return reply(413)
  let length=0
  const chunks=[]
  if(!request.body)return reply(400)
  for await(const chunk of request.body){
    length+=chunk.length
    if(length>262144)return reply(413)
    chunks.push(chunk)
  }
  const raw=Buffer.concat(chunks)
  const mac=createHmac("sha256",key).update(raw).digest()
  if(!timingSafeEqual(mac,Buffer.from(supplied,"hex")))return reply(498)
  let events
  try{events=JSON.parse(raw.toString("utf8")).events}catch{return reply(400)}
  if(!Array.isArray(events) || !events.length || events.length>250)return reply(400)
  const batch=[]
  for(const e of events){
    if(!/^EV[A-Za-z0-9_-]{2,98}$/.test(e?.id)||typeof e.resource_type!=="string"||
      typeof e.action!=="string"||!/^[a-z_]{1,64}$/.test(e.action))return reply(400)
    if(!Object.hasOwn(targets,e.resource_type))continue
    const target=e.links?.[targets[e.resource_type]]
    if(typeof target!=="string"||!/^[a-zA-Z0-9_-]{4,100}$/.test(target))return reply(400)
    batch.push({event:hash(e.id),resource:hash(target),kind:e.resource_type,action:e.action})
  }
  if(!batch.length)return reply(204)
  try{
    const n=await save(replay?"replay":"sandbox",batch)
    if(!Number.isInteger(n)||n<0||n>batch.length)return reply(503)
    return reply(200)
  }catch{return reply(503)}
}

export default {
  async fetch(request){
    return receive(request,process.env,async(source,records)=>{
      const db=process.env.BACS_RECEIVER_DB
      const url=new URL(db)
      if(url.protocol!=="postgresql:"||url.hostname!=="ep-old-wind-abtvy4ux.eu-west-2.aws.neon.tech"||
          url.username!=="kinseso_bacs_receiver"||url.pathname!=="/neondb")throw Error()
      const r=await fetch("https://"+url.hostname+"/sql",{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(5000),
        headers:{"Content-Type":"application/json","Neon-Connection-String":db},
        body:JSON.stringify({query:"SELECT kinseso_bacs_qa.accept_events($1,$2::jsonb) as n",
          params:[source,JSON.stringify(records)]})
      })
      if(!r.ok)throw Error()
      return Number((await r.json()).rows[0].n)
    })
  }
}
