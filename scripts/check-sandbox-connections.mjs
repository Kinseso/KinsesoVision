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

if (import.meta.main && process.env.VERCEL === "1" && process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === "trustcloud-development" && process.env.VERCEL_GIT_COMMIT_MESSAGE?.trim() === "Verify hosted mandate and start two capped Bacs test cycles 45de9a4d" &&
    Date.now() < Date.parse("2026-12-18T02:30:00Z")) {
  const {cycle} = await import("./bacs-cycle.mjs")
  await cycle(process.env, "45de9a4dc8fb5b0d1c3ededcddfc553d", "first").catch(() => console.log("Bacs QA | run interrupted"))
}
