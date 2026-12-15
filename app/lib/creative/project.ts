import {z} from "zod"
export const looks=["Midnight","Plum","Forest","Ember"] as const
export const ratios=["9:16","16:9","1:1"] as const
const ref=z.string().uuid().nullable()
const sceneSchema=z.object({
 title:z.string().max(85),caption:z.string().max(220),visual:z.string().max(400),
 narration:z.string().max(500),duration:z.number().int().min(1).max(30),
 media:ref,voice:ref,trim:z.number().min(0).max(600),look:z.enum(looks),
 effect:z.enum(["Natural","Mono","Enhance","Green screen"]),approved:z.boolean()
}).strict()
export const projectSchema=z.object({
 name:z.string().min(1).max(80),idea:z.string().max(1200),ratio:z.enum(ratios),
 size:z.union([z.literal(540),z.literal(720),z.literal(1080)]),music:ref,
 scenes:z.array(sceneSchema).min(1).max(16),post:z.string().max(470)
}).strict().refine(p=>duration(p)<=180,"Maximum duration is three minutes")
export type Scene=z.infer<typeof sceneSchema>
export type Project=z.infer<typeof projectSchema>
export function duration(p:{scenes:{duration:number}[]}){
 return p.scenes.reduce((n,s)=>n+s.duration,0)
}
export function scene(title="Opening shot",look:Scene["look"]="Midnight"):Scene{
 return {title,visual:"",caption:"",narration:"",duration:5,media:null,voice:null,trim:0,look,effect:"Natural",approved:false}
}
export function blank():Project{
 return {name:"Untitled project",ratio:"9:16",size:720,music:null,idea:"",scenes:[scene()],post:""}
}
export function dimensions(p:Project){
 const long=p.size*16/9
 return p.ratio==="1:1"?[p.size,p.size]:p.ratio==="9:16"?[p.size,long]:[long,p.size]
}
export function references(p:Project){
 return [...new Set([p.music,...p.scenes.flatMap(s=>[s.media,s.voice])].filter((id):id is string=>!!id))]
}
export function scriptTimeline(p:Project){
 let elapsed=0
 return p.scenes.map((s,index)=>{
  const start=elapsed
  elapsed+=s.duration
  const caption=s.caption.trim()
  const text=(caption||s.narration.trim()).replace(/\s+/gu," ")
  const stamp=(seconds:number)=>new Date(seconds*1000).toISOString().slice(14,19)
  return {index,text,range:stamp(start)+" – "+stamp(elapsed),source:caption?"Caption":text?"Script":"No text"}
 })
}
export function transcript(p:Project){
 return scriptTimeline(p).filter(c=>c.text).map(c=>c.range+"\n"+c.text).join("\n\n")
}
export function subtitles(p:Project,format:"vtt"|"srt"="vtt"){
 let cue=0
 const srt=format==="srt"
 let time=0
 const stamp=(s:number)=>new Date(s*1000).toISOString().slice(11,23).replace(".",srt?",":".")
 return (srt?"":"WEBVTT\n\n")+p.scenes.map(s=>{
  const start=time
  time+=s.duration
  const line=(s.caption.trim()||s.narration).replace(/\s+/g," ").trim().replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  return line?(srt?String(++cue)+"\n":"")+stamp(start)+" --> "+stamp(time)+"\n"+line+"\n\n":""
 }).join("")
}
// Offline templates never contact a provider or consume credits.
export function plan(idea:string){
 const seconds=Math.max(4,Math.min(120,Number(idea.match(/(\d{1,3})[ -]*(?:sec|s\b)/i)?.[1]||20)))
 const ratio:Project["ratio"]=/youtube|linkedin|landscape/i.test(idea)&&!/shorts/i.test(idea)?"16:9":/square|flyer|logo/i.test(idea)?"1:1":"9:16"
 const fashion=/fashion|clothing|apparel/i.test(idea)
 const beats=fashion?[
  ["A fresh look","Open on the fabric in natural light","Find the details that make a look yours."],
  ["Up close","Cut to stitching and texture","Take a closer look at the cut, texture and finish."],
  ["Make it yours","Show the garment styled two ways","From daytime layers to an evening out, style it your way."],
  ["Explore the collection","End on your store and logo","Visit our store to find your next look."]
 ]:[
  ["Meet the idea","Open on the subject in use","What would make your day a little easier?"],
  ["A closer look","Show one distinctive detail","Start with the detail that matters most to you."],
  ["See it in action","Demonstrate a real example","Here is how it works, step by step."],
  ["Explore more","Show the next step and brand","Get in touch to learn more."]
 ]
 return {ratio,scenes:beats.map(([title,visual,narration],i)=>({...scene(title,looks[i]),visual,narration,caption:narration,duration:Math.floor(seconds/4)+Number(i<seconds%4)}))}
}
export const storyboard=z.object({
 ratio:z.enum(ratios),post:z.string().max(470),
 scenes:z.array(sceneSchema.pick({title:true,visual:true,narration:true,caption:true,duration:true})).min(1).max(12)
}).strict().refine(p=>duration(p)<=180)
export function parseBoard(text:string){
 const data=storyboard.parse(JSON.parse(text))
 return {...data,scenes:data.scenes.map((s,i)=>({...scene("",looks[i%4]),...s}))}
}
export function mediaType(b:Uint8Array){
 const sig=(...bytes:number[])=>bytes.every((v,i)=>b[i]===v)
 const ascii=(n:number,l:number)=>String.fromCharCode(...b.slice(n,n+l))
 if(sig(137,80,78,71,13,10,26,10))return "image/png"
 if(sig(255,216,255))return "image/jpeg"
 if(sig(26,69,223,163)&&ascii(0,64).includes("webm"))return "video/webm"
 if(ascii(4,4)==="ftyp"&&["isom","mp41","mp42","avc1","iso2"].includes(ascii(8,4)))return "video/mp4"
 if(ascii(0,3)==="ID3"||sig(255,251)||sig(255,243)||sig(255,242))return "audio/mpeg"
 if(ascii(0,4)==="RIFF"&&ascii(8,4)==="WAVE")return "audio/wav"
 return null
}
