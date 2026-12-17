import {z} from "zod"
import {reference} from "./references.ts"
type Row=Record<string,any>
type DB=(sql:string,...values:any[])=>D1PreparedStatement
type Config={push?:{event:(owner:string,type:"delivery")=>void};STRIPE_KEY?:string;STRIPE_SECRET?:string;LOCAL_COURIERS?:string}
const area=z.string().trim().toUpperCase().regex(/^[A-Z]{1,2}\d[A-Z0-9]?$/)
const text=z.string().trim().min(1).max(120)
const money=z.number().int().min(0).max(25000)
function deny(status:number,message:string):never{throw {status,message}}
const code=()=>crypto.randomUUID().replaceAll("-","").slice(0,16)
const hexTracking=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,"0")).join("").toUpperCase()

// Request history retains the last 30 transitions. Use the absolute revision so
// a reference doesn't change when older entries fall off or checkout expires.
function deliveryStatus(row:Row,body:Row){
 const trackingNumber=reference("KIN",body.tracking)
 const quote=(revision:number)=>"SHP-"+trackingNumber.slice(4)+"-"+revision
 const entries:Row[]=body.history||[{state:"Open",time:row.created}]
 let current=body.quoteRevision
 const history=entries.map(({state,time,total,event},i)=>{
  if(state==="Quoted"&&total){
   const revision=row.rev-entries.length+1+i
   current=revision
   return {state,time,total,quoteReference:quote(revision)}
  }
  return {state,time,total,...(event?{event}:{})}
 })
 return {trackingNumber,kind:body.kind,state:row.state,history,...(body.refund?{refund:body.refund}:{}),
  ...(body.total?{quoteReference:quote(current??0)}:{})}
}

export async function ensureJobs(q:DB){
 await q("CREATE TABLE IF NOT EXISTS local_jobs(id TEXT PRIMARY KEY, owner TEXT, courier TEXT, area TEXT, state TEXT, rev INTEGER, body TEXT, created INTEGER)").run()
 await q("CREATE UNIQUE INDEX IF NOT EXISTS local_tracking ON local_jobs(json_extract(body,'$.tracking'))").run()
 await q("CREATE UNIQUE INDEX IF NOT EXISTS local_market_order ON local_jobs(owner,json_extract(body,'$.marketOrder')) WHERE json_extract(body,'$.marketOrder') IS NOT NULL").run()
}

// An Express checkout holds one place until its signed expiry or completion.
// The pilot serializes these checks and all writes under its transaction lock.
export async function checkCapacity(q:DB,user:string){
 await ensureJobs(q)
 const count=await q(`SELECT
  (SELECT count(*) FROM local_jobs WHERE owner=? AND state NOT IN ('Delivered','Cancelled','Returned'))+
  (SELECT count(*) FROM records WHERE tenant=? AND kind='shop_orders' AND json_extract(body,'$.status')='Awaiting test payment' AND json_extract(body,'$.express') IS NOT NULL) AS n`,user,user).first("n")
 if(Number(count)>=5)deny(409,"Finish or cancel an active request first")
}

// Use a server-generated job ID, never the buyer-supplied order token. Insert
// only if this transaction won the order revision check in the payment batch.
export function prepaidJob(q:DB,user:string,order:Row,jobId:string,now:number,simulated=false){
 const body={...order.express,kind:"Express",marketOrder:order.id,marketQuote:order.quoteReference,
  tracking:hexTracking(),limit:0,paid:simulated?"Simulated":"Marketplace test",invite:code(),pin:code().slice(0,8),
  history:[{state:"Open",time:now}]}
 return q(`INSERT INTO local_jobs(id,owner,courier,area,state,rev,body,created)
 SELECT ?,?,NULL,?,'Open',0,?,? FROM records WHERE tenant=? AND kind='shop_orders'
 AND id=? AND json_extract(body,'$.deliveryId')=?`,
 jobId,user,body.zone,JSON.stringify(body),now,user,order.id,jobId)
}

