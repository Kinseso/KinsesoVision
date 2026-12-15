const {test}=require('node:test')
const assert=require('node:assert/strict')
const {playback}=require('../trust/lib/playback.ts')
test("verified bytes support seeks, suffixes and private responses",async()=>{
 const bytes=new Uint8Array([0,1,2,3]).buffer
 for(const [range,status,want,header] of [
  [null,200,[0,1,2,3],null],["bytes=1-2",206,[1,2],"bytes 1-2/4"],
  ["bytes=3-",206,[3],"bytes 3-3/4"],["bytes=-2",206,[2,3],"bytes 2-3/4"],
  ["bytes=1-99",206,[1,2,3],"bytes 1-3/4"],["bytes=4-",416,[],"bytes */4"],
  ["bytes=3-1",416,[],"bytes */4"],["bytes=-0",416,[],"bytes */4"]
 ]){
  const res=playback(bytes,range)
  assert.equal(res.status,status)
  assert.equal(res.headers.get("content-range"),header)
  assert.match(res.headers.get("cache-control"),/private.*no-store/)
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],want)
 }
})
