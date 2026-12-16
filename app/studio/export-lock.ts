// Do not queue an export behind another tab. The user could switch projects meanwhile.
let active=false
export class ExportBusy extends Error {
 constructor(){super("Another video is rendering. Finish or stop that export, then try again.")}
}
export async function exclusiveExport<T>(work:()=>Promise<T>,locks:LockManager|undefined=navigator.locks){
 if(active)throw new ExportBusy()
 active=true
 try{
  if(!locks)return await work()
  return await locks.request("kinseso-video-export",{ifAvailable:true},async lock=>{
   if(!lock)throw new ExportBusy()
   return await work()
  })
 }finally{active=false}
}
