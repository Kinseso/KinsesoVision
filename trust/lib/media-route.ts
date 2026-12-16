// Expose only the selected path category. Never persist ICE stats or addresses.
export function relayAvailable(servers:RTCIceServer[]){
 return servers.some(s=>s.username&&s.credential&&[s.urls].flat().some(u=>/^turns?:/.test(u)))
}
export async function mediaRoute(pc:RTCPeerConnection){
 try{
  const stats=await pc.getStats()
  const selected=new Set<string>()
  for(const row of stats.values()){
   if(row.type!=="transport"||!row.selectedCandidatePairId)continue
   const pair=stats.get(row.selectedCandidatePairId)
   const types=[stats.get(pair?.localCandidateId)?.candidateType,stats.get(pair?.remoteCandidateId)?.candidateType]
   selected.add(types.includes("relay")?"relay":types.every(x=>["host","srflx","prflx"].includes(x))?"direct":"unknown")
  }
  if(selected.size===1)return [...selected][0]
 }catch{/* Statistics are optional and must not interrupt a call. */}
 return "unknown"
}
