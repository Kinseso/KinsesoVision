export function parseCSV(text:string){
 if(text.length>2_000_000)throw Error("Use a CSV up to 2 MB.")
 const rows:string[][]=[]
 let row:string[]=[],value="",quoted=false,closed=false
 function cell(){
  if(row.length>=60||value.length>4000)throw Error("Use at most 60 columns and 4,000 characters per field.")
  row.push(value.trim());value="";closed=false
 }
 function finish(){
  cell()
  if(row.some(Boolean))rows.push(row)
  if(rows.length>10001)throw Error("Use up to 10,000 data rows.")
  row=[]
 }
 const input=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n")
 for(let i=0;i<input.length;i++){
  const ch=input[i]
  if(quoted){
   if(ch!=='"')value+=ch
   else if(input[i+1]==='"'){value+='"';i++}
   else{closed=true;quoted=false}
  }else if(ch===",")cell()
  else if(ch==="\n")finish()
  else if(closed){if(!/\s/.test(ch))throw Error("Check the closing quotes in your CSV.")}
  else if(ch==='"'){
   if(value.trim())throw Error("Check quotes in your CSV.")
   quoted=true;value=""
  }else value+=ch
 }
 if(quoted)throw Error("Close all quoted fields.")
 if(row.length||value||closed)finish()
 const [columns,...data]=rows
 if(!columns||!data.length||columns.length<2)throw Error("Include a header and at least one row with two or more columns.")
 if(columns.some(c=>!c)||new Set(columns.map(c=>c.toLowerCase())).size!==columns.length)throw Error("Every column needs a unique name.")
 if(data.some(r=>r.length!==columns.length))throw Error("Every row must have the same number of columns.")
 return {columns,data}
}
export function aggregate(data:string[][],group:number,metric:number){
 const totals=new Map<string,{name:string,value:number,count:number}>()
 let sum=0,invalid=0,n=0
 for(const row of data){
  const v=row[metric]
  if(!/^-?\d{1,10}(\.\d{1,2})?$/.test(v)){invalid++;continue}
  const units=Math.round(Number(v)*100)
  if(!Number.isSafeInteger(sum+units)||Math.abs(units)>100_000_000_000)throw Error("Reduce the numeric range.")
  const name=row[group]||"(Unspecified)"
  const entry=totals.get(name)||{name,value:0,count:0}
  entry.value+=units;entry.count++;sum+=units;n++;totals.set(name,entry)
 }
 return {n,invalid,sum,groups:[...totals.values()].sort((a,b)=>b.value-a.value)}
}
export function exportCSV(report:ReturnType<typeof aggregate>){
 const quote=(s:string)=>'"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"'
 return ["Group,Count,Total",...report.groups.map(g=>[quote(g.name),g.count,(g.value/100).toFixed(2)].join(","))].join("\r\n")
}