export async function withDeliveries(q:DB,user:string,orders:Row[]){
 const linked=orders.filter(o=>o.deliveryId)
 if(!linked.length)return orders
 const jobs=await q(`SELECT state,body,id FROM local_jobs WHERE owner=? AND id IN (${linked.map(()=>"?").join(",")})`,user,...linked.map(o=>o.deliveryId)).all<Row>()
 const found=new Map(jobs.results.map(j=>[j.id,j]))
 return orders.map(order=>{
  const job=found.get(order.deliveryId)
  if(!job)return order
  const b=JSON.parse(job.body)
  if(b.marketOrder!==order.id)return order
  return {...order,delivery:{state:job.state,trackingNumber:reference("KIN",b.tracking),refund:b.refund}}
 })
}

export async function refundQueue(q:DB,reviewer:string){
 const rows=await q(`SELECT j.id,j.rev,j.owner,j.courier,j.state,r.body FROM local_jobs j
 JOIN records r ON r.tenant=j.owner AND r.kind='shop_orders' AND r.id=json_extract(j.body,'$.marketOrder')
 AND json_extract(r.body,'$.deliveryId')=j.id
 WHERE json_extract(j.body,'$.refund')='Review requested' ORDER BY j.created LIMIT 60`).all<Row>()
 return rows.results.map(({id,rev,owner,courier,state,body})=>{
  const {quoteReference,total}=JSON.parse(body)
  return {id,rev,state,quoteReference,total,self:owner===reviewer||courier===reviewer}
 })
}

