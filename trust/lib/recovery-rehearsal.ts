import {transitionLabel} from "./case-timeline.ts"
// One-second locally generated blue-frame WebM; no real camera or event.
const originalBase64="GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAJGEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggIw7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAj0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIB3OgswxH4FicgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QO5rKA4JCwgSC6gSCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WIB3OgswxH4FhnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjAwMDAwMDAwMAAfQ7Z1QIfngQCjvYEAAIDQAgCdASogACAAAEcIhYWIhYSIAgICdaoD+AIIIQg9AP7/TRL//FhX8WFfxYV/8WFf/PzO7cX85gCjlYEA+gCxAQAFEKwAGAAYWC/0AAhwAKOVgQH0ALEBAAUQrAAYABhYL/QACHAAo5WBAu4AsQEABRCsABgAGFgv9AAIcAAcU7trkbuPs4EAt4r3gQHxggGj8IED"
export const exampleFingerprint="95d3c52d61dc9264ba05cfc38b790f9394363a0c7322aa3c10700cb0cbf13a0e"
export function sampleClip(){return Uint8Array.from(atob(originalBase64),x=>x.charCodeAt(0))}
async function digest(value:Uint8Array<ArrayBuffer>,cryptoAPI:SubtleCrypto){
 const result=await cryptoAPI.digest("SHA-256",value)
 return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,"0")).join("")
}
export async function rehearseRecovery(cryptoAPI:SubtleCrypto){
 const original=sampleClip(),altered=sampleClip()
 altered[altered.length-1]^=1 // Deliberately change only fictional bytes.
 const intact=await digest(original,cryptoAPI),changed=await digest(altered,cryptoAPI)
 return {intact:intact===exampleFingerprint,alteredRejected:changed!==exampleFingerprint,missing:"not checked" as const}
}
const first=Date.parse("2030-01-01T12:00:00Z"),next=first+2000,reviewerTime=next+120000
export function sampleProvenance(){
 return {firstUTC:new Date(first).toISOString(),missingExpectedUTC:new Date(first+1000).toISOString(),nextUTC:new Date(next).toISOString(),firstDurationSeconds:1,gap:transitionLabel(first,next,1),cameraUTC:new Date(next).toISOString(),claimedUTC:new Date(reviewerTime).toISOString(),differenceSeconds:(reviewerTime-next)/1000,importedTimeSource:"File modified; actual capture time unknown"}
}
