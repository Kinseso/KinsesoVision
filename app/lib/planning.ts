export function csv(rows:(string|number)[][]){
 return rows.map(row=>row.map(value=>{
  if(typeof value==="number")return String(value)
  // Do not let a downloaded field become a spreadsheet formula.
  const plain=value.replace(/[\u0000-\u001f]/g," ")
  const safe=/^\s*[=+@\-＝＋＠－]/u.test(plain)?"'"+plain:plain
  return '"'+safe.replaceAll('"','""')+'"'
 }).join(",")).join("\r\n")
}

export function downloadCSV(name:string,rows:(string|number)[][]){
 const url=URL.createObjectURL(new Blob(["\ufeff",csv(rows)],{type:"text/csv;charset=utf-8"}))
 const link=document.createElement("a")
 link.href=url
 link.download=name+".csv"
 link.click()
 setTimeout(()=>URL.revokeObjectURL(url),60000)
}

export function pounds(raw:string){
 if(!/^(?:\d{1,7}(?:\.\d{1,2})?|\.\d{1,2})$/.test(raw))return null
 const [whole,fraction=""]=raw.split(".")
 return Number(whole)*100+Number(fraction.padEnd(2,"0"))
}

export const modes=["driving","walking","bicycling","transit"]
export function directions(locations:string[],mode:string){
 const points=locations.map(p=>p.trim())
 if(!modes.includes(mode)||points.length<2||points.length>5||
   (mode==="transit"&&points.length>2)||points.some(p=>!p||p.includes("|")||p.length>150))return null
 const url=new URL("https://www.google.com/maps/dir/")
 url.searchParams.set("api","1")
 url.searchParams.set("travelmode",mode)
 url.searchParams.set("origin",points[0])
 url.searchParams.set("destination",points[points.length-1])
 if(points.length>2)url.searchParams.set("waypoints",points.slice(1,-1).join("|"))
 return url.href.length<=2048?url.href:null
}

export type Entry={id:string,date:string,fields:string[]}
export function summary(rows:Entry[],health:boolean){
 const n=rows.length
 const count=(value:string)=>rows.filter(r=>r.fields[2]===value).length
 return health?[
  ["Entries",n],["Mean sleep",n?(rows.reduce((sum,r)=>sum+Number(r.fields[1]),0)/n).toFixed(1)+" h":"—"],
  ["High energy",count("High")]
 ]:[["Milestones",n],["Complete",count("Complete")],["Blocked",count("Blocked")]]
}
