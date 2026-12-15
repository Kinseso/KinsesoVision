const {test}=require("node:test")
const assert=require("node:assert/strict")
const {classify,en,fr,lookup,correct}=require("../app/academy/course.ts")
const {series,forecast}=require("../app/business-analysis/model.ts")
test("Both languages cover every lesson with aligned assessment keys",()=>{
 for(const course of [en,fr]){
  assert.equal(course.length,9)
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
