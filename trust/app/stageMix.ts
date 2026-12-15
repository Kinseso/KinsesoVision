// The host relays a split screen to other invitees. No viewer-to-viewer connection.
export function stageMix(host:HTMLVideoElement,guest:HTMLVideoElement,own:MediaStream,other:MediaStream,context:AudioContext){
 const canvas=document.createElement("canvas")
 canvas.width=640;canvas.height=360
 const g=canvas.getContext("2d")
 if(!g||!canvas.captureStream||context.state!=="running")throw Error("Mixing unavailable")
 const audio=context.createMediaStreamDestination()
 const sources=[own,other].map(s=>context.createMediaStreamSource(s))
 for(const source of sources)source.connect(audio)
 function paint(){
  if(!g)return
  g.fillStyle="#071527";g.fillRect(0,0,640,360)
  for(const [i,v] of [host,guest].entries()){
   if(v.readyState<2||!v.videoWidth)continue
   const w=Math.min(v.videoWidth,v.videoHeight*320/360)
   const h=w*360/320
   g.drawImage(v,(v.videoWidth-w)/2,(v.videoHeight-h)/2,w,h,i*320,0,320,360)
  }
 }
 paint()
 const stream=canvas.captureStream(15)
 stream.addTrack(audio.stream.getAudioTracks()[0])
 const timer=setInterval(paint,66)
 return {stream,stop:()=>{
  clearInterval(timer)
  sources.forEach(source=>source.disconnect())
  stream.getTracks().forEach(track=>track.stop())
 }}
}
