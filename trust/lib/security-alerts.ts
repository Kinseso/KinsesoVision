// Only the server's observed state is used: never infer theft, impact or an emergency.
export type SecuritySignal="upload-expired"|"upload-mismatch"|"stored-mismatch"
const signals={
 "upload-expired":{title:"Upload not completed",detail:"The upload expired before verification. Keep the original and retry. The reason is unknown.",source:"Upload expiry check",confidence:"Confirmed expiry only"},
 "upload-mismatch":{title:"Upload verification failed",detail:"The uploaded bytes did not match the expected size or fingerprint. Keep the original and retry; the cause is unknown.",source:"Server size / SHA-256 check",confidence:"Confirmed mismatch only"},
 "stored-mismatch":{title:"Stored recording failed verification",detail:"The stored bytes did not match the recorded size or fingerprint. Playback is blocked. Keep the original; the cause is unknown.",source:"Server playback integrity check",confidence:"Confirmed mismatch only"},
} as const
export function securityNotice(signal:SecuritySignal,clipId:string,observed:number){
 // Only internal IDs, never labels, locations, hashes, user text or media.
 return {id:"security-"+signal+"-"+clipId,body:{...signals[signal],security:true,signal,observed}}
}
