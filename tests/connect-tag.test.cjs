const test=require("node:test")
const assert=require("node:assert/strict")
const {connectURL,useTagOnce,isSetupTag}=require("../trust/lib/connect-tag.ts")
const record=(value=connectURL,type="url")=>({recordType:type,data:new DataView(new TextEncoder().encode(value).buffer)})
test("setup tags accept only one exact public URL and do not grant access",()=>{
 assert.equal(connectURL,"https://www.kinsesogroups.co.uk/trust/connect")
 assert(isSetupTag([record()]))
 for(const wrong of [[],[record(),record()],[record(connectURL,"text")],[record(connectURL+"?id=other")],[record(connectURL+"#test")],[record(connectURL.toUpperCase())],[record("http://www.kinsesogroups.co.uk/trust/connect")],[{recordType:"url"}]])assert.equal(isSetupTag(wrong),false)
})
test("tag write has no device information and always requests overwrite protection",async()=>{
 const results=[],a=new AbortController()
 const stub={write:async(m,opts)=>{assert.deepEqual(m,{records:[{recordType:"url",data:connectURL}]});assert.equal(opts.overwrite,false);assert.equal(opts.signal,a.signal)}}
 useTagOnce(stub,"write",a.signal,r=>results.push(r))
 await new Promise(r=>setImmediate(r))
 assert.deepEqual(results,["written"])
})
test("a read checks a single record and ignores subsequent events",()=>{
 const stub={scan:async()=>{}},a=new AbortController(),results=[]
 useTagOnce(stub,"verify",a.signal,r=>results.push(r))
 const cb=stub.onreading
 cb({message:{records:[record()]}})
 cb({message:{records:[]}})
 assert.equal(stub.onreading,null)
 assert.deepEqual(results,["match"])
})
test("cancelled and refused NFC operations cannot claim a match",async()=>{
 const stub={scan:async()=>{},write:async()=>{throw Error("denied")}},a=new AbortController(),out=[]
 useTagOnce(stub,"verify",a.signal,r=>out.push(r))
 const cb=stub.onreading
 a.abort()
 cb({message:{records:[record()]}})
 assert.equal(stub.onreading,null)
 useTagOnce(stub,"write",new AbortController().signal,r=>out.push(r))
 await new Promise(r=>setImmediate(r))
 assert.deepEqual(out,["failed"])
})
