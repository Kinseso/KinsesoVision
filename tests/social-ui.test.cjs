const {test}=require("node:test");
const assert=require("node:assert/strict");
const ts=require("typescript"), React=require("react");
const {renderToStaticMarkup}=require("react-dom/server");
const fs=require("node:fs");
function load(file,mocks,runtime=process){
  const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText;
  const exports={};
  const display=key=>key==="./lib/display-preferences"?require("../app/lib/display-preferences.ts"):key==="./lib/international-cover"?require("../app/lib/international-cover.ts"):null;
  new Function("exports","require","process",code)(exports,key=>mocks[key]??display(key)??(key==="./GlobalDisplay"?load("app/GlobalDisplay.tsx",{}):key==="./InsuranceInternational"?load("app/InsuranceInternational.tsx",{"./InsuranceInternational.module.css":{}}):require(key==="./lib/accountName"?"../app/lib/accountName.ts":key==="../trust/lib/references"?"../trust/lib/references.ts":key)),runtime);
  return exports;
}
test("Guest, loading and signed-in menu render separately",()=>{
  let session={status:"loading"};
  const Menu=load("app/AccountMenu.tsx",{"next-auth/react":{useSession:()=>session}}).default;
  const html=()=>renderToStaticMarkup(React.createElement(Menu));
  assert.doesNotMatch(html(),/Login|Register/);
  session={status:"unauthenticated",data:null};
  assert.match(html(),/Login.*Register/);
  session={status:"authenticated",data:{user:{name:"Cloud Tester"}}};
  assert.doesNotMatch(html(),/Login|Register/);
  assert.match(html(),/Cloud Tester.*Friends.*Earnings.*Sign out/);
});
test("Placement waits for visibility, cancels a hidden read and displays the server result",async()=>{
  let observer,cleanup,timer,status;
  const calls=[];
  const hooks={
    useRef:()=>({current:{}}),useState:()=>["",s=>status=s],useEffect:fn=>{cleanup=fn()}
  };
  const {Placement}=load("trust/app/studio.tsx",{react:hooks,"./site":{api:async path=>{calls.push(path);return {credited:true}}}});
  global.document={hidden:false,addEventListener(){},removeEventListener(){}};
  global.IntersectionObserver=class{constructor(fn){observer=fn} observe(){} disconnect(){}};
  global.window={setTimeout(fn,ms){timer={fn,ms};return 1}};
  const original=global.clearTimeout;
  global.clearTimeout=()=>{timer=null};
  try{
    Placement({ad:{id:"demo"},path:"ad"});
    observer([{intersectionRatio:0.5}]);
    assert.deepEqual(calls,[]);
    observer([{intersectionRatio:1}]); await Promise.resolve();
    assert.equal(timer.ms,8200);
    observer([{intersectionRatio:0}]);
    assert.equal(timer,null);
    observer([{intersectionRatio:1}]); await Promise.resolve();
    timer.fn();await Promise.resolve();
    assert.deepEqual(calls,["ad/start","ad/start","ad/read"]);
    assert.equal(status,"Eligible test read recorded.");
  }finally{
    cleanup?.();global.clearTimeout=original;
    delete global.document;delete global.window;delete global.IntersectionObserver;
  }
});
test("Renewal calendar validates dates and schedules an early private reminder without time zone drift",()=>{
 const {renewalReminder}=load("app/Insurance.tsx",{})
 const when=new Date("2026-12-17T12:34:56Z")
 const check=date=>renewalReminder(date,"2026-12-17",when)
 assert.equal(check("2026-12-16"),undefined)
 assert.equal(check("2027-02-29"),undefined)
 assert.equal(check("2027-01-01\nSUMMARY:bad"),undefined)
 assert.equal(check("2026-12-21").day,"2026-12-17")
 const plan=check("2027-01-16")
 assert.equal(plan.day,"2026-12-26")
 assert.match(plan.body,/DTSTAMP:20261217T123456Z\r\nDTSTART;VALUE=DATE:20261226\r\nDTEND;VALUE=DATE:20261227/)
 assert.match(plan.body,/CLASS:PRIVATE/)
 assert.doesNotMatch(plan.body,/ATTENDEE|ORGANIZER|mailto:/)
})
test("Quotes keep cover categories separate and total instalments including fees",()=>{
 let kind="Car"
 const info={"CarAmode":"monthly","CarAInitial payment (£)":"80","CarAPayments left":"11","CarAEach payment (£)":"45","CarAOther fees (£)":"3.50","CarBAnnual premium (£)":"540"}
 const Page=load("app/Insurance.tsx",{react:{useState:x=>[x==="Car"?kind:typeof x==="object"?info:x,()=>{}]}}).default
 const html=()=>renderToStaticMarkup(React.createElement(Page))
 assert.match(html(),/£578.50/)
 assert.match(html(),/£540.00/)
 info["CarAPayments left"]="13"
 assert.doesNotMatch(html(),/£578.50/)
 kind="Van"
 assert.doesNotMatch(html(),/£540.00/)
})
test("Local web search returns directory aliases and article content",()=>{
 let query="renewal"
 const directory=load("app/Directory.tsx",{})
 const Search=load("app/SearchDesk.tsx",{react:{...React,useState:x=>[Array.isArray(x)&&x[0]?.entries?[{...x[0],term:query}]:x,()=>{}]},"./SearchDesk.module.css":{},"./browser-engine/panel":{},"./browser-engine/rank":require("../app/browser-engine/rank.ts"),"./browser-engine/voice":{Voice:()=>null},"./Directory":directory,"./articles":load("app/articles.ts",{})}).default
 const html=()=>renderToStaticMarkup(React.createElement(Search))
 assert.match(html(),/href="\/insurance"/)
 assert.match(html(),/href="\/blog\/compare-cover"/)
 query="camera gps"
 assert.match(html(),/href="\/trust\/app\/live"/)
})
test("Web search posts only on submit and keeps credentialed addresses and local searches out of provider traffic",()=>{
 const directory=load("app/Directory.tsx",{})
 let term="",scope="Web",exact=false,mode="Web"
 const Search=load("app/SearchDesk.tsx",{react:{...React,
  useState:x=>[Array.isArray(x)&&x[0]?.entries?[{...x[0],term,scope,mode,exact}]:x,()=>{}],
  useEffect:()=>{},useRef:current=>({current})},
  "./SearchDesk.module.css":{},"./browser-engine/panel":{},"./browser-engine/rank":require("../app/browser-engine/rank.ts"),"./browser-engine/voice":{Voice:()=>null},"./Directory":directory,"./articles":load("app/articles.ts",{})}).default
 const calls=[]
 const previous=global.fetch
 global.fetch=async (url,init)=>{calls.push([url,init.credentials,JSON.parse(init.body)]);return Response.json({hits:[],failed:[]})}
 const submit=()=>{
  const form=Search().props.children[1].props.children.find(c=>c.type==="form")
  let prevented=false
  form.props.onSubmit({preventDefault(){prevented=true}})
  assert.ok(prevented)
 }
 try{
  for(term of [" ","javascript:void(0)","//example.org","https://a:b@example.org","http://example.org"])submit()
  term="  £5 & C++ #1  "
  for(scope of ["Kinseso","Apps","Articles"])submit()
  assert.deepEqual(calls,[])
  scope="Web"
  submit()
  exact=true
  submit()
  assert.deepEqual(calls,[false,true].map(exact=>["/api/v1/search","omit",{q:"£5 & C++ #1",mode:"Web",exact}]))
 }finally{global.fetch=previous}
})
test("Vehicle edits invalidate the quote and review for that policy type",()=>{
 const {changeDetails,changeCost}=load("app/Insurance.tsx",{})
 const info={"CarQuote:review":"yes","CarQuote:fee":"30","VanQuote:fee":"20",CarAProvider:"demo"}
 assert.deepEqual(changeDetails(info,"Car","Annual mileage","8000"),{"VanQuote:fee":"20",CarAProvider:"demo","CarVehicle:Annual mileage":"8000"})
 assert.equal(changeCost("75.50","25",true),-5050)
 assert.equal(changeCost("75.50","25",false),10050)
 assert.equal(changeCost("10","25",true),1500)
 assert.equal(changeCost("","0",true),null)
 assert.equal(changeCost("-12","0",true),null)
})
test("Wallet reads only selected Ethereum balance without signing or sending",async()=>{
 const calls=[]
 let text=""
 const wallet=load("app/Wallet.tsx",{react:{useState:x=>[x,v=>{if(typeof v==="string")text=v}],useRef:()=>({current:0}),useEffect:()=>{}}}).default
 global.window={ethereum:{request:async({method})=>{
  calls.push(method)
  return {eth_requestAccounts:["0x"+"a".repeat(40)],eth_chainId:"0x1",eth_getBalance:"0xde0b6b3a7640000"}[method]
 }}}
 try{
 await wallet().props.children.find(c=>c.type==="button").props.onClick()
 assert.deepEqual(calls,["eth_requestAccounts","eth_chainId","eth_getBalance","eth_chainId"])
 assert.match(text,/1.0 ETH/)
 }finally{delete global.window}
})
test("Call setup requires sign-in and matching origin and defaults to STUN",async()=>{
 let user=null
 const route=load("app/api/v1/rtc/route.ts",{"@/app/lib/accountLimits":{allowAttempt:async()=>false},"next-auth":{getServerSession:async()=>({user})},"@/app/lib/auth":{}})
 const request=origin=>route.POST(new Request("https://test.invalid/api/v1/rtc",{headers:{origin}}))
 assert.equal((await request("https://test.invalid")).status,401)
 user={id:"demo"}
 assert.equal((await request("https://wrong.invalid")).status,403)
 assert.equal((await (await request("https://test.invalid")).json()).iceServers[0].urls,"stun:stun.cloudflare.com:3478")
})
function menuFilm(){
 return load("app/MenuFilm.tsx",{
  "./tours.json":require("../app/tours.json"),
  "./video/Narration":load("app/video/Narration.tsx",{"./narration.json":require("../app/video/narration.json")}),
  "./video/VideoAssistant":load("app/video/VideoAssistant.tsx",{"./commands":load("app/video/commands.ts",{}),"./VideoAssistant.module.css":{}})
 }).default
}
test("Motion starts paused, defers video and provides relevant section links",()=>{
 let path="/"
 const {HomeArt,SectionArt}=load("app/VisionMotion.tsx",{"./MenuFilm":menuFilm(),"next/navigation":{usePathname:()=>path}})
 const render=Component=>renderToStaticMarkup(React.createElement(Component))
 const html=render(HomeArt)
 assert.match(html,/class="kv-watermark" aria-hidden="true" data-moving="false"/)
 assert.match(html,/poster="\/vision.jpg"/)
 assert.match(html,/preload="none"/)
 assert.doesNotMatch(html,/src=".*mp4"/)
 assert.match(html,/aria-label="Play motion"/)
 assert.equal(render(SectionArt),"")
 for(const [route,target] of [["/marketplace","/blog/first-order"],["/insurance","/blog/compare-cover"],["/trust/app/live","/blog/recording-check"]]){
  path=route
  assert.match(render(SectionArt),/kv-orbits/)
  assert.ok(render(SectionArt).includes('href="'+target+'"'))
  assert.doesNotMatch(render(SectionArt),/<video/)
 }
})
test("Account forms remain free of full-screen artwork",()=>{
 for(const route of ["/login","/register","/access"]){
 const {SectionArt}=load("app/VisionMotion.tsx",{"./MenuFilm":menuFilm(),"next/navigation":{usePathname:()=>route}})
 assert.doesNotMatch(renderToStaticMarkup(React.createElement(SectionArt)),/kv-watermark/)
 }
})
test("Every shopping category renders matching items and comparison controls",()=>{
 const catalog=load("trust/lib/catalog.ts",{})
 const Market=load("app/Market.tsx",{"./FashionLook":()=>null,"./CryptoDemo":()=>null,"./PlanFile":()=>null,"./lib/planning":require("../app/lib/planning.ts"),"../trust/lib/catalog":catalog,"./MediaGuide":()=>null,"next-auth/react":{useSession:()=>({status:"unauthenticated"})}}).default
 for(const initial of ["Salon","Beauty","Fashion","Food","Logistics","Services"]){
  const html=renderToStaticMarkup(React.createElement(Market,{initial}))
  for(const p of catalog.catalog)assert.equal(html.includes('aria-label="Save '+p.name+'"'),p.category===initial,p.name)
  assert.match(html,/Compare/)
  assert.match(html,/Maximum unit price/)
 }
})
test("Old menu searches point to their merged destinations",()=>{
 let query=""
 const {Directory}=load("app/Directory.tsx",{react:{...React,useState:x=>[x===""?query:x,()=>{}]},"next-auth/react":{useSession:()=>({})}})
 for(const [name,url] of [["Community chat","/trust/creators?view=friends"],["Reports","/report"],["Creator tools","/trust/creators?view=design"],["Dating profiles","/match"]]){
  query=name
  assert.ok(renderToStaticMarkup(React.createElement(Directory,{compact:true})).includes('href="'+url+'"'),name)
 }
})
test("Support answers known topics and hands off on request, risk or uncertainty",()=>{
 const {answer,sensitive}=require("../app/support/answers.ts")
 for(const [q,url] of [["My order","/orders"],["car insurance","/insurance"],["camera","/blog/recording-check"],["change my profile","/profile"]])assert.equal(answer(q).url,url)
 for(const q of ["human please","speak with someone","customer service","agent","I was charged twice","fraud on my order","delete my account","the app is broken","unknown question"])assert.equal(answer(q).handoff,true,q)
 for(const q of ["password is sample","4242 4242 4242 4242","sample@example.org"])assert.ok(sensitive(q))
})
test("Support tickets isolate accounts, ignore spoofed roles, deduplicate retries and permit assigned staff replies",async()=>{
 const {NextRequest}=require("next/server")
 const env={}
 const rows=[]
 let uid="customer"
 const db={$transaction:fn=>fn({
  $queryRaw:async (strings,...args)=>{
    const sql=strings.join("?")
    if(sql.includes("advisory"))return []
    if(sql.includes("ORDER BY"))return rows
    return rows.filter(x=>sql.includes("WHERE id=")?x.id===args[0]:x.owner===args[0])
  },
  $executeRaw:async (strings,...args)=>{
   const sql=strings.join("?")
   if(sql.includes("INSERT"))rows.push({id:args[0],owner:args[1],messages:JSON.parse(args[2]),closed:false})
   if(sql.includes("UPDATE"))Object.assign(rows.find(x=>x.id===args[2]),{messages:JSON.parse(args[0]),closed:args[1]})
  }
 })}
 let staffVerified=false
 const route=load("app/api/v1/support/route.ts",{"next-auth":{getServerSession:async()=>uid?{user:{id:uid,staffVerified}}:null},"@/app/lib/auth":{authOptions:{secret:"unit-test"}},"@/lib/prisma":{prisma:db},"@/app/lib/config-store":{},"@/app/lib/business-settings":require("../app/lib/business-settings.ts"),"@/app/lib/entitlements":require("../app/lib/entitlements.ts"),"@/app/support/answers":require("../app/support/answers.ts")},{env})
 const ask=(body,origin="https://test.invalid",cookie="")=>route[body?"POST":"GET"](new NextRequest("https://test.invalid/api/v1/support",{method:body?"POST":"GET",headers:{origin,cookie,"content-type":"application/json"},body:body?JSON.stringify(body):undefined}))
 const body={nonce:crypto.randomUUID(),text:"Order issue",staff:true,close:true}
 assert.equal((await ask(body,"https://other.invalid")).status,403)
 await ask(body);await ask(body)
 assert.equal(rows[0].messages.length,1)
 assert.equal(rows[0].messages[0].staff,false)
 uid="other"
 assert.deepEqual((await (await ask()).json()).tickets,[])
 uid="agent"
 env.SUPPORT_STAFF_IDS=(await (await ask()).json()).ref
 assert.equal((await ask()).status,403)
 staffVerified=true
 const a=await (await ask({...body,id:rows[0].id,text:"Resolved"})).json()
 assert.ok(a.staff&&a.tickets[0].closed)
 uid="customer"
 const reply=(await (await ask()).json()).tickets[0]
 assert.equal(reply.messages[1].text,"Resolved")
 assert.ok(reply.messages[1].staff)
 assert.equal(reply.owner,undefined)
 uid=null
 const g=await ask({...body,text:"Guest"})
 assert.equal((await (await ask()).json()).tickets.length,0)
 const cookie=g.headers.get("set-cookie").split(";")[0]
 assert.equal((await (await ask(null,undefined,cookie)).json()).tickets[0].messages[0].text,"Guest")

})
test("Assistant follows the current topic, routes every menu and escalates",()=>{
 const {answer,sensitive}=require("../app/support/answers.ts")
 const menu=load("app/Directory.tsx",{}).groups.flatMap(g=>g[2])
 for(const [label,url] of menu)assert.equal(answer("Open "+label,undefined,menu).url,url,label)
 assert.equal(answer("Create account").url,"/register")
 assert.equal(answer("Forgot password").url,"/access")
 assert.equal(answer("register a device").url,"/blog/recording-check")
 assert.match(answer("how long?",answer("Recording")).text,/seven days/)
 assert.match(answer("track it",answer("Shopping Call")).text,/Request history/)
 assert.equal(answer("track it",answer("Orders")).url,"/orders")
 assert.equal(answer("No",answer("Payments")).handoff,true)
 assert.equal(answer("talk to a person",answer("Shopping Call")).handoff,true)
 assert.ok(sensitive("OTP 123456"))
})
test("Handoff includes topic without disclosing earlier questions",()=>{
 const {supportDraft}=require("../app/support/answers.ts")
 const topic={url:"/vault",text:"private history"}
 assert.equal(supportDraft("How long?",topic,[["Vault","/vault"]]),"Vault — How long?")
 assert.equal(supportDraft("x".repeat(800),topic,[["Vault","/vault"]]).length,800)
})
test("Shared navigation and floating chat are available without signing in",()=>{
 const session={"next-auth/react":{useSession:()=>({status:"unauthenticated"})}}
 const directory=load("app/Directory.tsx",session)
 const KseeTasks=load("app/support/KseeTasks.tsx",{...session,"./KseeWorkspace":{__esModule:true,default:load("app/support/KseeWorkspace.tsx",{"../../trust/lib/assistant-workspace":require("../trust/lib/assistant-workspace.ts")}).default},"../../trust/lib/assistant":require("../trust/lib/assistant.ts")}).default
 const guestMarkup=renderToStaticMarkup(React.createElement(KseeTasks))
 assert.match(guestMarkup,/signed-in personal member area/)
 assert.match(guestMarkup,/href="\/login"/)
 assert.doesNotMatch(guestMarkup,/Prepare incident/)
 const Support=load("app/support/Support.tsx",{...session,"../Directory":directory,"./answers":require("../app/support/answers.ts"),"./support.css":{},"./KseeTasks":{default:KseeTasks,__esModule:true}}).default
 assert.match(fs.readFileSync("app/layout.tsx","utf8"),/<Support\s*\/>/)
 assert.match(renderToStaticMarkup(React.createElement(Support)),/Chat with customer support/)
 for(const compact of [true,false])assert.match(renderToStaticMarkup(React.createElement(directory.Directory,{compact})),/Chat with Kinseso/)
})
test("KSEE action tab renders the real authenticated member UI and excludes privileged sessions",()=>{
 let session={status:"authenticated",data:{user:{id:"owner"}}}
 const TaskPanel=load("app/support/KseeTasks.tsx",{"next-auth/react":{useSession:()=>session},"./KseeWorkspace":{__esModule:true,default:load("app/support/KseeWorkspace.tsx",{"../../trust/lib/assistant-workspace":require("../trust/lib/assistant-workspace.ts")}).default},"../../trust/lib/assistant":require("../trust/lib/assistant.ts")}).default
 const html=()=>renderToStaticMarkup(React.createElement(TaskPanel))
 assert.match(html(),/Check my TrustCloud/)
 assert.match(html(),/Prepare incident/)
 assert.match(html(),/KSEE task request/)
 assert.match(html(),/Private workspace/)
 session={status:"authenticated",data:{user:{id:"owner",staffVerified:true}}}
 assert.match(html(),/switch to Member/)
 assert.doesNotMatch(html(),/Prepare incident|Private workspace/)
})
test("Insurance compares entered annual and instalment costs in pence and rejects incomplete figures",()=>{
 const {annualCost}=load("app/Insurance.tsx",{})
 const total=info=>annualCost(n=>info[n]||"").total
 assert.equal(total({"Annual premium (£)":"389.99","Other fees (£)":"10.01"}),40000)
 const split={mode:"monthly","Initial payment (£)":"100","Payments left":"11","Each payment (£)":"32.50","Other fees (£)":"10"}
 assert.equal(total(split),46750)
 for(const n of ["","13","-1","1.5"])assert.equal(total({...split,"Payments left":n}),null)
 assert.equal(total({...split,"Other fees (£)":"-1"}),null)
})
test("Retired insurance report fails closed even without middleware",async()=>{
 const response=await load("app/api/insurance/report/route.ts",{}).GET()
 assert.equal(response.status,403)
 assert.equal(response.headers.get("Cache-Control"),"no-store")
})
test("Plan finder respects administrative feature switches, amounts and unavailable offers",async()=>{
 let entries={images:"1"}
 const Compare=load("app/pricing/Compare.tsx",{
  react:{...React,useState:()=>[entries,()=>{}]},"./compare.module.css":{}
 }).default
 const plan={name:"Sample",eventMinutes:10,period:"year",pence:12500,images:20,storageGB:20,days:30,cameras:3,team:2,advanced:false,analytics:"none",priority:false,arrival:false,creative:false,recording:false}
 const settings={mediaRates:{reservePercent:15},plans:{essential:plan,professional:{...plan,name:"Hidden",available:false}},maintenance:true,checkout:true,trialEligible:false}
 const page=load("app/pricing/page.tsx",{
  "./Recording":load("app/pricing/Recording.tsx",{react:React,"./compare.module.css":{},"../lib/recording-cost":require("../app/lib/recording-cost.ts")}).default,"./Compare":Compare,"@/app/lib/business-settings":{tierKeys:["essential","professional"]},
  "@/app/lib/config-store":{current:async()=>({settings})},"@/app/lib/auth":{},
  "@/app/lib/billing-access":{billingAccess:async()=>({limits:{name:"Free"},status:"inactive"})},
  "next-auth":{getServerSession:async()=>({user:{id:"fixture"}})},
  "@/app/lib/stripe-billing":{checkoutConfig:()=>assert.fail("Maintenance must keep checkout off")}
 }).default
 const html=async()=>renderToStaticMarkup(await page())
 assert.match(await html(),/No subscriptions are currently listed/)
 plan.available=true
 const first=await html()
 assert.match(first,/£125.00/)
 assert.match(first,/No listed plan meets/)
 assert.doesNotMatch(first,/Hidden|<form|days free/)
 plan.creative=true
 assert.match(await html(),/Matching plans · Sample/)
 entries={cameras:"1"}
 assert.match(await html(),/No listed plan meets/)
 plan.recording=true
 assert.match(await html(),/Matching plans · Sample/)
})

