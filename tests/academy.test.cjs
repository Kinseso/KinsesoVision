const {test}=require("node:test")
const assert=require("node:assert/strict")
const {calculate,classify,en,fr,lookup,correct}=require("../app/academy/course.ts")
const {series,forecast}=require("../app/business-analysis/model.ts")
test("Both languages cover every lesson with aligned assessment keys",()=>{
 for(const course of [en,fr]){
  assert.equal(course.length,12)
  course.forEach((row,i)=>{
   assert.equal(row.length,8)
   assert.equal(new Set(row[5]).size,3)
   assert.ok(row[5][correct[i]])
   assert.equal(lookup(course,row[0]),i)
  })
 }
})
test("Tutor finds relevant material and declines unknown words",()=>{
 assert.equal(lookup(en,"What is the median?"),7)
 assert.equal(lookup(fr,"médiane"),7)
 assert.equal(lookup(en,"phishing"),2)
 assert.equal(lookup(en,"xyzzy"),-1)
})
test("Changing training examples changes classification, ties are visible",()=>{
 assert.equal(classify(5,900,400),"grape")
 assert.equal(classify(5,600,400),"melon")
 assert.equal(classify(5,795,400),"tie")
})
test("Forecast uses past data only, handles negatives and ties",()=>{
 const r=forecast([-2,0,2,4,6,8])
 assert.equal(r.next,10)
 assert.equal(r.linear,0)
 assert.equal(r.flat,2)
 const constant=forecast([2,2,2,2,2,2])
 assert.equal(constant.useTrend,false)
 assert.equal(constant.next,2)
 const shock=forecast([1,1,1,1,1,10])
 assert.equal(shock.linear,3)
 assert.equal(shock.flat,3)
 assert.equal(shock.next,10)
 assert.throws(()=>forecast([1,2,3,4,5,NaN]))
})
test("Require consecutive periods and valid, complete numeric data",()=>{
 const s="Week,Sales\n1,0\n2,1\n3,2\n4,3\n5,4\n6,-2.20"
 assert.equal(series(s).values[5],-2.2)
 for(const v of ["6,","5,1","7,1","6,=2","6,1.999","6,Infinity","6,1,2",""])assert.throws(()=>series(s.replace("6,-2.20",v)))
})

test("Project calculations handle empty groups and impossible counts",()=>{
 assert.deepEqual(calculate(9,[12,60,15,100]),[20,15])
 assert.deepEqual(calculate(9,[0,0,0,1]),[null,0])
 assert.equal(calculate(9,[2,1,1,2]),null)
 assert.deepEqual(calculate(10,[12,10,18,22]),[3])
 assert.deepEqual(calculate(11,[8,2,0]),[80,100])
 assert.deepEqual(calculate(11,[0,0,0]),[null,null])
 for(const v of [-1,0.5,NaN,10001])assert.equal(calculate(11,[v,0,0]),null)
})

test("Every lesson requires both quiz and practical credit to issue a self-study certificate",()=>{
 const {completed,steps,learnerName}=require("../app/academy/challenges.ts")
 const all=en.map((_,i)=>i)
 assert.equal(steps.length,en.length)
 for(const i of all){
  const less=all.filter(n=>n!==i)
  assert.equal(completed(all,less),false)
  assert.equal(completed(less,all),false)
  for(const exercise of steps[i])assert.equal(new Set(exercise).size,4)
 }
 assert.equal(completed(all,all),true)
 assert.equal(learnerName("  Léo  \u202e "),"Léo")
})
test("Academy branding is consistent across the directory, lessons, captions and certificates",()=>{
 const fs=require("node:fs")
 for(const path of ["app/Directory.tsx","app/academy/page.tsx","app/academy/films.json","app/business-analysis/page.tsx","app/page.tsx","app/releases/page.tsx","public/learn/welcome.en.vtt","public/learn/welcome.fr.vtt","trust/app/site.tsx"]){
  const copy=fs.readFileSync(path,"utf8")
  assert.match(copy,/Kinseso Academy/,path)
  assert.doesNotMatch(copy,/\bKinses Academy\b/i,path)
 }
 const certificate=fs.readFileSync("app/academy/Practice.tsx","utf8")
 assert.ok(certificate.includes("K I N S E S O    A C A D E M Y"))
 assert.ok(certificate.includes("Kinseso-Academy.png"))
 assert.ok(fs.readFileSync("scripts/academy-films.cjs","utf8").includes("KINSESO ACADEMY"))
})
test("All classes have video. Attendance excludes seeks, stalls and replay",()=>{
 const {addTime,percent,classes}=require("../app/academy/attendance.ts")
 assert.equal(classes.length,15)
 assert.deepEqual(new Set(classes),new Set(Object.keys(require("../app/academy/films.json")).filter(k=>k!=="welcome")))
 const ticks=new Set()
 for(const args of [[-1,15,.1,1],[0,48,.3,1],[2,5,3,1],[9,1,.2,1]])addTime(ticks,...args)
 assert.equal(ticks.size,0)
 for(const speed of [1,2])addTime(ticks,0,1,1/speed,speed)
 assert.equal(ticks.size,10)
 assert.equal(percent({ticks:[...ticks],total:13}),76)
})
