import {z} from "zod"
type Row=Record<string,any>
type DB=(sql:string,...values:any[])=>D1PreparedStatement
type Config={STRIPE_KEY?:string;STRIPE_SECRET?:string;LOCAL_COURIERS?:string}
const area=z.string().trim().toUpperCase().regex(/^[A-Z]{1,2}\d[A-Z0-9]?$/)
const text=z.string().trim().min(1).max(120)
const money=z.number().int().min(0).max(25000)
function deny(status:number,message:string):never{throw {status,message}}
const code=()=>crypto.randomUUID().replaceAll("-","").slice(0,16)
export async function localJobs(q:DB,e:Config,user:string,action:string,data:Row,origin:string){
 await q("CREATE TABLE IF NOT EXISTS local_jobs(id TEXT PRIMARY KEY, owner TEXT, courier TEXT, area TEXT, state TEXT, rev INTEGER, body TEXT, created INTEGER)").run()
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
 if(action==="list"){
  const jobs=(await q("SELECT * FROM local_jobs WHERE owner=? OR courier=? ORDER BY created DESC LIMIT 60",user,user).all<Row>()).results.map(row=>{
   const {pin,invite,session,checkout,customer,...details}=JSON.parse(row.body)
   const mine=row.owner===user
   return {id:row.id,mine,state:row.state,rev:row.rev,created:row.created,...details,...(mine&&row.state==="Open"?{invite}:{}),...(mine&&row.state==="On the way"?{pin}:{})}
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
  if(Number(await q("SELECT count(*) AS n FROM local_jobs WHERE owner=? AND state NOT IN ('Delivered','Cancelled')",user).first("n"))>=5)deny(409,"Finish or cancel an active request first")
  const body={...input,history:[{state:"Open",time:now}],fee:input.kind==="Shopping"?499:299,invite:code(),pin:code().slice(0,8)}
  await q("INSERT INTO local_jobs VALUES(?,?,NULL,?,'Open',0,?,?)",id,user,input.zone,JSON.stringify(body),now).run()
  return true
 }
 const job=await q("SELECT * FROM local_jobs WHERE id=?",id).first<Row>()
 if(!job)deny(404,"Request unavailable")
 const b=JSON.parse(job!.body),mine=user===job!.owner,assigned=user===job!.courier
 async function change(state:string,extra:Row={},courier=job!.courier){
  const history=[...(b.history||[{state:"Open",time:job!.created}]),{state,time:now,total:extra.total??undefined}].slice(-30)
  const result=await q("UPDATE local_jobs SET state=?,body=?,courier=?,rev=rev+1 WHERE id=? AND rev=?",state,JSON.stringify({...b,...extra,history,updated:now}),courier,id,job!.rev).run()
  if(!result.meta.changes)deny(409,"Request changed. Refresh to review.")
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
  return change(b.kind==="Shopping"?"Accepted":"Quoted",{name:staff.name,total:b.kind==="Pickup"?b.fee:null},user)
 }
 if(!mine&&!assigned)deny(403,"Private request")
 if(data.rev!==job!.rev)deny(409,"Request changed. Review the new details.")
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