test("Stripe review requires administrator, origin and rate budget and returns counts only",async()=>{
 let user={id:"staff",staffVerified:true},allowed=true,calls=0
 const account={object:"account",charges_enabled:true,payouts_enabled:false,requirements:{currently_due:[],past_due:[],pending_verification:["internal"]}}
 const route=load("app/api/v1/stripe-readiness/route.ts",{
  "next-auth":{getServerSession:async()=>({user})},"@/app/lib/auth":{},
  "@/app/lib/accountLimits":{allowAttempt:async()=>allowed},
  "@/app/lib/stripe-billing":{stripeConfig:()=>({isLive:true}),stripeRequest:async(...args)=>{assert.deepEqual(args,["account"]);calls++;return account}}
 })
 const check=(origin="https://test.invalid")=>route.POST(new Request("https://test.invalid/api/v1/stripe-readiness",{method:"POST",headers:{origin}}))
 assert.equal((await check()).status,403)
 user.adminVerified=true
 assert.equal((await check("https://other.invalid")).status,403)
 allowed=false
 assert.equal((await check()).status,429)
 assert.equal(calls,0)
 allowed=true
 const response=await check()
 const {checkedAt,...summary}=await response.json()
 assert.deepEqual(summary,{mode:"Live",charges:true,payouts:false,due:0,overdue:0,pending:1})
 assert.match(response.headers.get("cache-control"),/no-store/)
 delete account.requirements
 assert.equal((await check()).status,503)
})
test("relay credential requests are limited before contacting provider and filter untrusted URLs",async()=>{
 let allowed=false,calls=0
 const old=global.fetch
 try{
  global.fetch=async(url,init)=>{
   assert.equal(init.redirect,"error")
   calls++
   return Response.json({iceServers:[{urls:["turn:turn.cloudflare.com:3478?transport=udp","turn:other.invalid:443?transport=tcp"],username:"sample",credential:"fixture"}]})
  }
  const route=load("app/api/v1/rtc/route.ts",{
   "next-auth":{getServerSession:async()=>({user:{id:"member"}})},"@/app/lib/auth":{},
   "@/app/lib/accountLimits":{allowAttempt:async(scope,id)=>scope==="relay"&&id==="member"&&allowed}
  },{env:{TURN_KEY_ID:"example",TURN_API_TOKEN:"fixture"}})
  const check=async()=>await (await route.POST(new Request("https://test.invalid/api/v1/rtc",{method:"POST",headers:{origin:"https://test.invalid"}}))).json()
  assert.equal((await check()).iceServers.length,1)
  assert.equal(calls,0)
  allowed=true
  assert.deepEqual((await check()).iceServers[1].urls,["turn:turn.cloudflare.com:3478?transport=udp"])
  assert.equal(calls,1)
 }finally{global.fetch=old}
})
test("Only a usable saved name can appear on the home page and account button",()=>{
  const user={id:"member",email:"owner@example.test",name:null}
  const hooks={"next-auth/react":{useSession:()=>({status:"authenticated",data:{user}})}}
  const Welcome=load("app/Welcome.tsx",hooks).default
  const Menu=load("app/AccountMenu.tsx",hooks).default
  const html=()=>[Welcome,Menu].map(component=>renderToStaticMarkup(React.createElement(component))).join("")
  for(const name of [null,undefined,"   ",user.email,"A <different@example.com>","Alias＠example.com","\u200b"]){
    user.name=name
    assert.match(html(),/Welcome back.*Add your name.*My account/)
    assert.doesNotMatch(html(),/example|@|＠/)
  }
  for(const name of ["Élodie","O’Connor","王小明","أمينة","Ana María"]){
    user.name="  "+name+" "
    const result=html()
    assert.equal(result.split(name).length,3)
    assert.match(result,/Welcome, .*Edit welcome name/)
    assert.doesNotMatch(result,/example/)
  }
})
test("Order search and customer downloads join test quotes to deliveries without sharing private job data",()=>{
 const {findOrders,orderSummary}=load("app/Market.tsx",{"./FashionLook":()=>null,"./CryptoDemo":()=>null,"./PlanFile":()=>null,"./lib/planning":require("../app/lib/planning.ts"),"../trust/lib/catalog":{},"./MediaGuide":()=>null})
 const order={created:1700000000000,status:"Test paid",total:6899,id:"aa116677-8888-4111-9111-0000bb22cc33",
  deliveryId:"privateID",express:{window:"Afternoon",to:"privateAddress"},
  items:[{name:"City jacket",seller:"Sample seller",option:"Medium",qty:1,price:6400},{name:"Express",seller:"Demo",option:"Afternoon",qty:1,price:499}],
  delivery:{trackingNumber:"KIN-0000-1111-2222-ABCD",state:"Handover missed",pin:"secretCode"}}
 for(const query of ["kin000011112222abcd","MKT aa11 6677 bb22 cc33","city JACKET","sample seller"]){
  assert.deepEqual(findOrders([order],query,"Handover missed"),[order])
  assert.deepEqual(findOrders([order],query,"Delivered"),[])
 }
 assert.deepEqual(findOrders([order],"privateAddress","All orders"),[])
 const file=JSON.stringify(orderSummary(order))
 for(const value of ["MKT-AA11-6677-BB22-CC33",order.delivery.trackingNumber,"Handover missed","68.99","64.00","4.99","Afternoon"])assert.ok(file.includes(value))
 assert.doesNotMatch(file,/private|secretCode|8888-4111/)
})

