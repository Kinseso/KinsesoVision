const {test}=require("node:test"),assert=require("node:assert/strict")
const ts=require("typescript"),fs=require("node:fs")
test("Account links require configured origin, verified mailbox and single-use token",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/api/auth/access/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 let digest,mail,user,display_name,credential,action,task
 const db={
  $executeRaw:async (sql,email,hash,m,n,p)=>{if(hash){digest=hash;display_name=n;credential=p;action=m}return 1},
  $queryRaw:async (sql,key,m)=>{if(action!==m||!digest||digest!==key)return [];digest=null;return [{credential,display_name,email:"member@example.com"}]},
  $transaction:fn=>fn(db),
  user:{findFirst:()=>user,create:({data})=>user=data,update:({data})=>Object.assign(user,data)}
 }
 const env={},api={},origin="https://preview.example"
 new Function("exports","require","process","fetch",code)(api,k=>k==="next/server"?{after:f=>task=f}:k==="@/app/lib/accountLimits"?{allowAttempt:async()=>true}:k==="@/lib/prisma"?{prisma:db}:require(k),{env},async(_,r)=>{mail=JSON.parse(r.body).text;return {ok:true}})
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
 new Function("exports","require","console",code)(api,k=>k==="./accountLimits"?{allowAttempt:async()=>allowed}:k==="@/lib/prisma"?{prisma}:require(k),{error:()=>{}})
 const login=()=>api.authOptions.providers[0].options.authorize(credentials,{headers:{}})
 await assert.rejects(login(),/LoginBusy/)
 allowed=true
 assert.equal(await login(),null)
 row={id:"local",password:await require("bcrypt").hash(credentials.password,4)}
 assert.equal((await login()).id,"local")
 credentials.password="incorrect"
 assert.equal(await login(),null)
 prisma.user.findFirst=async()=>{throw Error("private database details")}
 await assert.rejects(login(),/^Error: LoginUnavailable$/)
})
