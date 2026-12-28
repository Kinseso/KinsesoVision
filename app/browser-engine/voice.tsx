import {useEffect,useState,useRef} from "react"
import {Mic} from "lucide-react"
type Recognition={
 lang:string;start:()=>void;abort:()=>void
 onresult:(event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void
 onend:()=>void;onerror:()=>void
}
type Engine=new()=>Recognition
function engine(){
 const w=window as Window&{SpeechRecognition?:Engine;webkitSpeechRecognition?:Engine}
 return w.SpeechRecognition||w.webkitSpeechRecognition
}
export function Voice({onText}:{onText:(value:string)=>void}){
 const [available,setAvailable]=useState(false),[message,say]=useState("")
 const current=useRef<Recognition|null>(null)
 useEffect(()=>{
  setAvailable(!!engine())
  return ()=>{const r=current.current;current.current=null;r?.abort()}
 },[])
 function listen(){
  const Constructor=engine()
  if(!Constructor)return
  if(current.current){current.current.abort();return}
  if(!window.confirm("Your browser may send audio to its speech service. Continue with voice input? You can edit the words before searching."))return
  try{
   const r=current.current=new Constructor()
   r.lang=navigator.language||"en-GB"
   r.onresult=e=>{if(current.current===r)onText((e.results[0]?.[0]?.transcript||"").slice(0,250))}
   r.onend=()=>{if(current.current===r){current.current=null;say("")}}
   r.onerror=()=>{if(current.current===r){current.current=null;say("Voice unavailable. Type your search instead.")}}
   say("Listening…")
   r.start()
  }catch{current.current=null;say("Voice unavailable. Type your search instead.")}
 }
 if(!available)return null
 return <><button type="button" onClick={listen}><Mic size={15} aria-hidden/>{current.current?"Stop":"Voice"}</button>{message&&<span role="status">{message}</span>}</>
}
