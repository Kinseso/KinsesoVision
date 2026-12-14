import {z} from "zod"
import {mediaType,projectSchema,references,type Project} from "./project.ts"

const encoder=new TextEncoder()
const magic=encoder.encode("KCP1")
const maxMedia=32_000_000,maxIndex=128_000
const manifest=z.object({
 project:projectSchema,
 files:z.array(z.object({id:z.string().uuid(),size:z.number().int().positive().max(12_000_000)}).strict()).max(33)
}).strict()
export type LocalMedia={id:string,file:Blob}

async function key(passphrase:string,salt:Uint8Array<ArrayBuffer>){
 if(passphrase.trim().length<12||passphrase.length>256)throw Error("Invalid passphrase")
 const material=await crypto.subtle.importKey("raw",encoder.encode(passphrase),"PBKDF2",false,["deriveKey"])
 return crypto.subtle.deriveKey({name:"PBKDF2",salt,hash:"SHA-256",iterations:600000},material,
  {name:"AES-GCM",length:256},false,["encrypt","decrypt"])
}

function validateType(p:Project,id:string,bytes:Uint8Array){
 const mime=mediaType(bytes)
 const sound=p.music===id||p.scenes.some(s=>s.voice===id)
 const visual=p.scenes.some(s=>s.media===id)
 if(!mime||sound===visual||sound!==mime.startsWith("audio/"))throw Error("Invalid media")
 return mime
}

// Only embed files the timeline actually references. Never serialise source URLs.
export async function seal(project:Project,assets:LocalMedia[],passphrase:string){
 const files=references(project).map(id=>{
  const asset=assets.find(a=>a.id===id)
  if(!asset)throw Error("Missing file")
  return asset
 })
 if(files.reduce((size,a)=>size+a.file.size,0)>maxMedia)throw Error("Too large")
 const index=encoder.encode(JSON.stringify(manifest.parse({project,files:files.map(a=>({id:a.id,size:a.file.size}))})))
 if(index.length>maxIndex)throw Error("Index too large")
 for(const {id,file} of files){
  if(validateType(project,id,new Uint8Array(await file.slice(0,64).arrayBuffer()))!==file.type)throw Error("Invalid media")
 }
 const length=new ArrayBuffer(4)
 new DataView(length).setUint32(0,index.length)
 const data=await new Blob([length,index,...files.map(a=>a.file)]).arrayBuffer()
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:magic},await key(passphrase,salt),data)
 return new Blob([magic,salt,iv,encrypted],{type:"application/octet-stream"})
}

export async function unseal(archive:Blob,passphrase:string){
 if(archive.size<52||archive.size>maxMedia+maxIndex+52)throw Error("Invalid archive")
 const bytes=new Uint8Array(await archive.arrayBuffer())
 if(!magic.every((v,i)=>bytes[i]===v))throw Error("Unknown format")
 const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(20,32),additionalData:magic},
  await key(passphrase,bytes.slice(4,20)),bytes.subarray(32))
 const length=new DataView(data).getUint32(0)
 if(length>maxIndex||length+4>data.byteLength||data.byteLength-length-4>maxMedia)throw Error("Invalid index")
 const {project,files}=manifest.parse(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(new Uint8Array(data,4,length))))
 const ids=references(project)
 if(ids.length!==files.length)throw Error("Missing media")
 let offset=length+4
 const assets=files.map(({id,size},i)=>{
  if(id!==ids[i]||offset+size>data.byteLength)throw Error("Invalid media index")
  const block=new Uint8Array(data,offset,size)
  offset+=size
  return {id,file:new Blob([block],{type:validateType(project,id,block)})}
 })
 if(offset!==data.byteLength)throw Error("Unexpected data")
 for(const scene of project.scenes)scene.approved=false
 return {project,assets}
}
