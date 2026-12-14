const {test}=require("node:test"),assert=require("node:assert/strict")
const ts=require("typescript"),fs=require("node:fs")
test("Account links require configured origin, verified mailbox and single-use token",async()=>{
 const code=ts.transpileModule(fs.readFileSync("app/api/auth/access/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 let digest,mail,user
 const db={
  $executeRaw:async (sql,email,hash)=>{if(hash)digest=hash;return 1},
  $queryRaw:async (sql,key)=>{if(!digest||digest!==key)return [];digest=null;return [{email:"member@example.com"}]},
  $transaction:fn=>fn(db),
  user:{findFirst:()=>user,create:({data})=>user=data,update:({data})=>Object.assign(user,data)}
 }
 const env={},api={},origin="https://preview.example"
 new Function("exports","require","process","fetch",code)(api,k=>k==="@/lib/prisma"?{prisma:db}:require(k),{env},async(_,r)=>{mail=JSON.parse(r.body).text;return {ok:true}})
 const send=(data,from=origin)=>api.POST(new Request(origin+"/api/auth/access",{method:"POST",headers:{origin:from},body:JSON.stringify(data)}))
 assert.equal((await send({mode:"reset"})).status,503)
 Object.assign(env,{RESEND_API_KEY:"mock",MAIL_FROM:"test",ACCOUNT_ORIGIN:origin})
 for(const mode of ["register","reset"]){
   assert.equal((await send({mode},"https://other.example")).status,403)
   await send({mode,email:"member@example.com"})
   const token=mail.split("#")[1].split("\n")[0]
   assert.notEqual(token,digest)
   const args={mode,token,password:"some password "+mode,name:"Member"}
   assert.equal((await send({...args,token:"b".repeat(64)})).status,400)
   assert.equal((await send(args)).status,200)
   assert.equal(await require("bcrypt").compare(args.password,user.password),true)
   assert.equal((await send(args)).status,400)
 }
})
