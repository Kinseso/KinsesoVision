import {parseCSV} from "../analytics/csv.ts"

export function series(text:string){
 const {columns,data}=parseCSV(text)
 if(columns.length!==2||data.length<6||data.length>120)throw Error("Include two columns and 6 to 120 consecutive periods.")
 const values=data.map(([id,value],i)=>{
  if(id!==String(i+1))throw Error("Number the first column 1, 2, 3 and so on. Check for gaps or duplicates.")
  if(!/^-?\d{1,9}(\.\d{1,2})?$/.test(value))throw Error("Check period "+id+". Enter a number below one billion with up to two decimal places. Leave out symbols.")
  return Number(value)
 })
 return {metric:columns[1].slice(0,60),values}
}

// Least squares over equally spaced observations. Hold each test period out
// and train only on earlier values, including for the last-value baseline.
function trend(y:number[]){
 const centre=(y.length-1)/2,mean=y.reduce((a,b)=>a+b,0)/y.length
 const slope=y.reduce((s,v,i)=>s+(i-centre)*(v-mean),0)/y.reduce((s,_,i)=>s+(i-centre)**2,0)
 return mean+slope*(y.length-centre)
}
export function forecast(y:number[]){
 if(y.length<6||y.length>120||y.some(v=>!Number.isFinite(v)||Math.abs(v)>=1e9))throw Error("Invalid series")
 const tests=Math.min(12,Math.floor(y.length/2))
 let linear=0,flat=0
 for(let i=y.length-tests;i<y.length;i++){
  linear+=Math.abs(y[i]-trend(y.slice(0,i)))
  flat+=Math.abs(y[i]-y[i-1])
 }
 const last=y[y.length-1],change=last-y[y.length-2]
 const useTrend=linear<flat
 return {tests,last,change,linear:linear/tests,flat:flat/tests,useTrend,next:useTrend?trend(y):last}
}
