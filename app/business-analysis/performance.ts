export const currencies=["GBP","USD","EUR","NGN","CAD","AUD","SEK"] as const
export const columns=["Period","Revenue","Direct costs","Overheads","Revenue budget","Cost budget","Opening cash","Receipts","Payments"]
export const sample=columns.join(",")+"\n1,12000,4800,4000,12500,9000,2500,11000,8500\n2,14500,5800,4200,14000,10000,5000,13000,9900\n3,16000,6200,4600,15500,10500,8100,15500,11000"
export type RecordRow={period:number;revenue:number;direct:number;overhead:number;revenueBudget:number;costBudget:number;opening:number;receipts:number;payments:number}
const max=10_000_000_000
function money(value:string,signed=false):number|null{
 const match=/^(-?)(0|[1-9]\d{0,8})(?:\.(\d{1,2}))?$/.exec(value.trim())
 if(!match||(!signed&&match[1]))return null
 const n=(Number(match[2])*100+Number((match[3]||"").padEnd(2,"0")))*(match[1]?-1:1)
 return Math.abs(n)<=max?n:null
}
export function parsePerformance(text:string):RecordRow[]{
 if(text.length>32000)throw Error("Input exceeds 32 KB. Use at most 36 aggregated periods.")
 const lines=text.trim().split(/\r?\n/)
 if(lines.shift()!==columns.join(","))throw Error("Use the exact sample header, including all nine columns.")
 if(lines.length<1||lines.length>36)throw Error("Provide 1–36 complete periods.")
 return lines.map((line,i)=>{
  const fields=line.split(",")
  if(fields.length!==columns.length||fields[0].trim()!==String(i+1))throw Error("Period "+(i+1)+": expected a consecutive period number and eight amounts.")
  const amounts=fields.slice(1).map((v,j)=>money(v,j===5))
  if(amounts.some(n=>n===null))throw Error("Period "+(i+1)+": enter every amount as a valid decimal with no commas or currency signs (maximum 100 million; negative opening cash only).")
  const [revenue,direct,overhead,revenueBudget,costBudget,opening,receipts,payments]=amounts as number[]
  return {period:i+1,revenue,direct,overhead,revenueBudget,costBudget,opening,receipts,payments}
 })
}
export function calculatePerformance(rows:RecordRow[]){
 const periods=rows.map(r=>({...r,cost:r.direct+r.overhead,gross:r.revenue-r.direct,operating:r.revenue-r.direct-r.overhead,
  grossMargin:r.revenue?(r.revenue-r.direct)/r.revenue*100:null,operatingMargin:r.revenue?(r.revenue-r.direct-r.overhead)/r.revenue*100:null,
  revenueVariance:r.revenue-r.revenueBudget,costVariance:r.costBudget-r.direct-r.overhead,cashFlow:r.receipts-r.payments,close:r.opening+r.receipts-r.payments}))
 const totals=periods.reduce((t,r)=>({revenue:t.revenue+r.revenue,cost:t.cost+r.cost,gross:t.gross+r.gross,operating:t.operating+r.operating,
  revenueVariance:t.revenueVariance+r.revenueVariance,costVariance:t.costVariance+r.costVariance,cashFlow:t.cashFlow+r.cashFlow}),
 {revenue:0,cost:0,gross:0,operating:0,revenueVariance:0,costVariance:0,cashFlow:0})
 const gaps=periods.filter((r,i)=>i>0&&r.opening!==periods[i-1].close).map(r=>r.period)
 const latest=periods[periods.length-1]
 const previous=periods[periods.length-2]
 return {periods,totals,gaps,latest,previous, grossMargin:totals.revenue?totals.gross/totals.revenue*100:null,operatingMargin:totals.revenue?totals.operating/totals.revenue*100:null}
}
export function breakEven(revenue:number,direct:number,overhead:number){
 if(![revenue,direct,overhead].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=max)||revenue<=0||direct>=revenue)return null
 // Ceiling to the smallest currency unit, exact integer arithmetic.
 const denom=BigInt(revenue-direct),numerator=BigInt(overhead)*BigInt(revenue)
 const result=(numerator+denom-BigInt(1))/denom
 return result<=BigInt(Number.MAX_SAFE_INTEGER)?Number(result):null
}
export function decimal(n:number){return (n<0?"-":"")+Math.floor(Math.abs(n)/100)+"."+String(Math.abs(n)%100).padStart(2,"0")}
export function exportPerformance(rows:ReturnType<typeof calculatePerformance>["periods"],currency:string){
 if(!(currencies as readonly string[]).includes(currency))throw Error("Invalid currency label")
 // No text from input is exported. All cells are constant headers, enumerated currency, or validated numeric values.
 const header=["Period","Currency","Revenue","Direct costs","Overheads","Gross profit","Operating profit","Gross margin percent","Operating margin percent","Revenue budget","Cost budget","Revenue variance","Cost variance favourable","Opening cash","Receipts","Payments","Net cash flow","Closing cash"]
 return [header.join(","),...rows.map(r=>[r.period,currency,...[r.revenue,r.direct,r.overhead,r.gross,r.operating].map(decimal),
 r.grossMargin===null?"":r.grossMargin.toFixed(2),r.operatingMargin===null?"":r.operatingMargin.toFixed(2),
 ...[r.revenueBudget,r.costBudget,r.revenueVariance,r.costVariance,r.opening,r.receipts,r.payments,r.cashFlow,r.close].map(decimal)].join(","))].join("\r\n")
}
