const test=require("node:test"),assert=require("node:assert/strict")
const {activeTick,reminderDue,reminderInterval}=require("../trust/lib/pilot-reminder.ts")
test("Social Hub tips respect the weekly boundary, disabled state and invalid storage",()=>{
 const now=1800000000000
 assert.equal(reminderInterval,604800000)
 assert.equal(reminderDue(null,now),true)
 const next=String(now+reminderInterval)
 assert.equal(reminderDue(next,now+reminderInterval-1),false)
 assert.equal(reminderDue(next,now+reminderInterval),true)
 for(const raw of ["off","", "broken","-1","Infinity","9999999999999999"])assert.equal(reminderDue(raw,now),false)
})
test("only active browsing advances the 45 second wait",()=>{
 let seconds=0
 for(let n=0;n<44;n++)seconds=activeTick(seconds,1000,true)
 assert.equal(seconds,44)
 for(const [idle,eligible] of [[31000,true],[0,false],[-1,true],[Infinity,true]])assert.equal(activeTick(seconds,idle,eligible),44)
 assert.equal(activeTick(seconds,30000,true),45)
})
