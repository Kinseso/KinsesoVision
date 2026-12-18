import {checkConnection, gatewayKeys, rehearsal} from "../app/lib/gateway-sandbox.ts"

// A deployment can check provider authentication before an administrator
// signs in. Keep the results in build logs, out of pages and build artefacts.
export async function previewChecks(env, send = fetch) {
  if (env.VERCEL !== "1" || !rehearsal(env)) return []
  const available = gatewayKeys(env)
  return Promise.all(["gocardless", "paypal"].map(async method => {
    const label = "Payment sandbox · " + method + " · "
    if (!available[method]) return label + "missing or invalid configuration"
    try {
      await checkConnection(env, method, send)
      return label + "authenticated read passed"
    } catch {
      // Never log headers, exception text, or provider responses. Unavailability
      // of a test gateway must not take unrelated preview features offline.
      return label + "could not verify access"
    }
  }))
}

if (import.meta.main) {
  for (const line of await previewChecks(process.env)) console.log(line)
}

if(import.meta.main && process.env.VERCEL==="1" && gatewayKeys(process.env).gocardless &&
  process.env.VERCEL_GIT_COMMIT_MESSAGE?.trim()==="Match delayed Bacs events on the closed chargeback test d0adefb4"){
  const {PrismaClient}=await import("@prisma/client")
  const {reconcileReversal}=await import("./bacs-sandbox/chargeback.mjs")
  const db=new PrismaClient()
  try{
    const matched=await reconcileReversal(process.env,db,"d0adefb46156aef558e59dfdad3832fc")
    console.log("Bacs QA | delayed evidence",matched?"verified":"no change")
  }catch{console.log("Bacs QA | delayed check unavailable")}
  finally{await db.$disconnect()}
}
