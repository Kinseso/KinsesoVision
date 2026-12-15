"use client"
import {useState} from "react"
import {archive} from "../../trust/lib/archive"
import {fingerprint} from "../../trust/lib/check-copy"

export default function PhotoPack(){
 const [files,choose]=useState<File[]>([]),[message,say]=useState(""),[busy,set]=useState(false)
 const bytes=files.reduce((sum,f)=>sum+f.size,0)
 async function save(){
  set(true);say("Preparing local ZIP…")
  try{
   const entries:[string,Uint8Array][]=[]
   const records=[]
   for(const [i,file] of files.entries()){
    const ext=file.name.split(".").pop()?.toLowerCase()
    if(!ext||!["jpg","jpeg","png","heic","heif","webp"].includes(ext)||!file.size)throw Error()
    const path="originals/photo-"+String(i+1).padStart(2,"0")+"."+ext
    const data=new Uint8Array(await file.arrayBuffer())
    if(data.length!==file.size)throw Error()
    entries.push([path,data])
    records.push({path,source:file.name,bytes:file.size,sha256:await fingerprint(file)})
   }
   entries.push(["index.json",new TextEncoder().encode(JSON.stringify(records,null,2))])
   const zip=archive(entries),digest=await fingerprint(zip)
   const a=document.createElement("a")
   a.href=URL.createObjectURL(zip);a.download="original-photos-"+digest.slice(0,10)+".zip"
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   say("Download requested. Check your saved file before closing. ZIP SHA-256 · "+digest)
  }catch{say("Could not read the photos. Try a smaller set of JPEG, PNG, WebP or HEIC files.")}
  finally{set(false)}
 }
 return <details className="p-5 bg-slate-900 rounded-2xl space-y-3">
  <summary className="cursor-pointer font-semibold">Create a photo ZIP on your phone</summary>
  <p>Select up to 20 photos totalling 40 MB. The browser packages your original files and a checksum list on this device. Nothing is uploaded or published.</p>
  <p>Keep this unencrypted ZIP private. Photos may include location details. Use separate batches for larger collections.</p>
  <label className="block">Choose original photos
   <input type="file" multiple accept=".jpg,.jpeg,.png,.heic,.heif,.webp" disabled={busy} className="block w-full py-3" onChange={e=>{
    const next=Array.from(e.target.files||[]);e.target.value=""
    if(next.length>20||next.reduce((s,f)=>s+f.size,0)>40000000){choose([]);say("Select at most 20 photos and 40 MB per ZIP.");return}
    choose(next);say("")
   }}/>
  </label>
  {!!files.length&&<><p>{files.length} selected · {(bytes/1e6).toFixed(2)} MB</p>
   <ol className="list-decimal pl-5 break-all">{files.map((f,i)=><li key={i}>{f.name}</li>)}</ol>
   <button className="bg-teal-200 text-slate-950 rounded-lg p-3" disabled={busy} onClick={save}>Save photo ZIP</button>
   <button className="p-3 underline" disabled={busy} onClick={()=>{choose([]);say("")}}>Clear selection</button></>}
  <p className="break-all" role="status">{message}</p>
 </details>
}
