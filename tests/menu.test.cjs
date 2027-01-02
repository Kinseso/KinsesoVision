const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs")
const ts=require("typescript")
const display=require("../app/lib/display-preferences.ts"),globalDisplay={}
const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}
new Function("exports","require",ts.transpileModule(fs.readFileSync("app/GlobalDisplay.tsx","utf8"),{compilerOptions}).outputText)(globalDisplay,key=>key==="./lib/display-preferences"?display:require(key))
const directory={}
new Function("exports","require",ts.transpileModule(fs.readFileSync("app/Directory.tsx","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(directory,key=>key==="./GlobalDisplay"?globalDisplay:key==="./lib/display-preferences"?display:require(key))
const paths=directory.groups.flatMap(([, ,items])=>items.map(([,path])=>path))
const checks=fs.readFileSync("app/test-centre/page.tsx","utf8")
test("Directory targets exist and are unique",()=>{
 assert.ok(paths.length>40)
 assert.equal(paths.length,new Set(paths).size)
 for(const p of paths)assert.ok(p.startsWith("/trust/")||["app","app/(sectors)"].some(base=>fs.existsSync(base+p+"/page.tsx")),p)
})
test("Guides include MP4, captions and text",()=>{
 for(const [name,[title,...steps]] of Object.entries(require("../app/guides.json"))){
 const base="public/guides/"+name
 assert.ok(fs.statSync(base+".mp4").size>1024)
 const captions=fs.readFileSync(base+".vtt","utf8")
 for(const [a,b] of steps)assert.ok(captions.includes(a)&&captions.includes(b),title)
 }
})

for(const path of paths)test("Menu destination and task "+path,()=>{
 assert.equal(directory.returnTarget(path),path)
 assert.ok(checks.includes(JSON.stringify(path)+':"'),path)
 if(path.startsWith("/trust/app/"))assert.ok(fs.readFileSync("trust/app/desk.tsx","utf8").includes(JSON.stringify(path.split("/").pop())))
 else if(path.startsWith("/trust/creators?")){
  const view=path.split("=")[1]
  const file=({design:"Creative",live:"Calls",advertise:"studio",earnings:"studio"})[view]||"community"
  assert.ok(fs.readFileSync("trust/app/"+file+".tsx","utf8").includes(JSON.stringify(view)))
 }else if(path.startsWith("/trust/"))assert.ok(fs.readFileSync("trust/app/site.tsx","utf8").includes(JSON.stringify(path.slice(7))))
})
test("Sign-in return destinations must belong to the directory",()=>{
 for(const p of ["https://example.com","//example.com","/login","/register","/api/v1/shop","/trust/creators?view=external"])assert.equal(directory.returnTarget(p),"/")
})
test("Legacy names remain searchable",()=>{
 for(const [name,path] of [["community chat","/trust/creators?view=friends"],["creator tools","/trust/creators?view=design"],["barber","/salon"],["reports","/report"],["discover","/blog"]])assert.ok(directory.aliases[path].includes(name))
})
test("Each directory destination resolves to its own tab label, including the profile redirect",()=>{
 for(const route of paths){
  const url=new URL(route,"https://example.invalid")
  assert.equal(directory.servicePath(url.pathname,url.searchParams.get("view")),route)
 }
 assert.equal(directory.servicePath("/trust/creators","profile"),"/profile")
 assert.equal(directory.servicePath("/trust/creators","not-a-view"),"/trust/creators")
 assert.ok(directory.matchesSearch(directory.aliases["/logistics"],"tracking number"))
})

test("tab shortcuts allow six unique directory routes only",()=>{
 const bad=["//bad","/login","javascript:void(0)","/api/v1/control",{},null,"/profile?secret=1"]
 for(const value of [null,"/crypto",bad,{}])assert.deepEqual(directory.cleanPins(value),[])
 assert.deepEqual(directory.cleanPins([...bad,paths[0],...paths]),paths.slice(0,6))
 assert.deepEqual(directory.cleanPins(["/trust/creators?view=friends"]),["/trust/creators?view=friends"])
})
test("directory search handles accents, hyphens and reordered words",()=>{
 for(const value of ["Créative Pilot","pilot-creative","PILOT   creative"])assert.ok(directory.matchesSearch("AI Creative Pilot",value))
 assert.ok(directory.matchesSearch("Beauty"," "))
 for(const value of ["***","creative music"])assert.equal(directory.matchesSearch("AI Creative Pilot",value),false)
})
test("Menu video cards have distinct local films, preview images and readable steps",()=>{
 const films=require("../app/tours.json")
 assert.equal(new Set(films.map(f=>f[0])).size,12)
 for(const [id,title,colour,...steps] of films){
  assert.match(id,/^[a-z]+$/)
  assert.ok(title)
  assert.match(colour,/^#[a-f0-9]{6}$/i)
  assert.equal(steps.length,3)
  for(const [icon,heading,copy] of steps)assert.ok(icon&&heading&&copy)
  for(const ext of ["mp4","webp"]){
   const size=fs.statSync("public/tours/"+id+"."+ext).size
   assert.ok(size>1024&&size<(ext==="webp"?10000:300000))
  }
 }
})
test("All apps has one clear service description per destination and marks restricted journeys",()=>{
 const {serviceInfo}=directory
 assert.deepEqual(Object.keys(serviceInfo).sort(),require("../scripts/public-menu.json").slice().sort())
 assert.equal(new Set(paths.map(p=>serviceInfo[p][1])).size,paths.length)
 for(const p of paths)assert.ok(serviceInfo[p][1].length>20,p)
 for(const p of ["/trust/app/arrival-id","/trust/app/gateway","/payments","/crypto","/marketplace","/orders","/logistics","/trust/creators?view=earnings","/trust/creators?view=advertise"])assert.equal(serviceInfo[p][0],"Simulation",p)
 assert.equal(serviceInfo["/pricing"][0],"Preview")
 assert.equal(serviceInfo["/browser"][0],"Tool")
})
