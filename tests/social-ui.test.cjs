const {test}=require("node:test");
const assert=require("node:assert/strict");
const ts=require("typescript"), React=require("react");
const {renderToStaticMarkup}=require("react-dom/server");
const fs=require("node:fs");
function load(file,mocks){
  const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText;
  const exports={};
  new Function("exports","require",code)(exports,key=>mocks[key]??require(key));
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
 const Search=load("app/Tools.tsx",{react:{useState:x=>[x===""?query:x,()=>{}]},"./Directory":directory,"./articles":load("app/articles.ts",{})}).Search
 const html=()=>renderToStaticMarkup(React.createElement(Search))
 assert.match(html(),/href="\/insurance"/)
 assert.match(html(),/href="\/blog\/compare-cover"/)
 query="camera gps"
 assert.match(html(),/href="\/trust\/app\/live"/)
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
 const route=load("app/api/v1/rtc/route.ts",{"next-auth":{getServerSession:async()=>({user})},"@/app/lib/auth":{}})
 const request=origin=>route.POST(new Request("https://test.invalid/api/v1/rtc",{headers:{origin}}))
 assert.equal((await request("https://test.invalid")).status,401)
 user={id:"demo"}
 assert.equal((await request("https://wrong.invalid")).status,403)
 assert.equal((await (await request("https://test.invalid")).json()).iceServers[0].urls,"stun:stun.cloudflare.com:3478")
})
test("Motion starts paused, defers video and provides relevant section links",()=>{
 let path="/"
 const {HomeArt,SectionArt}=load("app/VisionMotion.tsx",{"next/navigation":{usePathname:()=>path}})
 const render=Component=>renderToStaticMarkup(React.createElement(Component))
 const html=render(HomeArt)
 assert.match(html,/poster="\/vision.jpg"/)
 assert.match(html,/preload="none"/)
 assert.doesNotMatch(html,/src=".*mp4"/)
 assert.match(html,/aria-label="Play motion"/)
 assert.equal(render(SectionArt),"")
 for(const [route,target] of [["/marketplace","/blog/first-order"],["/insurance","/blog/compare-cover"],["/trust/app/live","/blog/recording-check"]]){
  path=route
  assert.ok(render(SectionArt).includes('href="'+target+'"'))
  assert.doesNotMatch(render(SectionArt),/<video/)
 }
})
