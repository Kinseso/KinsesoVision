const {test}=require("node:test"),assert=require("node:assert/strict")
const ts=require("typescript"),fs=require("node:fs")
test("Account links require configured origin, verified mailbox and single-use token",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/api/auth/access/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 let digest,mail,user,display_name,credential,action,task
 const db={
  $executeRaw:async (sql,email,hash,m,n,p)=>{if(hash){digest=hash;display_name=n;credential=p;action=m}return 1},
  $queryRaw:async (sql,key,m)=>{if(action!==m||!digest||digest!==key)return [];digest=null;return [{credential,display_name,email:"member@example.com"}]},
  $transaction:fn=>fn(db),
  user:{findFirst:()=>user,create:({data})=>user=data,updateMany:({data})=>{Object.assign(user,data);return {count:1}}}
 }
 const env={},api={},origin="https://preview.example"
 new Function("exports","require","process","fetch",code)(api,k=>k==="@/app/lib/accountName"?require("../app/lib/accountName.ts"):k==="next/server"?{after:f=>task=f}:k==="@/app/lib/accountLimits"?{allowAttempt:async()=>true}:k==="@/lib/prisma"?{prisma:db}:require(k),{env},async(_,r)=>{mail=JSON.parse(r.body).text;return {ok:true}})
 const send=(data,from=origin)=>api.POST(new Request(origin+"/api/auth/access",{method:"POST",headers:{origin:from},body:JSON.stringify(data)}))
 assert.equal((await send({mode:"reset"})).status,503)
 Object.assign(env,{RESEND_API_KEY:"mock",MAIL_FROM:"test",ACCOUNT_ORIGIN:origin})
 const email="member@example.com"
 const unknown=await (await send({mode:"reset",email})).text()
 assert.equal(task,undefined)
 assert.equal((await send({mode:"register",email})).status,400)
 for(const mode of ["register","reset"]){
   assert.equal((await send({mode},"https://other.example")).status,403)
   const password="some password "+mode
   const response=await send({mode,email,password,name:"Member"})
   if(mode==="reset")assert.equal(await response.text(),unknown)
   else {assert.equal(user,undefined);assert.match(credential,/^\$2/)}
   await task()
   task=undefined
   assert.ok(!mail.includes(password))
   const token=mail.split("#")[1].split("\n")[0]
   assert.notEqual(token,digest)
   const args=mode==="register"?{mode,token}:{mode,token,password}
   assert.equal((await send({...args,token:"b".repeat(64)})).status,400)
   assert.equal((await send(args)).status,200)
   assert.equal(await require("bcrypt").compare(password,user.password),true)
   assert.equal((await send(args)).status,400)
   assert.equal(user.name,"Member")
   await send({mode:"register",email,name:"Duplicate",password})
   assert.equal(task,undefined)
 }
})
test("Account counters normalise emails, isolate operations, limit repeated attempts and handle unavailable storage",async()=>{
 const source=ts.transpileModule(fs.readFileSync("app/lib/accountLimits.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const api={},counts=new Map()
 const tx={$executeRaw:async()=>1,$queryRaw:async(sql,key,max)=>{
  const n=counts.get(key)||0
  if(n>=max)return []
  counts.set(key,n+1);return [{attempts:n+1}]
 }}
 const prisma={$transaction:fn=>fn(tx)}
 new Function("exports","require","process",source)(api,k=>k==="@/lib/prisma"?{prisma}:require(k),{env:{NEXTAUTH_SECRET:"test"}})
 let tries=0
 assert.equal(await api.onConnectionFailure(async()=>{if(++tries===1)throw {errorCode:"P1001"};return "ready"}),"ready")
 assert.equal(tries,2)
 tries=0
 await assert.rejects(api.onConnectionFailure(async()=>{tries++;throw Error("unknown outcome")}))
 assert.equal(tries,1)
 const headers={"x-vercel-forwarded-for":"192.0.2.1"}
 for(let i=0;i<10;i++)assert.equal(await api.allowAttempt("login","example@sample.invalid",headers),true)
 assert.equal(await api.allowAttempt("login"," EXAMPLE@sample.invalid ",headers),false)
 assert.equal(await api.allowAttempt("login","other@sample.invalid",headers),true)
 for(let i=0;i<25;i++)assert.equal(await api.allowAttempt("signup","user"+i,headers),true)
 assert.equal(await api.allowAttempt("signup","user26",headers),false)
 assert.equal(await api.allowAttempt("mail","example@sample.invalid",new Headers(headers)),true)
 for(const key of counts.keys())assert.match(key,/^[0-9a-f]{64}$/)
 prisma.$transaction=async()=>{throw Error("offline")}
 assert.equal(await api.allowAttempt("login","test",headers),false)
 await assert.rejects(api.allowAttempt("login","test",headers,true),/LoginUnavailable/)
})
test("Sign-in distinguishes throttling and outages while keeping invalid accounts private",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/lib/auth.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const api={},credentials={email:"test@example.invalid",password:"local test only"}
 let allowed=false,row
 const prisma={user:{findFirst:async()=>row}}
 new Function("exports","require","console",code)(api,k=>k==="./roles"?{member:async()=>undefined,staffInvite:()=>null}:k==="./accountLimits"?{allowAttempt:async()=>allowed}:k==="@/lib/prisma"?{prisma}:require(k),{error:()=>{}})
 const seed="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
 assert.equal(api.matchingStep(seed,"287082",59000),1)
 assert.equal(api.matchingStep(seed,"287082",150000),null)
 assert.equal(api.matchingStep(seed,"invalid",59000),null)
 const login=()=>api.authOptions.providers[0].options.authorize(credentials,{headers:{}})
 await assert.rejects(login(),/LoginBusy/)
 allowed=true
 assert.equal(await login(),null)
 row={id:"local",password:await require("bcrypt").hash(credentials.password,4)}
 assert.equal((await login()).id,"local")
 for(const accessMode of ["staff","admin","bogus"]){
  credentials.accessMode=accessMode
  assert.equal(await login(),null)
 }
 delete credentials.accessMode
 credentials.password="incorrect"
 assert.equal(await login(),null)
 prisma.user.findFirst=async()=>{throw Error("private database details")}
 await assert.rejects(login(),/^Error: LoginUnavailable$/)
})
test("Staff login requires a fresh code and expires the elevated session",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/lib/auth.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const api={},secret="sample",id="agent",crypto=require("node:crypto")
 const ref=crypto.createHmac("sha256",secret).update("support:user:"+id).digest("hex").slice(0,32)
 const env={NEXTAUTH_SECRET:secret,SUPPORT_STAFF_IDS:ref,SUPPORT_TOTP_KEYS:JSON.stringify({[ref]:"GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"})}
 let now=59000,used=false
 const row={id,password:await require("bcrypt").hash("example",4)}
 const prisma={user:{findFirst:async()=>row,findUnique:async()=>row},$executeRaw:async()=>{},$queryRaw:async()=>{if(used)return [];used=true;return [{ref}]}}
 new Function("exports","require","process","Date",code)(api,k=>k==="./roles"?{member:async()=>undefined,staffInvite:()=>null}:k==="./accountLimits"?{allowAttempt:async()=>true}:k==="@/lib/prisma"?{prisma}:require(k),{env},{now:()=>now})
 const login=(otp,accessMode)=>api.authOptions.providers[0].options.authorize({email:"a@example.invalid",password:"example",otp,accessMode},{headers:{}})
 await assert.rejects(login(""),/^Error: SecondFactorRequired$/)
 assert.equal(await api.authOptions.providers[0].options.authorize({email:"a@example.invalid",password:"wrong"},{headers:{}}),null)
 assert.equal(await login("287082","admin"),null)
 const jwt=api.authOptions.callbacks.jwt
 const role=async token=>(await api.authOptions.callbacks.session({token,session:{user:{}}})).user
 env.KINSESO_ADMIN_REFS=ref
 // Simulate independent sign-ins with fresh authenticator steps.
 const start=async mode=>{
  used=false
  const user=await login("287082",mode)
  assert.equal(user.id,id)
  assert.equal(await login("287082",mode),null)
  return jwt({user,token:{sub:id}})
 }
 const personal=await start(undefined)
 const staff=await start("staff")
 const token=await start("admin")
 for(const [t,work,admin] of [[personal,false,false],[staff,true,false],[token,true,true]]){
  const checked=await jwt({token:t,trigger:"update",session:{accessMode:"admin",adminVerified:true}})
  const user=await role(checked)
  assert.equal(user.staffVerified,work)
  assert.equal(user.adminVerified,admin)
  assert.equal(user.enrolledMember,!work)
 }
 const change=(t,target,otp,owner=id)=>jwt({token:{...t},trigger:"update",session:{action:"switchRole",owner,target,otp,adminVerified:true}})
 assert.equal((await role(personal)).canAdmin,true)
 assert.deepEqual(await change(personal,"staff","287082"),personal) // replay
 used=false
 assert.deepEqual(await change(personal,"admin","287082","other"),personal)
 assert.deepEqual(await change(personal,"chief","287082"),personal)
 assert.deepEqual(await change(personal,"staff","invalid"),personal)
 const elevated=await change(personal,"admin","287082")
 assert.equal((await role(elevated)).adminVerified,true)
 const lower=await change(elevated,"staff")
 assert.equal(lower.staffUntil,elevated.staffUntil)
 assert.equal((await role(lower)).adminVerified,false)
 assert.equal((await role(lower)).staffVerified,true)
 assert.deepEqual(await change(lower,"admin"),lower)
 used=false
 assert.equal((await role(await change(lower,"admin","287082"))).adminVerified,true)
 assert.equal((await role(await change(lower,"member"))).enrolledMember,true)
 env.KINSESO_ADMIN_REFS=""
 used=false
 assert.equal((await role(personal)).canAdmin,false)
 assert.deepEqual(await change(personal,"admin","287082"),personal)
 assert.equal(await jwt({token}),null)
 env.KINSESO_ADMIN_REFS=ref
 now+=1800000
 assert.equal((await role(token)).adminVerified,false)
 assert.ok(await jwt({token:personal}))
 assert.equal(await jwt({token:staff}),null)
 assert.equal(await jwt({token}),null)
})
test("Support refuses stale resolutions and staff replies from customer sessions",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/api/v1/support/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const api={},secret="demo",id="operator",crypto=require("node:crypto")
 const ref=crypto.createHmac("sha256",secret).update("support:user:"+id).digest("hex").slice(0,32)
 const env={SUPPORT_STAFF_IDS:ref}
 const prior={id:"ticket",messages:[{staff:false,time:20,text:"please help"}]}
 let writes=0
 const tx={$executeRaw:async sql=>{if(sql[0].includes("UPDATE"))writes++},$queryRaw:async()=>[prior]}
 const mocks={"next-auth":{getServerSession:async()=>({user:{id,staffVerified:true}})},"@/app/lib/auth":{authOptions:{secret}},"@/lib/prisma":{prisma:{$transaction:f=>f(tx)}},"@/app/lib/config-store":{},"@/app/lib/business-settings":require("../app/lib/business-settings.ts"),"@/app/lib/entitlements":require("../app/lib/entitlements.ts"),"@/app/support/answers":{sensitive:()=>false}}
 new Function("exports","require","process",code)(api,k=>mocks[k]||require(k),{env})
 const reply=lastTime=>api.POST({method:"POST",url:"https://example.org/api/v1/support",headers:new Headers({origin:"https://example.org","content-type":"application/json"}),cookies:new Map(),nextUrl:new URL("https://example.org"),json:async()=>({text:"We can help",nonce:crypto.randomUUID(),id:"ticket",close:true,lastTime})})
 assert.equal((await reply(10)).status,409)
 assert.equal(writes,0)
 assert.equal((await reply(20)).status,200)
 env.SUPPORT_STAFF_IDS=""
 assert.equal((await reply(20)).status,403)
 assert.equal(writes,1)
})
test("Invited staff retain normal access until confirmation, then need a new OTP",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/lib/auth.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const api={},env={NEXTAUTH_SECRET:"demo"}
 let now=59000,stamp,used=false
 const row={id:"agent",password:await require("bcrypt").hash("example",4)}
 const prisma={user:{findFirst:async()=>row,findUnique:async()=>row},
 $executeRaw:async(sql,ref,value)=>{if(sql[0].startsWith("INSERT"))stamp=value;return 1},
 $queryRaw:async sql=>{if(sql[0].startsWith("SELECT"))return stamp?[{stamp}]:[]
 if(used)return [];used=true;return [{}]}}
 new Function("exports","require","process","Date",code)(api,k=>k==="./roles"?{member:async()=>undefined,staffInvite:()=>null}:k==="./accountLimits"?{allowAttempt:async()=>true}:k==="@/lib/prisma"?{prisma}:require(k),{env},{now:()=>now})
 const login=otp=>api.authOptions.providers[0].options.authorize({email:"a@example.invalid",password:"example",otp,accessMode:otp?"staff":"member"},{headers:{}})
 env.SUPPORT_INVITE=JSON.stringify({ref:api.reference(row.id),key:"GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"})
 const user=await login("")
 const token=await api.authOptions.callbacks.jwt({user,token:{sub:row.id}})
 assert.equal(user.staffStamp,null)
 assert.equal(await api.activate(api.invite(),"111111"),false)
 assert.equal(await api.activate(api.invite(),"287082"),true)
 assert.equal(await api.authOptions.callbacks.jwt({token}),null)
 await assert.rejects(login(""),/^Error: SecondFactorRequired$/)
 assert.equal(await login("287082"),null)
 now=60000;used=false
 assert.ok((await login("359152")).staffStamp)
})
test("Only invited account with current password can see setup key before enrolment",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/api/v1/staff-setup/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 let id="other",active=false
 const api={},origin="https://test.invalid",password=await require("bcrypt").hash("sample",4)
 const mocks={"next-auth":{getServerSession:async()=>({user:{id}})},"@/app/lib/auth":{invitationFor:()=>({ref:"agent",key:"test"}),reference:x=>x,enrolled:async()=>active},"@/app/lib/accountLimits":{allowAttempt:async()=>true},"@/lib/prisma":{prisma:{user:{findUnique:async()=>({password,email:"user@example.invalid"})}}}}
 new Function("exports","require","process",code)(api,k=>mocks[k]||require(k),{env:{ACCOUNT_ORIGIN:origin}})
 const start=(password="sample",source=origin)=>api.POST(new Request(origin,{method:"POST",headers:{origin:source,"content-type":"application/json"},body:JSON.stringify({action:"start",password})}))
 assert.equal((await start()).status,403)
 id="agent"
 assert.equal((await start("sample","https://other.invalid")).status,403)
 assert.equal((await start("wrong")).status,403)
 const ok=await start()
 assert.match(ok.headers.get("cache-control"),/no-store/)
 assert.equal((await ok.json()).key,"test")
 active=true
 assert.equal((await start()).status,409)
})
test("Live Stripe receipts reject altered, expired, unpaid and unrelated sessions",()=>{
 const code=ts.transpileModule(fs.readFileSync("app/payments/receipts.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const api={},secret="unit-test",t=1800000000
 new Function("exports","require",code)(api,k=>k==="./config"?{hosted:()=>({checkout:{name:"example"}})}:require(k))
 const body={id:"cs_live_abc123",object:"checkout.session",payment_link:"plink_a",livemode:true,payment_status:"paid",currency:"gbp",amount_total:1500}
 const check=(patch={},extra="",age=0)=>{
  const raw=JSON.stringify({type:"checkout.session.completed",livemode:true,data:{object:{...body,...patch}}})
  const sig=require("node:crypto").createHmac("sha256",secret).update(t+"."+raw).digest("hex")
  return api.receipt(raw+extra,"t="+t+",v1="+sig,secret,"plink_a",(t+age)*1000)
 }
 assert.deepEqual(check(),{id:body.id,amount:1500,currency:"gbp"})
 for(const change of [{livemode:false},{payment_status:"unpaid"},{payment_link:"other"}])assert.equal(check(change),null)
 assert.throws(()=>check({}," "))
 assert.throws(()=>check({},"",301))
 assert.equal(api.billing({}).checkout,null)
})
test("Suspension and changed access revision invalidate member sessions",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/lib/auth.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 let mode="member",revision=0
 const api={},row={id:"member",password:await require("bcrypt").hash("example",4)}
 const prisma={user:{findFirst:async()=>row,findUnique:async()=>row}}
 new Function("exports","require","process",code)(api,k=>k==="./roles"?{member:async()=>({mode,revision}),staffInvite:()=>null}:k==="./accountLimits"?{allowAttempt:async()=>true}:k==="@/lib/prisma"?{prisma}:require(k),{env:{NEXTAUTH_SECRET:"example"}})
 const login=()=>api.authOptions.providers[0].options.authorize({email:"a@example.invalid",password:"example"},{headers:{}})
 const jwt=api.authOptions.callbacks.jwt
 const token=await jwt({token:{sub:row.id},user:await login()})
 assert.ok(await jwt({token}))
 mode="suspended"
 assert.equal(await login(),null)
 assert.equal(await jwt({token}),null)
 mode="member";revision++
 assert.equal(await jwt({token}),null)
 assert.ok(await login())
})
test("Account control denies support-only staff and protects the administrator from self suspension",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/api/v1/control/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const api={},user={id:"owner",adminVerified:false}
 const mocks={"@/app/lib/accountLimits":{allowAttempt:async()=>true},"next-auth":{getServerSession:async()=>({user})},"@/app/lib/auth":{reference:id=>id,invite:()=>null},"@/app/lib/roles":{ensureRoles:async()=>{}},"@/lib/prisma":{prisma:{user:{findMany:async()=>[user]}}},"@/app/payments/receipts":{},"@/app/lib/subscription-summary":require("../app/lib/subscription-summary.ts")}
 new Function("exports","require",code)(api,k=>mocks[k]||require(k))
 const post=()=>api.POST(new Request("https://example.org/api/v1/control",{method:"POST",headers:{origin:"https://example.org","content-type":"application/json"},body:JSON.stringify({email:"test@example.org",ref:"owner",action:"suspend"})}))
 assert.equal((await post()).status,403)
 user.adminVerified=true;user.chiefVerified=true
 assert.equal((await post()).status,403)
})
test("Name changes require the current owner and only update that account's name",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/api/v1/account-name/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const origin="https://preview.example",api={},writes=[]
 let session=null,allowed=true
 const modules={
  "next-auth":{getServerSession:async()=>session},"@/app/lib/auth":{},
  "@/app/lib/accountName":require("../app/lib/accountName.ts"),
  "@/app/lib/accountLimits":{allowAttempt:async()=>allowed},
  "@/lib/prisma":{prisma:{user:{updateMany:async data=>{writes.push(data);return {count:1}}}}}
 }
 new Function("exports","require",code)(api,key=>modules[key])
 const send=async(name,owner="mine",from=origin)=> (await api.POST(new Request(origin+"/api/v1/account-name",{method:"POST",headers:{origin:from,"content-type":"application/json"},body:JSON.stringify({name,owner,id:"other",password:"change",email:"other@example.test"})}))).status
 assert.equal(await send("Ava"),401)
 session={user:{id:"mine"}}
 assert.equal(await send("Ava","mine","https://other.example"),403)
 assert.equal(await send("Ava","other"),409)
 for(const value of [""," ","\u202eSam","member@example.test","＠","A".repeat(101),null,{}])assert.equal(await send(value),400)
 allowed=false
 assert.equal(await send("Ava"),429)
 assert.equal(writes.length,0)
 allowed=true
 assert.equal(await send("  Zoë    Park "),200)
 assert.deepEqual(writes,[{where:{id:"mine",password:{not:null}},data:{name:"Zoë Park"}}])
})
