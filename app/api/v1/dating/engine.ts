import {z} from "zod"
import {cities,goals,interests,plans,type Profile,type View,type Call} from "../../../dating/model.ts"
const profile=z.object({name:z.string().trim().regex(/^\p{L}[\p{L} -]{1,19}$/u),age:z.number().int().min(18).max(99),city:z.enum(cities),goal:z.enum(goals),plan:z.enum(plans),portrait:z.number().int().min(0).max(5),tags:z.array(z.enum(interests)).min(1).max(5).refine(t=>new Set(t).size===t.length)}).strict()
type Person={id:string,p:Profile,likes:string[],saved:string[],passes:string[],blocked:string[]}
export type Room={people:Person[],chat:View["chat"],calls:Call[]}
export const empty=():Room=>({people:[],chat:[],calls:[]})
export function act(r:Room,id:string,a:any,now=Date.now()){
 const fail=()=>{throw new Error("Unavailable")}
 r.calls=r.calls.filter(c=>now-c.at<(c.answer?1800000:90000))
 let me=r.people.find(x=>x.id===id)
 if(a.op==="join"){
  const p=profile.parse(a.profile)
  if(a.adult!==true)return fail()
  if(me)me.p=p
  else{
   if(r.people.length>=12)return fail()
   me={id,p,likes:[],passes:[],blocked:[],saved:[]}
   r.people.push(me)
  }
 }
 if(!me)return fail()
 const self=me
 const visible=(x:Person)=>x.id!==id&&!self.blocked.includes(x.id)&&!x.blocked.includes(id)
 const mutual=(x:Person)=>self.likes.includes(x.id)&&x.likes.includes(id)
 const involved=(c:{from:string,to:string})=>c.from===id||c.to===id
 const remove=(x:Person,key:"likes"|"passes"|"saved",who:string)=>{x[key]=x[key].filter(i=>i!==who)}
 let report:undefined|{by:string,subject:string,reason:string,at:number}
 if(a.op==="leave"){
  r.people=r.people.filter(x=>x!==self)
  for(const x of r.people)for(const k of ["likes","passes","saved"] as const)remove(x,k,id)
  r.chat=r.chat.filter(c=>!involved(c))
  r.calls=r.calls.filter(c=>!involved(c))
  return {view:null,report}
 }
 if(a.op==="reset")self.passes=[]
 else if(!["join","read"].includes(a.op)){
  const x=r.people.find(y=>visible(y)&&y.id===a.target)
  if(!x)return fail()
  const other=x.id
  const pair=(c:{from:string,to:string})=>involved(c)&&(c.from===other||c.to===other)
  if(a.op==="like"||a.op==="pass"){
   if(mutual(x))return fail()
   remove(self,"passes",other);remove(self,"likes",other)
   self[a.op==="like"?"likes":"passes"].push(other)
  }else if(a.op==="save"){
   if(self.saved.includes(other))remove(self,"saved",other)
   else self.saved.push(other)
  }else if(["unmatch","block","report"].includes(a.op)){
   if(a.op==="report"){
    report={by:id,subject:other,at:now,reason:z.enum(["Underage","Harassment","Scam","Other"]).parse(a.reason)}
   }
   if(a.op==="unmatch"&&!mutual(x))return fail()
   if(a.op!=="unmatch")self.blocked.push(other)
   for(const k of ["likes","saved","passes"] as const){remove(self,k,other);remove(x,k,id)}
   self.passes.push(other);x.passes.push(id)
   r.chat=r.chat.filter(c=>!pair(c));r.calls=r.calls.filter(c=>!pair(c))
  }else{
   if(!mutual(x))return fail()
   if(a.op==="message"){
    const text=z.string().trim().min(1).max(300).parse(a.text)
    if(/https?:|www\.|@|(?:\d[ .-]*){7}/i.test(text)||r.chat.filter(c=>c.from===id&&now-c.at<60000).length>=20)return fail()
    r.chat.push({from:id,to:other,text,at:now})
    r.chat=r.chat.slice(-300)
   }else if(a.op==="offer"){
    if(r.calls.some(c=>involved(c)||c.to===other||c.from===other))return fail()
    r.calls.push({from:id,to:other,id:crypto.randomUUID(),at:now,video:a.video===true,offer:z.string().min(1).max(24000).parse(a.sdp)})
   }else{
    const call=r.calls.find(c=>pair(c)&&c.id===a.call)
    if(!call)return fail()
    if(a.op==="end")r.calls=r.calls.filter(c=>c!==call)
    else if(a.op==="answer"&&call.to===id&&!call.answer)call.answer=z.string().min(1).max(24000).parse(a.sdp)
    else return fail()
   }
  }
 }
 const members=r.people.filter(visible).map(x=>({...x.p,id:x.id,matched:mutual(x),liked:self.likes.includes(x.id),passed:self.passes.includes(x.id),saved:self.saved.includes(x.id)}))
 const view:View={id,me:self.p,members,chat:r.chat.filter(involved),call:r.calls.find(involved)}
 return {view,report}
}
