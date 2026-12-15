import {z} from "zod"
import {people,schedule} from "./plan.ts"
export const fileSchema=z.object({id:z.string().uuid(),person:z.enum(people),plan:schedule,quotes:z.array(z.object({
 agency:z.string().trim().min(1).max(60),total:z.number().int().positive().safe()
}).strict()).max(12)}).strict()
export type Saved=z.infer<typeof fileSchema>
const encoder=new TextEncoder()
const magic=encoder.encode("KHC1")
async function key(password:string,salt:Uint8Array<ArrayBuffer>){
 if(password.trim().length<12||password.length>256)throw Error()
 const material=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveKey"])
 return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])
}
export async function protect(data:Saved|Exchange,password:string){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const body=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:magic},await key(password,salt),encoder.encode(JSON.stringify(bundle.parse(data))))
 return new Blob([magic,salt,iv,body],{type:"application/octet-stream"})
}
export async function restore(file:Blob,password:string){
 if(file.size<49||file.size>16384)throw Error()
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(!magic.every((v,i)=>bytes[i]===v))throw Error()
 const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(20,32),additionalData:magic},await key(password,bytes.slice(4,20)),bytes.subarray(32))
 return bundle.parse(JSON.parse(new TextDecoder().decode(plain)))
}

const exchange=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("request"),id:z.string().uuid(),plan:schedule}).strict(),
 z.object({kind:z.literal("quote"),id:z.string().uuid(),plan:schedule,offer:fileSchema.shape.quotes.element}).strict()
])
export type Exchange=z.infer<typeof exchange>
const bundle=z.union([fileSchema,exchange])
