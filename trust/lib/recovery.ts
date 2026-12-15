import {archive} from "./archive.ts"
import type {Segment} from "./spool"

// A checksum for a local copy does not establish provenance or cloud verification.
export async function recoveryCopy({capture,data}:Segment){
 if(!Number.isSafeInteger(capture)||capture<1||!data.size)throw Error("Invalid segment")
 const bytes=new Uint8Array(await data.arrayBuffer())
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("")
 const manifest={status:"unverified-local-copy",captureUTC:new Date(capture).toISOString(),bytes:bytes.length,sha256}
 return archive([["pending.webm",bytes],["local-copy.json",new TextEncoder().encode(JSON.stringify(manifest,null,2))]])
}
