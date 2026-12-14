const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs")
test("Directory targets exist and are unique",()=>{
 const paths=Array.from(fs.readFileSync("app/Directory.tsx","utf8").matchAll(/\["[^"]+","(\/[^"]+)"\]/g),m=>m[1])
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
