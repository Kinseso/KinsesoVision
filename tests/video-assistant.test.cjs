const test=require("node:test"), assert=require("node:assert/strict")
const {parseVideo,control,registerPlayer,videoRequest}=require("../app/video/commands.ts")
function player(){
 return Object.assign(new EventTarget(),{
  src:"blob:local",isConnected:true,getClientRects:()=>[{}],scrollIntoView(){},
  paused:true,async play(){this.paused=false;this.dispatchEvent(new Event("play"))},
  pause(){this.paused=true},currentTime:9,duration:22,playbackRate:1,muted:false
 })
}
test("video prompts only accept single, explicit playback commands",()=>{
 for(const text of ["share my recording","play then send it","constructor","play the tour and delete","go to 0:74","go to -1 minute","x".repeat(141)])
  assert.equal(parseVideo(text),undefined)
 assert.equal(parseVideo("Could you please pause the lesson?").op,"pause")
 assert.equal(parseVideo("rewind the video"),undefined)
 assert.equal(parseVideo("go back ten seconds").seconds,10)
 assert.equal(parseVideo("Skip forward 1 minute please").seconds,60)
 assert.equal(parseVideo("play the founder video").target,"founder")
 assert.equal(parseVideo("go to 2:30").seconds,150)
})
test("local control clamps offsets and retains safe controls on unsupported actions",()=>{
 const v=player()
 const ask=q=>control(v,parseVideo(q),"recording",assert.fail)
 ask("Play the video")
 assert.equal(v.paused,false)
 ask("pause the tour")
 assert.equal(v.paused,false)
 ask("pause")
 assert.equal(v.paused,true)
 ask("Rewind 30 seconds");assert.equal(v.currentTime,0)
 ask("skip 30 seconds");assert.equal(v.currentTime,22)
 ask("go to 0:08")
 assert.match(ask("go to 7:00"),/ends at 0:22/)
 assert.match(ask("how long is left?"),/0:14 remaining/)
 ask("mute");assert.equal(v.muted,true)
 ask("unmute");assert.equal(v.muted,false)
 ask("slow down");assert.equal(v.playbackRate,.5)
 ask("normal speed");assert.equal(v.playbackRate,1)
 v.duration=NaN
 assert.match(ask("rewind 5 seconds"),/load/)
})
test("central assistant never guesses a player or controls a detached recording",()=>{
 const a=player(),b=player()
 const dispose=[registerPlayer(a,"tour",()=>{}),registerPlayer(b,"founder",()=>{})]
 try{
  assert.equal(videoRequest("What can you do?"),undefined)
  assert.match(videoRequest("play").text,/Choose/)
  assert.ok(a.paused&&b.paused)
  videoRequest("play the welcome video")
  assert.ok(a.paused&&!b.paused)
  videoRequest("Play the product tour")
  assert.ok(!a.paused&&b.paused)
  b.isConnected=false
  videoRequest("pause the founder video")
  assert.equal(a.paused,false)
  videoRequest("pause")
  assert.equal(a.paused,true)
 }finally{dispose.forEach(f=>f())}
 assert.match(videoRequest("play").text,/Open a video/)
})
