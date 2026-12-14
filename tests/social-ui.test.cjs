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
