const {test}=require("node:test")
const assert=require("node:assert/strict")
const {scene,blank,subtitles}=require("../app/lib/creative/project.ts")
test("SRT numbers nonempty cues, respects gaps, escapes markup and uses narration fallback",()=>{
 const p={...blank(),scenes:[scene(),{...scene(),caption:"<title>"},{...scene(),narration:"With\ncare"}]}
 assert.equal(subtitles(p,"srt"),"1\n00:00:05,000 --> 00:00:10,000\n&lt;title&gt;\n\n2\n00:00:10,000 --> 00:00:15,000\nWith care\n\n")
 assert.match(subtitles(p),/^WEBVTT\n\n00:00:05\.000/)
 assert.equal(subtitles(blank(),"srt"),"")
})

test("Timed transcripts keep multilingual text, skip silent scenes and preserve elapsed time",()=>{
 const {transcript,scriptTimeline}=require("../app/lib/creative/project.ts")
 const p={...blank(),scenes:[{...scene(),duration:30},{...scene(),duration:30,caption:"   ",narration:"مرحباً\n世界"},{...scene(),caption:"Café",narration:"Other"}]}
 assert.equal(transcript(p),"00:30 – 01:00\nمرحباً 世界\n\n01:00 – 01:05\nCafé")
 assert.deepEqual(scriptTimeline(p).map(c=>c.source),["No text","Script","Caption"])
 assert.match(subtitles(p),/مرحباً 世界/)
 assert.equal(transcript(blank()),"")
})