export async function localJobs(q:DB,e:Config,user:string,action:string,data:Row,origin:string){
 await ensureJobs(q)
 await q("CREATE TABLE IF NOT EXISTS local_staff(id TEXT PRIMARY KEY, area TEXT, name TEXT)").run()
 await q("CREATE TABLE IF NOT EXISTS local_customers(id TEXT PRIMARY KEY, customer TEXT UNIQUE)").run()
 const stripe=!!e.STRIPE_KEY?.startsWith("sk_test_")&&!!e.STRIPE_SECRET
 const staff=user?await q("SELECT area,name FROM local_staff WHERE id=?",user).first<Row>():null
 await q("CREATE TABLE IF NOT EXISTS local_reviews(seq INTEGER PRIMARY KEY, id TEXT, area TEXT, name TEXT, active INTEGER, reviewer TEXT, updated INTEGER)").run()
 await q("CREATE INDEX IF NOT EXISTS review_by_person ON local_reviews(id,seq)").run()
 const allowed=(id:string)=>!!e.LOCAL_COURIERS?.split(",").some(x=>x.trim()===id)
 const latest=(id:string)=>q("SELECT * FROM local_reviews WHERE id=? ORDER BY seq DESC LIMIT 1",id).first<Row>()
 const decision=staff?await latest(user):null
 const approved=!!staff&&(decision?decision.active===1:allowed(user))
 if(action==="review"){
  if(Object.keys(data).length){
   const input=z.object({id:z.string().min(1),area,name:text,seq:z.number().int(),approve:z.boolean()}).parse(data)
   if(input.id===user)deny(403,"A different administrator must review your profile")
   const profile=await q("SELECT * FROM local_staff WHERE id=?",input.id).first<Row>()
   if(!profile||profile.area!==input.area||profile.name!==input.name||((await latest(input.id))?.seq??0)!==input.seq)deny(409,"Profile changed. Refresh before reviewing.")
   await q("INSERT INTO local_reviews(id,area,name,active,reviewer,updated) VALUES(?,?,?,?,?,?)",input.id,input.area,input.name,Number(input.approve),user,Date.now()).run()
  }
  const rows=(await q("SELECT s.*,r.seq,r.active,r.updated FROM local_staff s LEFT JOIN local_reviews r ON r.seq=(SELECT MAX(seq) FROM local_reviews WHERE id=s.id) ORDER BY s.area,s.name").all<Row>()).results
  return rows.map(r=>({id:r.id,name:r.name,area:r.area,seq:r.seq??0,updated:r.updated,self:r.id===user,status:r.active===0?"Suspended":(r.active===1||(!r.seq&&allowed(r.id)))?"Approved":"Pending"}))
 }
 const now=Date.now()
 if(action==="track"){
  const number=z.string().max(40).parse(data.trackingNumber).toUpperCase().replace(/[\s-]/g,"")
  const match=/^KIN([0-9A-F]{16})$/.exec(number)??/^SHP([0-9A-F]{16})(0|[1-9]\d{0,14})$/.exec(number)
  if(!match)deny(400,"Enter a KIN tracking number or an SHP quote reference.")
  const row=await q("SELECT state,rev,created,body FROM local_jobs WHERE json_extract(body,'$.tracking')=? AND (owner=? OR courier=?)",match![1],user,user).first<Row>()
  if(!row)deny(404,"No matching delivery on this account.")
  const body=JSON.parse(row!.body)
  const delivery=deliveryStatus(row!,body)
  if(!match![2])return delivery
  // A revision belongs to this delivery only if it was actually quoted.
  const requested="SHP-"+delivery.trackingNumber.slice(4)+"-"+match![2]
  const current=delivery.quoteReference===requested
  const total=current?body.total:delivery.history.find(h=>h.quoteReference===requested)?.total
  if(!total)deny(404,"No matching delivery on this account.")
  return {...delivery,matchedQuote:{reference:requested,total,current}}
 }
 if(action==="list"){
  // Assign numbers to existing jobs once, without changing their approval revisions.
  await q("UPDATE local_jobs SET body=json_set(body,'$.tracking',hex(randomblob(8))) WHERE json_extract(body,'$.tracking') IS NULL AND (owner=? OR courier=?)",user,user).run()
  const jobs=(await q("SELECT * FROM local_jobs WHERE owner=? OR courier=? ORDER BY created DESC LIMIT 60",user,user).all<Row>()).results.map(row=>{
   const body=JSON.parse(row.body)
   const {pin,invite,session,checkout,customer,tracking,quoteRevision,marketOrder,reviewer,...details}=body
   const mine=row.owner===user
   return {id:row.id,mine,rev:row.rev,created:row.created,...details,...deliveryStatus(row,body),...(mine&&row.state==="Open"?{invite}:{}),...(mine&&row.state==="On the way"?{pin}:{})}
  })
  const pool=approved?(await q("SELECT id,body FROM local_jobs WHERE area=? AND state='Open' AND owner<>? ORDER BY created DESC LIMIT 30",staff!.area,user).all<Row>()).results.map(row=>{
   const {kind,zone,limit,fee}=JSON.parse(row.body)
   return {id:row.id,kind,zone,limit,fee}
  }):[]
  return {jobs,staff,approved,pool,stripe,account:user}
 }
 if(action==="register"){
  const name=text.max(40).parse(data.name),zone=area.parse(data.zone)
  if(staff&&(decision||!allowed(user))&&(staff.area!==zone||staff.name!==name)){
   await q("INSERT INTO local_reviews(id,area,name,active,reviewer,updated) VALUES(?,?,?,?,?,?)",user,zone,name,decision?.active===0?0:2,user,now).run()
  }
  await q("INSERT INTO local_staff VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,area=excluded.area",user,zone,name).run()
  return true
 }
 const id=z.string().uuid().parse(data.id)
 if(action==="create"){
  const input=z.object({kind:z.enum(["Shopping","Pickup"]),zone:area,from:text,to:text,items:text.max(600),limit:money}).parse(data)
  if(input.kind==="Pickup"?input.limit!==0:input.limit<1)deny(400,"Check your shopping limit")
  const existing=await q("SELECT owner,body FROM local_jobs WHERE id=?",id).first<Row>()
  if(existing){
   if(existing.owner!==user||Object.entries(input).some(([k,v])=>JSON.parse(existing.body)[k]!==v))deny(409,"Request already used")
   return true
  }
  await checkCapacity(q,user)
  const body={...input,tracking:hexTracking(),history:[{state:"Open",time:now}],fee:input.kind==="Shopping"?499:299,invite:code(),pin:code().slice(0,8)}
  await q("INSERT INTO local_jobs VALUES(?,?,NULL,?,'Open',0,?,?)",id,user,input.zone,JSON.stringify(body),now).run()
  return true
 }
 const job=await q("SELECT * FROM local_jobs WHERE id=?",id).first<Row>()
 if(!job)deny(404,"Request unavailable")
 const b=JSON.parse(job!.body),mine=user===job!.owner,assigned=user===job!.courier
 async function change(state:string,extra:Row={},courier=job!.courier,event?:string){
  if(state==="Quoted"&&extra.total)extra.quoteRevision=job!.rev+1
  const history=[...(b.history||[{state:"Open",time:job!.created}]),{state,time:now,total:extra.total??undefined,event}].slice(-30)
  const result=await q("UPDATE local_jobs SET state=?,body=?,courier=?,rev=rev+1 WHERE id=? AND rev=?",state,JSON.stringify({...b,...extra,history,updated:now}),courier,id,job!.rev).run()
  if(!result.meta.changes)deny(409,"Request changed. Refresh to review.")
  // Notify only the other participant after a successful revision. The
  // generic message never contains a PIN, quote, name or tracking number.
  if(state!=="Checkout"&&action!=="receipt"){
   const recipient=mine?job!.courier:job!.owner
   if(recipient&&recipient!==user)e.push?.event(recipient,"delivery")
  }
  return true
 }
 const state=job!.state
 if(action==="receipt"){
  const o=data.data.object
  if(!stripe||state!=="Checkout"||data.livemode!==false||o.livemode!==false||o.id!==b.session||o.customer!==b.customer||o.mode!=="payment"||o.client_reference_id!==job!.owner||o.amount_total!==b.total||o.currency!=="gbp")return false
  if(data.type==="checkout.session.expired"&&o.status==="expired"&&o.payment_status==="unpaid")return change("Quoted",{checkout:null,session:null})
  if(data.type==="checkout.session.completed"&&o.payment_status==="paid"&&o.status==="complete")return change("Approved",{checkout:null,paid:"Stripe test"})
  return false
 }
 if(action==="accept"){
  if(decision?.active===0||!staff||staff.area!==job!.area||mine||(!approved&&data.invite!==b.invite))deny(403,"Register for this area and check your invitation")
  if(state!=="Open")deny(409,"Already taken or cancelled")
  if(b.marketOrder)return change("Approved",{name:staff.name},user,"Courier assigned · prepaid")
  return change(b.kind==="Shopping"?"Accepted":"Quoted",{name:staff.name,total:b.kind==="Pickup"?b.fee:null},user)
 }
 if(action==="refundReview"){
  if(mine||assigned)deny(403,"A separate administrator must review this request")
  if(!b.marketOrder||b.refund!=="Review requested"||!["Cancelled","Returned"].includes(state)||data.rev!==job!.rev)
    deny(409,"Refresh the refund queue")
  const order=await q("SELECT body FROM records WHERE tenant=? AND kind='shop_orders' AND id=?",job!.owner,b.marketOrder).first<string>("body")
  const receipt=order&&JSON.parse(order)
  if(!receipt||receipt.deliveryId!==id||receipt.status!==(b.paid==="Simulated"?"Delivery simulated":"Test paid")||receipt.total!==data.total)deny(409,"Review the original test total")
  return change(state,{refund:"Simulated refund recorded",reviewer:user},job!.courier,"Simulated refund recorded")
 }
 if(!mine&&!assigned)deny(403,"Private request")
 if(data.rev!==job!.rev)deny(409,"Request changed. Review the new details.")
 if(b.marketOrder){
  if(action==="cancel"&&mine&&["Open","Approved"].includes(state))
   return change("Cancelled",{refund:"Review requested"},job!.courier,"Cancelled · refund review requested")
  if(action==="release"&&assigned&&state==="Approved")
   return change("Open",{name:null,invite:code(),pin:code().slice(0,8)},null,"Courier released · waiting for another")
  if(action==="missed"&&assigned&&state==="On the way")
   return change("Handover missed",{pin:code().slice(0,8)})
  if(action==="retry"&&mine&&state==="Handover missed")
   return change("On the way",{},job!.courier,"Another delivery attempt requested")
  if(action==="return"&&mine&&state==="Handover missed")
   return change("Returning")
  if(action==="returned"&&assigned&&state==="Returning")
   return change("Returned",{refund:"Review requested"},job!.courier,"Returned · refund review requested")
  if(!["collected","deliver"].includes(action))deny(409,"Check the prepaid delivery status")
 }
 if(action==="cancel"&&(mine||assigned)&&["Open","Accepted","Quoted"].includes(state))return change("Cancelled")
 if(action==="reprice"&&mine&&state==="Quoted"&&b.kind==="Shopping"){
  const reason=z.enum(["Check the price","Remove unavailable items","Review substitutions"]).parse(data.reason)
  return change("Accepted",{reason,total:null})
 }
 if(action==="quote"&&assigned&&state==="Accepted"){
  const cost=money.min(1).parse(data.cost)
  if(cost>b.limit)deny(400,"Above the customer’s limit")
  return change("Quoted",{total:b.fee+cost,reason:null})
 }
 if(action==="approve"&&mine&&state==="Quoted"&&data.total===b.total){
  if(!stripe)return change("Approved",{paid:"Simulated"})
  async function send(path:string,fields:Record<string,string>,key:string){
   const res=await fetch("https://api.stripe.com/v1/"+path,{method:"POST",signal:AbortSignal.timeout(5000),headers:{Authorization:"Bearer "+e.STRIPE_KEY,"Idempotency-Key":key},body:new URLSearchParams(fields)})
   if(!res.ok)deny(409,"Stripe test payment unavailable")
   return await res.json() as Row
  }
  let customer=await q("SELECT customer FROM local_customers WHERE id=?",user).first<string>("customer")
  if(!customer){
   const c=await send("customers",{"metadata[account]":user},"local-customer-"+user)
   if(c.livemode!==false||!/^cus_[a-zA-Z0-9]+$/.test(c.id))deny(409,"Invalid test customer")
   customer=String(c.id)
   await q("INSERT INTO local_customers VALUES(?,?)",user,customer).run()
  }
  const back=origin+"/logistics"
  const session=await send("checkout/sessions",{mode:"payment",customer,client_reference_id:user,"payment_method_types[0]":"card","saved_payment_method_options[payment_method_save]":"enabled","metadata[purpose]":"local","metadata[order]":id,"line_items[0][price_data][product_data][name]":b.kind+" and delivery · test","line_items[0][price_data][currency]":"gbp","line_items[0][price_data][unit_amount]":String(b.total),"line_items[0][quantity]":"1",success_url:back,cancel_url:back},"local-"+id+"-"+job!.rev)
  if(session.livemode!==false||!/^cs_test_[a-zA-Z0-9]+$/.test(session.id)||session.customer!==customer||session.amount_total!==b.total||session.currency!=="gbp"||!session.url?.startsWith("https://checkout.stripe.com/"))deny(409,"Invalid test checkout")
  await change("Checkout",{session:session.id,customer,checkout:session.url})
  return {url:session.url}
 }
 if(action==="resume"&&mine&&state==="Checkout")return {url:b.checkout}
 if(action==="collected"&&assigned&&state==="Approved")return change("On the way")
 if(action==="deliver"&&assigned&&state==="On the way"&&data.pin===b.pin)return change("Delivered")
 deny(409,"Check the action, current status and handover code")
}
