import {z} from "zod"
import {randomUUID} from "node:crypto"
import {identities,preferences,goals,cities,interests,lines} from "./options.ts"

const age=z.number().int().min(18).max(99)
const form=z.object({
 adult:z.literal(true),consent:z.literal(true),age,identity:z.enum(identities),city:z.enum(cities),
 goal:z.enum(goals),interest:z.enum(interests),seeking:z.enum(preferences),min:age,max:age,
 desired:z.enum([...interests,"Any"] as [string,...string[]])
}).strict().refine(f=>f.min<=f.max)
type Profile=z.infer<typeof form>
type Entry={owner:string;id:string;alias:string;p:Profile;status:"Pending"|"Approved"|"Removed";expires:number;blocked:string[]}
type Message={from:string;line:string;at:number}
type Session={at:number;phase:"Scheduled"|"Open"|"Finished";yes:string[];present:string[];chat:Message[];pick?:string;confirmed?:boolean}
type Event={host:string;interested:string[];invited:string[];session?:Session}
type Log={action:string;host:string;actor:string;target:string;at:number}
export type Board={people:Entry[];events:Event[];log:Log[];suspended:Record<string,number>;limits:Record<string,number[]>}
export function empty():Board{return {people:[],events:[],log:[],suspended:{},limits:{}}}
const day=86400000
function eligible(a:Entry,b:Entry){
 return a.id!==b.id&&a.status==="Approved"&&b.status==="Approved"&&!a.blocked.includes(b.owner)&&!b.blocked.includes(a.owner)
}
function fits(a:Profile,b:Profile){
 return (a.seeking==="Any adult"||a.seeking===b.identity)&&b.age>=a.min&&b.age<=a.max&&a.goal===b.goal
}
function drop(e:Event,id:string){
 const without=(xs:string[])=>xs.filter(n=>n!==id)
 e.interested=without(e.interested);e.invited=without(e.invited)
 const s=e.session
 if(s){
  s.present=without(s.present);s.yes=without(s.yes);s.chat=s.chat.filter(m=>m.from!==id)
  if(s.pick===id){delete s.pick;delete s.confirmed}
  if(!e.invited.length)delete e.session
 }
}
function purge(b:Board,id:string){
 b.events=b.events.filter(e=>e.host!==id)
 for(const e of b.events)drop(e,id)
}
export function expire(b:Board,now:number){
 for(const p of b.people)if(p.expires<=now)purge(b,p.id)
 b.people=b.people.filter(p=>p.expires>now)
 for(const e of b.events){
  const s=e.session
  if(s&&now>=s.at+3600000)s.phase="Finished"
 }
 b.log=b.log.filter(l=>l.at>now-14*day).slice(-300)
 for(const [key,until] of Object.entries(b.suspended))if(now>=until)delete b.suspended[key]
 for(const [key,times] of Object.entries(b.limits)){
  const recent=times.filter(t=>t>now-60000)
  if(recent.length)b.limits[key]=recent
  else delete b.limits[key]
 }
}
const command=z.object({op:z.string(),host:z.string().uuid().optional(),target:z.string().uuid().optional(),at:z.number().int().optional(),profile:form.optional(),line:z.string().max(80).optional()}).strict()
function ensure(condition:unknown):asserts condition{if(!condition)throw new Error("Unavailable")}
export function apply(b:Board,owner:string,admin:boolean,raw:unknown,now:number){
 expire(b,now)
 const {op,host,target,at,profile,line}=command.parse(raw)
 const me=b.people.find(p=>p.owner===owner)
 const log=(action:string)=>b.log.push({action,host:host||"",actor:admin?owner.slice(0,12):me?.id||"",target:target||"",at:now})
 const rates=b.limits[owner]??=[]
 ensure(rates.length<30)
 rates.push(now)
 if(op==="request"){
  ensure(!admin&&!b.suspended[owner]&&!me&&profile&&b.people.length<60)
  const id=randomUUID()
  b.people.push({owner,id,alias:"Guest "+id.slice(0,6),p:profile,status:"Pending",expires:now+14*day,blocked:[]})
  return
 }
 if(op==="withdraw"){
  ensure(me)
  purge(b,me.id)
  b.people=b.people.filter(p=>p!==me)
  return
 }
 const person=b.people.find(p=>p.id===host)
 ensure(person)
 if(op==="approve"||op==="remove"){
  ensure(admin&&person.owner!==owner&&person.status!=="Removed")
  if(op==="approve"){
   ensure(person.status==="Pending")
   person.status="Approved"
   b.events.push({host:person.id,interested:[],invited:[]})
  }else{
   purge(b,person.id)
   b.suspended[person.owner]=person.expires
   person.status="Removed"
  }
  log(op);return
 }
 const e=b.events.find(x=>x.host===host)
 ensure(e)
 const s=e.session
 const attendee=b.people.find(p=>p.id===target)
 if(op==="schedule"||op==="cancel"||op==="open"||op==="finish"||op==="exclude"){
  ensure(admin&&person.owner!==owner&&!e.invited.some(id=>b.people.some(p=>p.id===id&&p.owner===owner)))
  if(op==="schedule"){
   ensure(!s&&e.invited.length&&at&&at>now&&at<=now+7*day)
   const party=b.people.filter(p=>p===person||e.invited.includes(p.id))
   ensure(party.every(p=>p.expires>at+3600000&&party.every(q=>p===q||eligible(p,q))))
   ensure(!b.events.some(x=>x.session&&Math.abs(x.session.at-at)<3600000&&party.some(p=>x.host===p.id||x.invited.includes(p.id))))
   e.session={at,phase:"Scheduled",present:[],yes:[],chat:[]}
  }else if(op==="exclude"){
   ensure(target&&e.invited.includes(target));drop(e,target)
  }else{
   ensure(s)
   if(op==="cancel")delete e.session
   else if(op==="open"){
    ensure(s.phase==="Scheduled"&&s.at<=now&&s.yes.includes(e.host)&&s.yes.length>1)
    s.phase="Open"
   }else{ensure(s.phase==="Open");s.phase="Finished"}
  }
  log(op);return
 }
 ensure(me?.status==="Approved")
 const mine=me.id===host
 if(op==="report"){
  ensure(attendee&&eligible(me,attendee)&&(attendee===person&&fits(me.p,person.p)&&fits(person.p,me.p)||mine&&e.interested.includes(attendee.id)||s&&s.present.includes(me.id)&&s.present.includes(attendee.id)))
  me.blocked.push(attendee.owner)
  for(const item of b.events){
   if(item.host===me.id)drop(item,attendee.id)
   else if(item.host===attendee.id)drop(item,me.id)
   else if(item.invited.includes(me.id)&&item.invited.includes(attendee.id))drop(item,me.id)
  }
  log("report");return
 }
 if(op==="interest"){
  ensure(!s&&eligible(me,person)&&fits(me.p,person.p)&&fits(person.p,me.p)&&!e.interested.includes(me.id))
  e.interested.push(me.id);return
 }
 if(op==="leave"){ensure(e.interested.includes(me.id));drop(e,me.id);return}
 if(op==="invite"||op==="pass"){
  ensure(mine&&attendee&&e.interested.includes(attendee.id)&&!s)
  if(op==="invite"){
   ensure(e.invited.length<8&&!e.invited.includes(attendee.id))
   e.invited.push(attendee.id)
  }else drop(e,attendee.id)
  return
 }
 ensure(s&&(mine||e.invited.includes(me.id)))
 if(op==="rsvp"){
  ensure(s.phase==="Scheduled"&&!s.yes.includes(me.id))
  s.yes.push(me.id)
 }else if(op==="decline"){
  if(mine)delete e.session
  else drop(e,me.id)
 }else if(op==="join"){
  ensure(s.phase==="Open"&&s.yes.includes(me.id)&&!s.present.includes(me.id))
  s.present.push(me.id)
 }else if(op==="speak"){
  ensure(s.phase==="Open"&&s.present.includes(me.id)&&line&&lines.includes(line))
  ensure(!s.chat.some(m=>m.from===me.id&&now-m.at<3000))
  s.chat.push({from:me.id,line,at:now});s.chat=s.chat.slice(-60)
 }else if(op==="choose"){
  ensure(mine&&s.phase==="Finished"&&!s.pick&&s.present.includes(me.id)&&attendee&&e.invited.includes(attendee.id)&&s.present.includes(attendee.id))
  s.pick=attendee.id
 }else if(op==="confirm"){
  ensure(!mine&&s.phase==="Finished"&&s.pick===me.id&&!s.confirmed)
  s.confirmed=true
 }else throw new Error("Unavailable")
}

