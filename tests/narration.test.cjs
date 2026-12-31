const test=require("node:test")
const assert=require("node:assert/strict")
const fs=require("node:fs")
const tracks=require("../app/video/narration.json")
const lessons=require("../app/academy/films.json")
const tours=require("../app/tours.json")
const guides=require("../app/guides.json")
const originals=new Set([
 ...Object.keys(lessons).map(id=>"/learn/"+id),
 ...tours.map(([id])=>"/tours/"+id),
 ...Object.keys(guides).map(id=>"/guides/"+id),
 ...["case","cabin","vault"].map(id=>"/trustcloud/"+id)
])
test("every editorial film has a separate narration",()=>assert.deepEqual(new Set(Object.keys(tracks)),originals))
function captions(name){
 const [header,...rows]=fs.readFileSync(name,"utf8").trim().split("\n\n")
 assert.equal(header,"WEBVTT")
 let last="00:00:00.000"
 return rows.map(row=>{
  const [cue,...lines]=row.split("\n")
  const [a,b]=cue.split(" --> ")
  assert.ok(a>=last,"captions must not overlap")
  assert.ok(b>a&&lines.join(" ").trim().length)
  last=b
  return {cue,text:lines.join(" ")}
 })
}
test("personal welcome and original product tour can both play",()=>{
 const html=fs.readFileSync("app/page.tsx","utf8")
 assert.match(html,/<Film id="welcome"/)
 assert.match(html,/<Directory welcome=\{<FounderWelcome\s*\/>\}/)
 const directory=fs.readFileSync("app/Directory.tsx","utf8")
 const position=directory.indexOf("{!compact&&welcome}")
 assert.ok(position>=0&&position<directory.indexOf('className="kv-intro"'),"welcome precedes the main shortcuts and filtered tour")
 for(const name of ["welcome","founder"]){
  const prefix="public/learn/"+name
  const file=fs.readFileSync(prefix+".mp4")
  assert.ok(file.includes("avc1")&&file.includes("mp4a"))
  assert.ok(fs.statSync(prefix+".webp").size>1000)
  assert.deepEqual(captions(prefix+".en.vtt").map(v=>v.cue),captions(prefix+".fr.vtt").map(v=>v.cue))
 }
})
for(const [key,words] of Object.entries(tracks))test("founder narration with an intact original "+key,()=>{
 assert.ok(originals.has(key))
 assert.ok(fs.statSync("public"+key+".mp4").size>1024)
 const source="public/narrated"+key
 const file=fs.readFileSync(source+".mp4")
 assert.ok(file.includes("avc1")&&file.includes("mp4a"))
 assert.ok(file.indexOf("moov")>0&&file.indexOf("moov")<file.indexOf("mdat"))
 const english=captions(source+".en.vtt")
 assert.deepEqual(english.map(v=>v.text),words)
 if(key.startsWith("/learn/"))assert.deepEqual(english.map(v=>v.cue),captions("public"+key+".fr.vtt").map(v=>v.cue))
})
