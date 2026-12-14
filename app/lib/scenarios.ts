// Prices are index levels, never quotes. Contributions buy at the start of
// each period. Both schedules use the same total capital and buy fee.
export const paths={
 "Falling":[100,92,85,70,60],
 "Flat":[100,100,100,100,100],
 "Dip and recovery":[100,74,55,80,100],
 "Rising":[100,110,120,130,140]
}
export type Path=keyof typeof paths
export function scenario(pence:number,months:number,path:Path){
 if(!Number.isSafeInteger(pence)||pence<100||pence>10000000||
    !Number.isInteger(months)||months<2||months>60||!Object.hasOwn(paths,path))throw Error("Invalid scenario")
 const prices=paths[path],capital=pence*months
 const fee=0.001
 const lump=capital*(1-fee)/prices[0]
 let units=0
 const rows=Array.from({length:months+1},(_,month)=>{
  const x=4*month/months,i=Math.min(Math.floor(x),3)
  const price=prices[i]+(prices[i+1]-prices[i])*(x-i)
  const payment=month<months?pence:0
  units+=payment*(1-fee)/price
  return {month,index:Number(price.toFixed(2)),paid:Math.min(capital,(month+1)*pence),
   regular:Math.round(units*price),once:Math.round(lump*price)}
 })
 return {rows,capital,fee:Math.round(capital*fee),end:rows[months]}
}

export const tasks=[
 {name:"What backs this demo balance?",points:10},
 {name:"What can these points change?",points:15},
 {name:"What happens on refresh?",points:20}
]
export function points(completed:number[],used:boolean){
 const earned=[...new Set(completed)].reduce((sum,i)=>sum+(Number.isInteger(i)?tasks[i]?.points??0:0),0)
 const spent=used&&earned>=25?25:0
 return {earned,spent,balance:earned-spent}
}
