// Explicit operator-only canary. Never read camera recordings or user files.
import {privateMedia,probeHash,probeOwner} from "./storage.mjs"
import {readFile} from "node:fs/promises"
import {createHash} from "node:crypto"
import {pathToFileURL} from "node:url"

// Report only fixed field names. Never log an environment value or provider error.
export function invalidPilotFields(env){
  const bad=[]
  for(const field of ["ACCOUNT","WRITE_ID","READ_ID","WRITE_SECRET","READ_SECRET","MASTER_HEX"]){
    const name="R2_PILOT_"+field
    const length=field==="ACCOUNT"||field.endsWith("_ID")?32:64
    const value=env[name]
    if(typeof value!=="string"||value.length!==length||!/^[a-f0-9]+$/.test(value)||/^0+$/.test(value))bad.push(name)
  }
  if(!bad.length){
    const ids=[env.R2_PILOT_ACCOUNT,env.R2_PILOT_WRITE_ID,env.R2_PILOT_READ_ID]
    const keys=[env.R2_PILOT_MASTER_HEX,env.R2_PILOT_WRITE_SECRET,env.R2_PILOT_READ_SECRET]
    if(new Set(ids).size!==3||new Set(keys).size!==3)bad.push("duplicate credentials")
  }
  return bad
}

export async function verifyFixture(options,transport){
  const storage=privateMedia(options,transport)
  const fixture=await readFile(new URL("../../public/trustcloud-demo.webm",import.meta.url))
  const expected=probeHash
  if(fixture.length!==20523||createHash("sha256").update(fixture).digest("hex")!==expected)
    throw Error("Synthetic input changed")
  const owner=probeOwner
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
  }else if(invalidPilotFields(env).length){
    console.error("Check environment secrets:",invalidPilotFields(env).join(", "))
    process.exitCode=1
  }else{
    try{
      const bucket=env.R2_PILOT_BUCKET??"kinseso-preview-evidence"
      const result=await verifyFixture({
        stage:"synthetic-preview",approved:true,scope:bucket==="kinseso-development"?"probe":"evidence",bucket,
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
