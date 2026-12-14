"use client"
import {useRef,useState} from "react"
import {catalog,type Line} from "../trust/lib/catalog"
import styles from "./Showcase.module.css"

const colours=[["Night","#29344f"],["Clay","#af523b"],["Pine","#276458"]]
const jacket=catalog.find(p=>p.id==="jacket")!,bag=catalog.find(p=>p.id==="bag")!
export default function FashionLook({options,select,add,blocked,user}:{
 options:Record<string,string>,select:(id:string,value:string)=>void,add:(pair:Line[])=>void,blocked:boolean,user:boolean
}){
 const [shade,paint]=useState(1),[inches,convert]=useState(false)
 const art=useRef<SVGSVGElement>(null)
 const size=options.jacket||jacket.choices[0],colour=options.bag||bag.choices[0]
 const chest=Number(size.match(/(\d+) cm/)?.[1])
 const pair=[{id:jacket.id,option:size,qty:1},{id:bag.id,option:colour,qty:1}]
 const total="£"+((jacket.price+bag.price)/100).toFixed(2)
 function save(){
  if(!art.current)return
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(art.current)],{type:"image/svg+xml"}))
  const a=document.createElement("a");a.href=url;a.download="kinseso-look.svg";a.click()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
 }
 return <article className={styles.split}>
  <figure className={styles.plate}>
   <svg xmlns="http://www.w3.org/2000/svg" ref={art} viewBox="0 0 480 420" role="img" aria-label={colours[shade][0]+" city jacket and "+colour+" tote concept"}>
    <rect width="480" height="420" fill="#efe8db"/>
    <path d="M0 318 480 96V420H0Z" fill="#ded6c8"/>
    <g fill="#1a2534" fontFamily="sans-serif"><text x="27" y="37" fontSize="15" letterSpacing="4" fontWeight="700">KINSESO / CITY</text>
    <text x="27" y="380" fontSize="17" fontWeight="700">{colours[shade][0]} · {size} + {colour} tote</text>
    <text x="27" y="401" fontSize="13">Colour study · sample look · {total}</text></g>
    <g fill={colours[shade][1]} stroke="#192637" strokeLinejoin="round" strokeWidth="2">
     <path d="M127 89 83 105Q67 110 61 147L20 307 70 320 109 199 101 336H298L289 199 330 320 380 307 338 147Q332 110 316 105L270 89 236 74 164 74Z"/>
     <path fill="#0c1d2c" d="m164 74 34 71 38-71z"/>
     <path d="M146 65 164 65 198 145 141 115 154 104 127 89Z M250 65H234L198 145 255 115 242 104 270 89Z"/>
     <path d="M198 145V336M187 143V336M111 148h60v53h-60zM225 148h60v53h-60zM111 148l30 19 30-19M225 148l30 19 30-19M101 317h197M26 288l49 13M374 288l-49 13" fill="none"/>
     <path d="M84 108Q111 136 109 199L101 336H124L126 154Z M316 108Q289 136 289 199L298 336H275L272 154Z" fill="#111b2b" opacity=".19"/>
     {[162,198,234,270,306].map(y=><circle key={y} cx="209" cy={y} r="4.5" fill="#edc67a"/>)}
    </g>
    <g transform="rotate(7 360 275)">
     <path d="M327 249V188Q327 127 364 127T401 188V249" fill="none" stroke={colour==="Ink"?"#172430":"#a58559"} strokeWidth="12"/>
     <path d="M279 207H450L438 353H292Z" fill={colour==="Ink"?"#172430":"#d9bb87"} stroke="#67543c" strokeWidth="2"/>
     <path d="M283 219H447M302 345H428" stroke="#978775" strokeDasharray="3 3"/>
     <path d="M345 253V307M382 253L351 280 382 307" fill="none" stroke={colour==="Ink"?"#efe4c8":"#263144"} strokeWidth="9"/>
    </g>
   </svg>
   <figcaption>Illustrated sample · jacket colours are for the design only.</figcaption>
  </figure>
  <div>
   <span className={styles.meta}>Fashion studio · 01</span><h2>Build a city look</h2>
   <div className="bar">{colours.map(([name,hex],i)=><button key={name} aria-pressed={shade===i} onClick={()=>paint(i)}><i className={styles.swatch} style={{background:hex}}/>{name}</button>)}</div>
   <label>Jacket size<select value={size} onChange={e=>select("jacket",e.target.value)}>{jacket.choices.map(x=><option key={x}>{x}</option>)}</select></label>
   <div className="bar"><span>Sample chest · {inches?(chest/2.54).toFixed(1)+" in":chest+" cm"}</span><button onClick={()=>convert(!inches)}>{inches?"Show centimetres":"Show inches"}</button></div>
   <label>Tote colour<select value={colour} onChange={e=>select("bag",e.target.value)}>{bag.choices.map(x=><option key={x}>{x}</option>)}</select></label>
   <p>Jacket and tote · <strong>{total}</strong>. Only the jacket size and tote colour go into your selection. Measurements do not guarantee fit.</p>
   <div className="bar"><button className="primary" disabled={blocked} onClick={()=>add(pair)}>Add look to {user?"basket":"plan"}</button>
   <button onClick={save}>Save look SVG</button></div>
  </div>
 </article>
}
