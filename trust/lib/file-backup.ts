import {extension,importBytes,matchesFormat,partBytes,partCount} from "./video-files.ts"
import {fingerprint} from "./check-copy.ts"

export type Source="Memory card"|"USB drive"|"Phone or computer"|"Watched folder"
export type Directory={values():AsyncIterable<{kind:"file";getFile():Promise<File>}|({kind:"directory";name:string}&Directory)>}
export type Picker=()=>Promise<Directory>
export class UnsupportedVideo extends Error {}
export class BackupError extends Error {
  retry:boolean
  constructor(message:string,retry=false){super(message);this.retry=retry}
}
export const scanPeriod=12000
export const limit=1000

// The relative path is only a local queue key. Only file contents and backup metadata leave this device.
export const maxDepth=4
export async function scan(dir:Directory,previous:Map<string,string>,saved:Map<string,string>,
  options:{includeSubfolders?:boolean;signal?:AbortSignal}={}){
  const versions=new Map<string,string>(), ready:File[]=[], paths:string[]=[]
  let settling=0,large=0,other=0,count=0,folders=0,skipped=0,unreadable=0
  const check=()=>options.signal?.throwIfAborted()
  const inaccessible=(err:unknown)=>err instanceof DOMException&&
    ["NotFoundError","NotReadableError","NotAllowedError","SecurityError"].includes(err.name)
  async function visit(folder:Directory,prefix:string,depth:number){
    check()
    for await(const handle of folder.values()){
      check()
      if(++count>limit)throw new BackupError("Choose a smaller recording folder. The selection can include up to 1,000 files and folders in total.")
      if(handle.kind==="directory"){
        if(!options.includeSubfolders||depth>=maxDepth||handle.name.startsWith(".")||
          /^(system volume information|\$recycle\.bin)$/i.test(handle.name)){
          skipped++
          continue
        }
        try{
          await visit(handle,prefix+handle.name+"/",depth+1)
          folders++
        }catch(err){
          if(!inaccessible(err))throw err
          unreadable++
        }
        continue
      }
      let f:File
      try{f=await handle.getFile()}catch(err){
        if(!inaccessible(err))throw err
        unreadable++
        continue
      }
      check()
      if(!extension(f.name)){other++;continue}
      if(f.size>importBytes){large++;continue}
      const version=f.lastModified+"/"+f.size
      const path=prefix+f.name
      versions.set(path,version)
      if(saved.get(path)===version)continue
      if(f.size<32||previous.get(path)!==version)settling++
      else {ready.push(f);paths.push(path)}
    }
  }
  await visit(dir,"",0)
  check()
  for(const key of saved.keys())if(!versions.has(key))saved.delete(key)
  return {versions,ready,paths,settling,large,other,folders,skipped,unreadable}
}

async function send(path:string,body:object|Blob,signal:AbortSignal){
  const raw=body instanceof Blob
  const r=await fetch("/api/v1/imports/"+path,{
    method:raw?"PUT":"POST",cache:"no-store",signal,
    headers:{"Content-Type":raw?"application/octet-stream":"application/json"},
    body:raw?body:JSON.stringify(body)
  })
  const reply=await r.json().catch(()=>null)
  if(!r.ok||!reply?.data)throw new BackupError(reply?.message||"Cannot reach the Vault. Keep your original.",r.status>=500||r.status===429)
  return reply.data
}

export async function backUp(file:File,source:Source,owner:string,signal:AbortSignal,progress:(s:string)=>void){
  if(file.size>importBytes)throw new UnsupportedVideo("Over 16 MB. Keep your original and export a shorter sample.")
  const ext=extension(file.name)
  if(!ext || !matchesFormat(await file.slice(0,partBytes).arrayBuffer(),ext))
    throw new UnsupportedVideo("Unsupported or incomplete video. Try a standard video export.")
  progress("Checking file")
  const sha256=await fingerprint(file)
  const capture=file.lastModified
  if(!Number.isSafeInteger(capture)||capture<=0)throw new UnsupportedVideo("This file has no usable date. Choose a dated copy.")
  const pending=await send("init",{owner,sha256,capture,ext,source,bytes:file.size,consent:true},signal)
  const id=pending.id
  if(!id||pending.sha256!==sha256||pending.bytes!==file.size)throw new BackupError("The Vault response did not match. Keep this file.")
  const existing=pending.status==="Verified"
  if(!existing){
    const count=partCount(file.size)
    for(let n=pending.parts;n<count;n++){
      progress("Saving part "+(n+1)+" of "+count)
      await send(id+"/bytes?part="+n,file.slice(n*partBytes,(n+1)*partBytes),signal)
    }
    progress("Verifying cloud copy")
  }
  const r=existing?pending:await send(id+"/complete",{},signal)
  if(r.id!==id||r.status!=="Verified"||r.sha256!==sha256||r.bytes!==file.size||
    !Number.isSafeInteger(r.verified)||!Number.isSafeInteger(r.until)||r.until<=Date.now())
    throw new BackupError("The Vault could not confirm this copy. Keep your original.")
  return {id:String(id),existing,until:Number(r.until)}
}