test("two directory instances preserve all 56 links and unique language-aware accessible references",()=>{
 const {groups}=load("app/Directory.tsx",{})
 const expected=groups.flatMap(g=>g[2]).map(([,path])=>path)
 for(const language of ["en","nl","sv","fr","es"]){
  const {Directory}=load("app/Directory.tsx",{
   "./GlobalDisplay":{useDisplayPreferences:()=>({prefs:{language,region:"",currency:"GBP"}})},
   "next-auth/react":{useSession:()=>({status:"unauthenticated"})}
  })
  const html=renderToStaticMarkup(React.createElement(React.Fragment,null,React.createElement(Directory,{compact:true}),React.createElement(Directory,{compact:true})))
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
  assert.equal(ids.length,new Set(ids).size,language)
  const refs=[...html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)].flatMap(m=>m[1].split(" "))
  assert.equal(refs.length,2*56*5,language)
  for(const ref of refs)assert.ok(ids.includes(ref),ref)
  const serviceLinks=[...html.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*aria-labelledby="[^"]+"[^>]*aria-describedby="[^"]+"/g)].map(m=>m[1].replaceAll("&amp;","&"))
  assert.deepEqual(serviceLinks,[...expected,...expected],language)
  assert.equal([...html.matchAll(new RegExp('id="[^"]+-title" lang="'+language+'"','g'))].length,112,language)
  assert.equal([...html.matchAll(/id="[^"]+-hint" class="kv-hint" lang="en"/g)].length,112)
  assert.equal([...html.matchAll(/id="[^"]+-pin" class="sr-only" lang="en"/g)].length,112)
 }
})
