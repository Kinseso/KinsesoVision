const {test}=require("node:test")
const assert=require("node:assert/strict")
const {scene,blank,subtitles}=require("../app/lib/creative/project.ts")
test("SRT numbers nonempty cues, respects gaps, escapes markup and uses narration fallback",()=>{
 const p={...blank(),scenes:[scene(),{...scene(),caption:"<title>"},{...scene(),narration:"With\ncare"}]}
 assert.equal(subtitles(p,"srt"),"1\n00:00:05,000 --> 00:00:10,000\n&lt;title&gt;\n\n2\n00:00:10,000 --> 00:00:15,000\nWith care\n\n")
 assert.match(subtitles(p),/^WEBVTT\n\n00:00:05\.000/)
 assert.equal(subtitles(blank(),"srt"),"")
})
