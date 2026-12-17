// Private staging only. Never take scope, bucket or credentials from a browser.
import { AwsClient } from "aws4fetch"
import {createHash,createHmac,randomBytes,createCipheriv,createDecipheriv,hkdfSync} from "node:crypto"

const digest=b=>createHash("sha256").update(b).digest("hex")
export const probeHash="1fe921c8dd233d537efa1809dba5d98c3886cd2196641a2f5e9bee3fe1061cc0"
export const probeOwner="synthetic-recording-probe-v1"
const maxBytes=4_000_000
function requireValid(condition){
  if(!condition)throw Error("Private storage validation failed")
}
export function privateMedia(config,transport=fetch){
  const {account,bucket,scope,writer,reader,master}=config
  requireValid(config.stage==="synthetic-preview" && config.approved===true)
  requireValid(typeof account==="string" && /^[a-f0-9]{32}$/.test(account))
  if(scope==="probe")requireValid(bucket==="kinseso-development")
  else requireValid(["evidence","creative","broadcast"].includes(scope)&&bucket==="kinseso-preview-"+scope)
  requireValid(Buffer.isBuffer(master)&&master.length===32)
  requireValid(writer?.accessKeyId!==reader?.accessKeyId && writer?.secretAccessKey!==reader?.secretAccessKey)
  function client(keys){
    requireValid(keys?.accessKeyId && keys?.secretAccessKey)
    return new AwsClient({accessKeyId:keys.accessKeyId,secretAccessKey:keys.secretAccessKey,
      service:"s3",region:"auto",retries:0})
  }
  const read=client(reader),write=client(writer)
  const derive=purpose=>Buffer.from(hkdfSync("sha256",master,bucket,"kinseso-v1-"+purpose,32))
  const index=derive("index"),key=derive("encryption")
  function location(owner,hash){
    requireValid(typeof owner==="string" && owner.length>0 && owner.length<=128 &&
      typeof hash==="string" && /^[a-f0-9]{64}$/.test(hash))
    if(scope==="probe")requireValid(owner===probeOwner&&hash===probeHash)
    const path=createHmac("sha256",index).update(JSON.stringify([owner,hash])).digest("hex")
    return new URL("https://"+account+".r2.cloudflarestorage.com/"+bucket+"/v1/"+path)
  }
  async function request(url,body){
    const method=body?"PUT":"GET"
    const headers=body?{"if-none-match":"*","content-type":"application/octet-stream",
      "x-amz-content-sha256":digest(body)}:{}
    try{
      const signed=await (body?write:read).sign(url.href,{method,headers,body})
      return await transport(signed,{redirect:"error",signal:AbortSignal.timeout(12000)})
    }catch{throw Error("Private media transfer unavailable")}
  }
  async function restore(owner,hash){
    const url=location(owner,hash)
    const res=await request(url)
    const size=Number(res.headers.get("content-length"))
    if(res.status!==200||!Number.isSafeInteger(size)||size<=28||size>maxBytes+28||!res.body){
      await res.body?.cancel()
      throw Error("Private copy unavailable")
    }
    const bytes=Buffer.alloc(size)
    let cursor=0
    for await(const chunk of res.body){
      requireValid(cursor+chunk.length<=size)
      bytes.set(chunk,cursor)
      cursor+=chunk.length
    }
    requireValid(cursor===size)
    const cipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12))
    cipher.setAAD(Buffer.from(url.pathname))
    cipher.setAuthTag(bytes.subarray(12,28))
    const result=Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()])
    requireValid(digest(result)===hash)
    return result
  }
  async function save(owner,input,hash){
    requireValid(Buffer.isBuffer(input)&&input.length>0&&input.length<=maxBytes&&digest(input)===hash)
    const url=location(owner,hash)
    const iv=randomBytes(12)
    const cipher=createCipheriv("aes-256-gcm",key,iv)
    cipher.setAAD(Buffer.from(url.pathname))
    const encrypted=Buffer.concat([cipher.update(input),cipher.final()])
    const res=await request(url,Buffer.concat([iv,cipher.getAuthTag(),encrypted]))
    await res.body?.cancel()
    requireValid(res.status===200||res.status===412)
    // A duplicate or a successful PUT alone is never a verified backup.
    const verified=await restore(owner,hash)
    return {sha256:hash,bytes:verified.length,duplicate:res.status===412}
  }
  return {save,restore}
}