export function view(b:Board,owner:string,admin:boolean,now:number){
 expire(b,now)
 const me=b.people.find(p=>p.owner===owner)
 function card(id:string){
  const {alias,p}=b.people.find(x=>x.id===id)!
  return {id,alias,age:p.age,city:p.city,identity:p.identity,goal:p.goal,interest:p.interest}
 }
 const events=b.events.flatMap(e=>{
  const h=b.people.find(p=>p.id===e.host)!
  const mine=h===me
  const interested=!!me&&e.interested.includes(me.id)
  const invited=!!me&&e.invited.includes(me.id)
  const s=e.session
  if(!admin&&!mine&&(!me||!eligible(h,me)||!fits(h.p,me.p)||!fits(me.p,h.p)||s&&!interested))return []
  const attending=!!me&&!!s?.present.includes(me.id)
  const moderator=admin&&!mine&&!invited
  const show=moderator||attending
  return [{
   host:card(e.host),mine,interested,invited,moderator,scheduled:!!s,
   sharedWish:me?.p.desired===h.p.interest,
   applicants:mine||moderator?e.interested.map(id=>({...card(id),invited:e.invited.includes(id),going:!!s?.yes.includes(id)})):[],
   session:s&&(mine||moderator||invited)?{
    phase:s.phase,at:s.at,going:!!me&&s.yes.includes(me.id),attending,
    ready:s.yes.includes(h.id)&&s.yes.length>1,
    present:show?s.present.map(card):[],
    chat:show?s.chat.map(m=>({alias:card(m.from).alias,line:m.line})):[],
    choice:mine||s.pick===me?.id?s.pick:undefined,
    confirmed:(mine||s.pick===me?.id)&&!!s.confirmed
   }:null
  }]
 })
 const summary=(p:Entry)=>({...card(p.id),seeking:p.p.seeking,min:p.p.min,max:p.p.max,desired:p.p.desired,status:p.status,expires:p.expires})
 return {admin,me:me?summary(me):null,events,queue:admin?b.people.map(p=>({...summary(p),self:p===me})):[],
  log:admin?b.log.slice(-40).reverse().map(l=>({...l,actor:l.actor.slice(0,6),host:l.host.slice(0,6),target:l.target.slice(0,6)})):[]}
}
export type Snapshot=ReturnType<typeof view>
