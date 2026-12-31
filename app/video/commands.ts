type Operation="play"|"pause"|"restart"|"mute"|"unmute"|"time"|"slow"|"normal"|"ahead"|"back"|"seek"|"help"
export type Target="founder"|"tour"|"recording"|"demo"|"lesson"|"guide"
type Request={op:Operation;seconds?:number;target?:Target}
const aliases:Record<string,Target>={"founder":"founder","welcome":"founder","tour":"tour","product tour":"tour","recording":"recording","clip":"recording","demo":"demo","lesson":"lesson","guide":"guide"}
const actions:Record<string,Operation>={play:"play",resume:"play","press play":"play",pause:"pause",stop:"pause",replay:"restart","start over":"restart",restart:"restart",
 mute:"mute",unmute:"unmute","slow down":"slow","slow motion":"slow","half speed":"slow","normal speed":"normal","what time is it":"time","where am i":"time","how long is left":"time","what can you do":"help","video help":"help"}
export function parseVideo(text:string):Request|undefined{
 if(text.length>140)return
 let q=text.toLowerCase().trim().replace(/[?.!]+$/,"").replace(/\s+/g," ").replace(/^(?:(?:can|could|would) you )?(?:please )?/,"").replace(/ please$/,"")
 let target:Target|undefined
 q=q.replace(/ (?:the |my |this )?(product tour|founder|welcome|tour|recording|clip|demo|lesson|guide)(?: video| film)?(?= |$)/,(_,name)=>{target=aliases[name];return ""})
 q=q.replace(/ (?:the |my |this )?(?:video|film|it)$/,"")
 if(Object.hasOwn(actions,q))return {op:actions[q],target}
 const seek=q.match(/^(?:go to|jump to|seek to|skip to) (\d{1,3}):([0-5]\d)$/)
 if(seek)return {op:"seek",target,seconds:Number(seek[1])*60+Number(seek[2])}
 const delta=q.match(/^(go to|jump to|seek to|skip to|rewind|go back|back|skip back|skip forward|forward|go forward|fast forward|skip) (\d{1,4}|five|ten|fifteen|thirty) ?(s|seconds?|secs?|minutes?|mins?)$/)
 if(!delta)return
 const names:Record<string,number>={five:5,ten:10,fifteen:15,thirty:30}
 const seconds=(names[delta[2]]??Number(delta[2]))*(delta[3].startsWith("m")?60:1)
 return {op:delta[1].endsWith("to")?"seek":/back|rewind/.test(delta[1])?"back":"ahead",target,seconds}
}
const clock=(s:number)=>Math.floor(s/60)+":"+String(Math.floor(s)%60).padStart(2,"0")
const labels={founder:"Founder welcome",tour:"Product tour",recording:"Recording",demo:"Demo",lesson:"Lesson",guide:"Guide"}
export const help="Try “play”, “pause”, “rewind 5 seconds”, “go to 0:10”, “slow down”, “normal speed” or “how long is left?”."
export function control(video:HTMLVideoElement,cmd:Request,label:Target,report:(message:string)=>void){
 if(cmd.target&&cmd.target!==label)return "Use the assistant below the requested video."
 if(cmd.op==="help")return help
 if(video.error||(!video.src&&!video.querySelector("source")))return "Select a playable video first."
 try{
  switch(cmd.op){
   case "restart":
   case "play":
    if(cmd.op==="restart")video.currentTime=0
    void video.play().catch(error=>{if(error?.name!=="AbortError")report("Playback blocked. Try the play button on the video.")})
    return "Play requested. Use the video controls if playback is blocked."
   case "pause":video.pause();return "Paused at "+clock(video.currentTime)+"."
   case "mute":case "unmute":video.muted=cmd.op==="mute";return video.muted?"Muted.":"Mute off."
   case "slow":case "normal":video.playbackRate=cmd.op==="slow"?.5:1;return video.playbackRate===1?"Normal speed.":"Half speed."
  }
  if(!Number.isFinite(video.duration)||video.duration<=0)return "Press play to load the video first."
  if(cmd.op==="time")return clock(video.currentTime)+" of "+clock(video.duration)+" · "+clock(video.duration-video.currentTime)+" remaining."
  const amount=cmd.seconds!
  const offset=cmd.op==="seek"?amount:video.currentTime+(cmd.op==="back"?-amount:amount)
  if(cmd.op==="seek"&&offset>video.duration)return "This video ends at "+clock(video.duration)+"."
  video.currentTime=Math.max(0,Math.min(video.duration,offset))
  return "Moved to "+clock(video.currentTime)+"."
 }catch{return "I couldn’t control this video. Try the player controls."}
}

// Only explicitly registered players are addressable. Never guess between recordings.
const players=new Map<HTMLVideoElement,{label:Target;report:(message:string)=>void}>()
export function registerPlayer(video:HTMLVideoElement,label:Target,report:(message:string)=>void){
 players.set(video,{label,report})
 const play=()=>{
  if(label==="founder"||label==="tour")for(const [other,entry] of players){
   if(other!==video&&(entry.label==="founder"||entry.label==="tour"))other.pause()
  }
 }
 video.addEventListener("play",play)
 return ()=>{video.removeEventListener("play",play);players.delete(video)}
}
export function videoRequest(prompt:string){
 const cmd=parseVideo(prompt)
 if(!cmd||(!cmd.target&&/^(what can you do|what time is it|where am i|stop)[?.!]*$/i.test(prompt.trim())))return
 if(cmd.op==="help")return {text:help+" If several videos are open, name one, such as “play the tour”."}
 const matches=[...players].filter(([video,p])=>video.isConnected&&video.getClientRects().length&&(!cmd.target||p.label===cmd.target))
 if(!matches.length)return {text:"Open a video first. "+help,url:"/#founder-welcome",label:"Founder welcome"}
 if(matches.length!==1)return {text:"Choose the assistant under your video, or name it. For example, “Play the founder video” or “Pause the tour”."}
 const [video,{label,report}]=matches[0]
 const text=control(video,cmd,label,report)
 report(text)
 video.scrollIntoView({block:"nearest"})
 return {text:labels[label]+" · "+text}
}
