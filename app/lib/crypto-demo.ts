// Fixed fictional prices in pence. No network, wallets, balances or trade orders.
export const demoRates={BTC:5600000,ETH:270000}
export type Coin=keyof typeof demoRates
export function units(pence:number,coin:Coin){
 if(!Number.isSafeInteger(pence)||pence<=0||pence>100000000||!Object.hasOwn(demoRates,coin))throw Error("Invalid sample quote")
 const scale=BigInt(100000000),rate=BigInt(demoRates[coin])
 const value=(BigInt(pence)*scale+rate/BigInt(2))/rate
 return String(value/scale)+"."+String(value%scale).padStart(8,"0")
}
export function validQuote(created:number,now:number){
 return Number.isSafeInteger(created)&&Number.isSafeInteger(now)&&created<=now&&now-created<120000
}

export function compareFees(total:number,btcFee:number,ethFee:number){
 return (["BTC","ETH"] as const).map(coin=>{
  const fee=coin==="BTC"?btcFee:ethFee
  if(!Number.isSafeInteger(fee)||fee<0||fee>100000)throw Error("Invalid example fee")
  const amount=units(total,coin)
  return {coin,amount,fee,cost:total+fee,includingFee:units(total+fee,coin)}
 })
}
