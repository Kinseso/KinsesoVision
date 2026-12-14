const palette=[
 ["#e9ad86","#301e32","#ff946b","#ac366a","#654ab1"],
 ["#88492f","#211929","#53caca","#165769","#ffbb72"],
 ["#633426","#221623","#eb879f","#832f67","#f3ae63"],
 ["#d39164","#502722","#aa9ff3","#433577","#f99872"],
 ["#b56c4d","#251931","#65c7ad","#265360","#f1bd86"],
 ["#74412c","#22191e","#e2a659","#884656","#849fed"]]
export default function Portrait({n}:{n:number}){
 const [skin,hair,light,dark,shirt]=palette[n]
 return <svg aria-hidden="true" viewBox="0 0 400 360" width="400" height="360">
 <rect width="400" height="360" fill={dark}/><circle cx="205" cy="178" r="168" fill={light}/>
 <path fill="#fff" opacity=".13" d="M0 255Q120 86 228 217T400 130V360H0"/>
 <g fill="#fff9"><path d="M51 98l5 18 18 5-18 4-5 19-5-19-18-4 18-5zM336 168l3 11 11 3-11 3-3 11-3-11-11-3 11-3z"/><circle cx="310" cy="63" r="4"/></g>
 <g transform={n%3===1?"translate(400 0) scale(-1 1)":""}>
 {n%2===0&&<ellipse cx="201" cy="180" rx={n===2?119:96} ry="128" fill={hair}/>}
 {n===4&&<circle cx="251" cy="62" r="54" fill={hair}/>}
 <path fill={shirt} d="M55 360Q66 274 158 262H239Q335 278 345 360"/>
 <path fill={skin} d="M166 196H230L239 264Q197 329 158 264Z"/>
 <path fill="#32112c" opacity=".32" d="M166 205H231L235 238Q203 267 161 246Z"/>
 <g fill={skin}><ellipse cx="199" cy="157" rx="72" ry="88"/><circle cx="131" cy="174" r="15"/><circle cx="269" cy="174" r="15"/></g>
 <path fill={hair} d={n%2===0?"M123 165Q104 52 195 55T277 168Q254 151 225 95Q201 134 123 165":"M126 163Q90 78 142 69Q180 25 252 60Q295 75 270 160L250 111Q164 134 144 111Z"}/>
 {(n===1||n===2)&&[0,1,2,3,4].map(i=><circle key={i} cx={135+i*32} cy={91-22*Math.sin(i*.8)} r="31" fill={hair}/>)}
 <g fill="none" stroke={hair} strokeWidth="5" strokeLinecap="round"><path d="M149 149q13-7 27-2M216 147q15-6 29 2"/><path d="M179 205q18 15 37-1"/><path opacity=".4" strokeWidth="3" d="M197 166l-6 20 9 2"/></g>
 <g fill={hair}><ellipse cx="164" cy="166" rx="4" ry="6"/><ellipse cx="230" cy="166" rx="4" ry="6"/></g>
 {(n===3||n===0)&&<g fill="none" stroke="#ffe7c1" strokeWidth="3"><circle cx="164" cy="167" r="23"/><circle cx="230" cy="167" r="23"/><path d="M187 165h20"/></g>}
 {n%2===0&&<g fill="#ffde87"><circle cx="125" cy="190" r="6"/><circle cx="274" cy="190" r="6"/></g>}
 <path d="M149 264Q197 344 246 265" fill="none" stroke="#fff8" strokeWidth="4"/>
 </g></svg>
}
