// The browser holds only an encrypted archive and a random concurrency token.
type RecordData={version:string,archive:Blob}
export async function recovery(change?:{expected:string|null,archive:Blob|null}){
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{
  const opening=indexedDB.open("kinseso-creative-recovery",1)
  opening.onupgradeneeded=()=>opening.result.createObjectStore("drafts")
  opening.onerror=()=>reject(Error("Storage unavailable"))
  opening.onsuccess=()=>resolve(opening.result)
 })
 try{
  return await new Promise<RecordData|null>((resolve,reject)=>{
   const tx=db.transaction("drafts",change?"readwrite":"readonly")
   const store=tx.objectStore("drafts")
   const request=store.get("latest")
   let value:RecordData|null=null
   tx.onabort=()=>reject(Error("Storage changed or unavailable"))
   tx.oncomplete=()=>resolve(value)
   request.onsuccess=()=>{
    value=request.result??null
    if(!change)return
    if((value?.version??null)!==change.expected){tx.abort();return}
    if(change.archive){
     value={version:crypto.randomUUID(),archive:change.archive}
     store.put(value,"latest")
    }else{value=null;store.delete("latest")}
   }
  })
 }finally{db.close()}
}
