// Invites already expire on the server. Only time out media after both peers answered.
export function linkHealth(state:RTCPeerConnectionState,answered:boolean,since:number|undefined,now:number){
 if(state==="failed"||state==="closed")return {expired:true}
 if(!answered||state==="connected")return {expired:false}
 const start=since??now
 return {since:start,expired:now-start>=30000,interrupted:state==="disconnected"}
}
