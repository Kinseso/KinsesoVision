"use client"
import MenuFilm from "./MenuFilm"
import {useEffect,useRef,useState} from "react"
import {usePathname} from "next/navigation"
import {Pause,Play,Shield,Heart,Camera,ShoppingBag,Compass,Wallet,Truck,BookOpen,Sparkles,ChartLine,Users,Utensils,Shirt,Headphones,MapPin} from "lucide-react"

function useMotion(){
 const [moving,set]=useState(false)
 useEffect(()=>{
  const reduce=matchMedia("(prefers-reduced-motion: reduce)")
  function sync(){
   let preference=null
   try{preference=localStorage.getItem("vision-motion")}catch{}
   const save=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData
   set(!reduce.matches && !save && preference!=="off")
  }
  sync()
  reduce.addEventListener("change",sync)
  return ()=>reduce.removeEventListener("change",sync)
 },[])
 function toggle(){
  try{localStorage.setItem("vision-motion",moving?"off":"on")}catch{}
  set(!moving)
 }
 const control=<button type="button" className="kv-motion" onClick={toggle} aria-label={moving?"Pause motion":"Play motion"} title={moving?"Pause motion":"Play motion"}>{moving?<Pause size={16}/>:<Play size={16}/>}</button>
 return {moving,control}
}

function Watermark({moving,tint,children}:{moving:boolean;tint:string;children:React.ReactNode}){
 return <div className="kv-watermark" aria-hidden="true" data-moving={moving} style={{color:tint}}>
  <div className="kv-emblem">{children}</div>
  <svg className="kv-orbits" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" fill="none" focusable="false">
   {[-32,-21,-10,1,12,23].map((angle,i)=><g key={angle} transform={`rotate(${angle} 600 400)`}>
    <ellipse cx="600" cy="400" rx="730" ry={215+i*23} stroke="currentColor" strokeWidth="1.4"/>
    <circle cx="600" cy={185-i*23} r={4+i} fill="currentColor"/>
    <circle cx="600" cy={615+i*23} r="5" fill="currentColor"/>
   </g>)}
  </svg>
 </div>
}

export function HomeArt(){
 const {moving,control}=useMotion()
 const video=useRef<HTMLVideoElement>(null)
 useEffect(()=>{
  const player=video.current
  if(!player)return
  if(moving){
   if(!player.hasAttribute("src"))player.src="/vision.mp4"
   player.play().catch(()=>{/* The poster remains when autoplay is unavailable. */})
  }else player.pause()
  return ()=>player.pause()
 },[moving])
 return <><Watermark moving={moving} tint="#66deff"><b>K</b></Watermark><div className="kv-art" data-moving={moving}>
  <video ref={video} muted loop playsInline preload="none" poster="/vision.jpg" aria-hidden="true"/>
  <span aria-hidden="true">K</span>
  <a href="/trust/creators?view=design"><Sparkles size={17}/>Studio</a>
  <a href="/marketplace"><ShoppingBag size={17}/>Market</a>
  <a href="/blog/first-clip"><Play size={16}/>Video guide</a>
  <MenuFilm path="/"/>
  {control}
 </div></>
}

const themes=[
 [/insurance/,Shield,"Compare cover","/blog/compare-cover","#ffce86"],
 [/logistics|map/,Truck,"Explore local shopping","/marketplace","#72ecbc"],
 [/marketplace|orders/,ShoppingBag,"Your first order","/blog/first-order","#ffc984"],
 [/crypto|terminal|finance|stats/,ChartLine,"Explore payments","/trust/app/billing","#76f6bc"],
 [/billing|pricing/,Wallet,"View orders","/orders","#adadff"],
 [/dating|match/,Heart,"Explore the community","/trust/creators","#ff9aba"],
 [/creators|social|community|chat|profile|feed/,Users,"Make your first clip","/blog/first-clip","#c3a0ff"],
 [/health/,Heart,"Explore food","/food","#76eebb"],
 [/food/,Utensils,"Try Shopping Call","/logistics","#ffc384"],
 [/fashion|beauty|salon/,Shirt,"Explore the marketplace","/marketplace","#ffaddc"],
 [/browser/,Compass,"Plan a route","/map","#81cbff"],
 [/blog/,BookOpen,"Open the design studio","/trust/creators?view=design","#ffbd89"],
 [/trust\/app|securestream|devices|vault|dashboard|cloud|ksee|^\/ai$/,Camera,"Check your recording setup","/blog/recording-check","#77ebe9"],
 [/contact|faq/,Headphones,"Explore video guides","/blog","#b9b1ff"],
 [/.*/,MapPin,"Discover all services","/","#80e4ff"]
] as const
export function SectionArt(){
 const path=usePathname()
 const {moving,control}=useMotion()
 if(!path||["/","/trust","/trust/demo","/founder","/browser"].includes(path))return null
 const [,Icon,title,url,tint]=themes.find(([rule])=>rule.test(path))!
 return <>{!/^\/(login|register|access)(\/|$)/.test(path)&&<Watermark moving={moving} tint={tint}><Icon strokeWidth={0.7}/></Watermark>}<div className="kv-scene" data-moving={moving} style={{"--tint":tint} as React.CSSProperties}>
  <a href={url}><Icon size={22}/>{title} ↗</a>
  <div aria-hidden="true">{[0,1,2,3,4,5,6].map(n=><i key={n} style={{transform:"rotate("+(n*6-18)+"deg)"}}/>)}</div>
  <MenuFilm key={path} path={path}/>
  {control}
 </div></>
}
