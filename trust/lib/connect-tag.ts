// One public address for every tag. No account, camera identity or network details.
export const connectURL="https://www.kinsesogroups.co.uk/trust/connect"
type RecordView={recordType?:string;data?:DataView|null}
export function isSetupTag(records:readonly RecordView[]){
  if(records.length!==1)return false
  const r=records[0]
  if(r?.recordType!=="url"||!r.data||r.data.byteLength!==connectURL.length)return false
  try{return new TextDecoder("utf-8",{fatal:true}).decode(r.data)===connectURL}catch{return false}
}
type NFCDevice={
  scan:(options:{signal:AbortSignal})=>Promise<void>
  write:(message:{records:{recordType:"url";data:string}[]},options:{overwrite:false;signal:AbortSignal})=>Promise<void>
  onreading:((event:{message:{records:RecordView[]}})=>void)|null
  onreadingerror:(()=>void)|null
}
export type DeviceConstructor=new()=>NFCDevice
export type Operation="write"|"verify"
export type Outcome="written"|"match"|"different"|"failed"
export function useTagOnce(device:NFCDevice,operation:Operation,signal:AbortSignal,done:(result:Outcome)=>void){
  if(signal.aborted)return
  let complete=false
  function cleanup(){
    complete=true
    device.onreading=null
    device.onreadingerror=null
    signal.removeEventListener("abort",cleanup)
  }
  function end(result:Outcome){
    if(signal.aborted||complete)return
    cleanup()
    done(result)
  }
  signal.addEventListener("abort",cleanup,{once:true})
  try{
    if(operation==="write"){
      void device.write({records:[{recordType:"url",data:connectURL}]},{overwrite:false,signal})
        .then(()=>end("written"),()=>end("failed"))
    }else{
      device.onreading=e=>end(isSetupTag(e.message.records)?"match":"different")
      device.onreadingerror=()=>end("failed")
      void device.scan({signal}).catch(()=>end("failed"))
    }
  }catch{end("failed")}
}
