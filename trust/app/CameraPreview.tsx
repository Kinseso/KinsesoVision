"use client"
import {useEffect,useRef,useState} from "react"
import {cameraRequest} from "../lib/camera-adapters"

// This preview never pairs a device or enters the recording queue.
export default function CameraPreview({input,height,close}:{input:string;height:number;close:()=>void}){
  const player=useRef<HTMLVideoElement>(null)
  const [status,show]=useState("Opening camera…")
  const [active,ready]=useState(false)
  const [message,report]=useState("")
  useEffect(()=>{
    let disposed=false,source:MediaStream|undefined
    const video=player.current!
    function release(){
      disposed=true
      source?.getTracks().forEach(t=>t.stop())
      video.srcObject=null
    }
    function end(){
      release()
      ready(false)
      show("Preview disconnected. Check permission or the camera connection. Close and try again.")
    }
    function hidden(){if(document.hidden)end()}
    void (async()=>{
      try{
        source=await navigator.mediaDevices.getUserMedia(cameraRequest(input,height))
        if(disposed){source.getTracks().forEach(t=>t.stop());return}
        if(document.hidden){end();return}
        const t=source.getVideoTracks()[0]
        t.onended=end
        t.onmute=()=>{if(!disposed){ready(false);show("Signal paused. Waiting for video.")}}
        t.onunmute=()=>{if(!disposed)live()}
        function live(){
          ready(true)
          show("Local preview • "+video.videoWidth+" × "+video.videoHeight+" • No recording or upload")
        }
        video.srcObject=source
        await video.play()
        if(!disposed&&!t.muted)live()
      }catch{if(!disposed)end()}
    })()
    document.addEventListener("visibilitychange",hidden)
    window.addEventListener("pagehide",end)
    return ()=>{
      release()
      document.removeEventListener("visibilitychange",hidden)
      window.removeEventListener("pagehide",end)
    }
  },[input,height])
  function still(){
    const video=player.current!
    if(!active||video.readyState<2||!video.srcObject)return
    const c=document.createElement("canvas")
    c.width=video.videoWidth;c.height=video.videoHeight
    const ctx=c.getContext("2d")
    if(!ctx)return
    ctx.drawImage(video,0,0)
    c.toBlob(blob=>{
      if(!blob||!player.current?.srcObject||document.hidden)return
      const link=document.createElement("a"),url=URL.createObjectURL(blob)
      link.href=url;link.download="TrustCloud-preview-"+Date.now()+".png"
      link.click()
      setTimeout(()=>URL.revokeObjectURL(url),30000)
      report("PNG requested. Keep this local copy private.")
    },"image/png")
  }
  return <div>
    <video muted playsInline ref={player} aria-label="Local camera preview"/>
    <p role="status">{status}</p>
    <div className="row">
      <button type="button" onClick={close}>Close preview</button>
      <button type="button" disabled={!active} onClick={still}>Save local still</button>
      {typeof document!=="undefined"&&document.fullscreenEnabled&&<button type="button" disabled={!active} onClick={()=>void player.current?.requestFullscreen().catch(()=>report("Full screen unavailable."))}>Full screen</button>}
    </div>
    <p>Close preview to switch cameras or record. A saved frame is a copy. {message}</p>
  </div>
}
