const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs")
const films=require("../app/academy/films.json")
for(const [id,scenes] of Object.entries(films))test("Narrated portrait film and bilingual captions · "+id,()=>{
 const base="public/learn/"+id
 const mp4=fs.readFileSync(base+".mp4")
 assert.ok(mp4.indexOf("moov")>0&&mp4.indexOf("moov")<mp4.indexOf("mdat"))
 assert.ok(mp4.includes("avc1")&&mp4.includes("mp4a"))
 assert.ok(fs.statSync(base+".webp").size<100000)
 const tracks=["en","fr"].map(lang=>fs.readFileSync(base+"."+lang+".vtt","utf8").trim().split("\n\n"))
 for(const [j,track] of tracks.entries()){
  assert.equal(track[0],"WEBVTT")
  assert.equal(track.length,scenes.length+1)
  let previous="00:00:00.000"
  scenes.forEach((s,i)=>{
   const [time,line]=track[i+1].split("\n")
   assert.equal(line,s[j+2])
   assert.equal(time,tracks[0][i+1].split("\n")[0])
   const [start,end]=time.split(" --> ")
   assert.equal(start,previous)
   assert.ok(end>start)
   previous=end
  })
 }
})
