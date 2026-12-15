// Decimal GB, aggregate encoded bitrate (including audio), rolling retention.
export const rateDefaults={
 storageMicrosUSD:18500,egressMicrosUSD:0,writeCentsPerMillion:450,readCentsPerMillion:36,
 segmentSeconds:10,usdToPence:80,reservePercent:15,targetMarginPercent:35,monthlyOverheadPence:100
}
export type Rates=typeof rateDefaults
export function estimate(cameras:number,mbps:number,minutes:number,days:number,replayHours:number,r:Rates=rateDefaults){
 const values=[cameras,mbps,minutes,days,replayHours]
 if(!values.every(Number.isFinite)||!Number.isInteger(cameras)||cameras<1||cameras>50||
    mbps<0.05||mbps>100||minutes<=0||minutes>1440||!Number.isInteger(days)||days<1||days>365||
    replayHours<0||replayHours>10000)throw Error("Invalid usage")
 if(!Object.keys(rateDefaults).every(k=>Number.isSafeInteger(r[k as keyof Rates])&&r[k as keyof Rates]>=0)||
    !r.segmentSeconds||!r.usdToPence||r.targetMarginPercent>=100)throw Error("Invalid costs")
 const dailyGB=cameras*mbps*minutes*0.0075
 const rawGB=dailyGB*days
 const capacityGB=rawGB*(100+r.reservePercent)/100
 const playbackGB=replayHours*mbps*0.45
 const writes=Math.ceil(minutes*60/r.segmentSeconds)*cameras*30
 const reads=Math.ceil(replayHours*3600/r.segmentSeconds)
 const usd=(capacityGB*r.storageMicrosUSD+playbackGB*r.egressMicrosUSD)/1e6+
   (writes*r.writeCentsPerMillion+reads*r.readCentsPerMillion)/1e8
 const costPence=Math.ceil(usd*r.usdToPence+r.monthlyOverheadPence)
 return {rawGB,capacityGB,playbackGB,writes,reads,costPence,pricePence:Math.ceil(costPence*100/(100-r.targetMarginPercent))}
}
