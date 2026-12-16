// Explicit operator-only canary. Never read camera recordings or user files.
import {privateMedia} from "./storage.mjs"
import {readFile} from "node:fs/promises"
import {createHash} from "node:crypto"
import {pathToFileURL} from "node:url"

export async function verifyFixture(options,transport){
  const storage=privateMedia(options,transport)
  const fixture=await readFile(new URL("../../public/trustcloud-demo.webm",import.meta.url))
  const expected="1fe921c8dd233d537efa1809dba5d98c3886cd2196641a2f5e9bee3fe1061cc0"
  if(fixture.length!==20523||createHash("sha256").update(fixture).digest("hex")!==expected)
    throw Error("Synthetic input changed")
  const owner="synthetic-recording-probe-v1"
  const initial=await storage.save(owner,fixture,expected)
  const duplicate=await storage.save(owner,fixture,expected)
  if(!duplicate.duplicate)throw Error("Conditional creation unsupported")
  const restored=await storage.restore(owner,expected)
  if(!fixture.equals(restored))throw Error("Restore mismatch")
  return {bytes:initial.bytes,repeatProtected:true,restored:true}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const env=process.env
  if(env.VERCEL_ENV==="production"||env.NODE_ENV==="production"||
     env.KINSESO_R2_PROBE!=="approved-synthetic-only"||process.argv[2]!=="--synthetic-preview"){
    console.error("Disabled. A private staging bucket and explicit pilot approval are required.")
    process.exitCode=1
  }else{
    try{
      if(!/^[a-f0-9]{64}$/.test(env.R2_PILOT_MASTER_HEX||""))throw Error()
      const result=await verifyFixture({
        stage:"synthetic-preview",approved:true,scope:"evidence",bucket:"kinseso-preview-evidence",
        account:env.R2_PILOT_ACCOUNT,master:Buffer.from(env.R2_PILOT_MASTER_HEX,"hex"),
        writer:{accessKeyId:env.R2_PILOT_WRITE_ID,secretAccessKey:env.R2_PILOT_WRITE_SECRET},
        reader:{accessKeyId:env.R2_PILOT_READ_ID,secretAccessKey:env.R2_PILOT_READ_SECRET}
      })
      console.log(JSON.stringify(result))
    }catch{
      console.error("Private storage check failed. Review staging access, connectivity and object integrity.")
      process.exitCode=1
    }
  }
}
