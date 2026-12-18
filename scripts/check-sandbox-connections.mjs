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
if (import.meta.main) await import("./bacs-once.mjs")
