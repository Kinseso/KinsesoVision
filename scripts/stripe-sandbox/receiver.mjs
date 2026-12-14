import { createHmac, timingSafeEqual } from "node:crypto"

function verified(raw, header, secret) {
  const fields = header.split(",").map(s => s.trim())
  const times = fields.filter(s => s.startsWith("t="))
  if (times.length !== 1 || !/^t=\d+$/.test(times[0])) return false
  const time = times[0].slice(2)
  if (Math.abs(Date.now()/1000 - Number(time)) > 300) return false
  const digest = createHmac("sha256", secret).update(time + ".").update(raw).digest()
  return fields.some(field => /^v1=[a-f0-9]{64}$/i.test(field) &&
    timingSafeEqual(digest, Buffer.from(field.slice(3), "hex")))
}

export default {
  async fetch(request) {
    const reply = status => new Response(null, {status, headers:{"Cache-Control":"no-store"}})
    if (new URL(request.url).pathname !== "/api/billing/webhook") return reply(404)
    if (request.method !== "POST") return reply(405)
    const secret = process.env.STRIPE_TEST_WEBHOOK_SECRET
    if (!secret) return reply(503)
    const raw = Buffer.from(await request.arrayBuffer())
    if (raw.length > 262144) return reply(413)
    if (!verified(raw, request.headers.get("stripe-signature") || "", secret)) return reply(400)
    let event
    try { event = JSON.parse(raw.toString("utf8")) } catch { return reply(400) }
    if (event?.livemode !== false || !/^evt_[a-zA-Z0-9]+$/.test(event.id) ||
        event.data?.object?.livemode !== false) return reply(400)
    if (!["customer.subscription.created","customer.subscription.updated",
          "customer.subscription.deleted","checkout.session.expired"].includes(event.type)) return reply(204)
    const obj = event.data.object
    const input = {
      event:event.id, created:event.created, type:event.type, livemode:false,
      customer:obj.customer, id:obj.id, status:obj.status, trial_end:obj.trial_end,
      trial_start:obj.trial_start, current_period_end:obj.current_period_end,
      items:{data:obj.items?.data?.map(i => ({
        price:{id:i.price?.id}, current_period_end:i.current_period_end
      }))}
    }
    try {
      const result = await apply(input)
      console.info("Verified sandbox event", event.id, event.type, result)
      if (result === "invalid") return reply(503)
      return reply(200)
    } catch {
      console.error("Sandbox storage unavailable", event.id)
      return reply(503)
    }
  }
}

async function apply(input) {
  const db = process.env.BILLING_SANDBOX_DB
  const url = new URL(db)
  if (!/^ep-old-wind-[a-z0-9-]+\.eu-west-2\.aws\.neon\.tech$/.test(url.hostname) ||
      url.username !== "kinseso_test_receiver" || url.pathname !== "/neondb") throw Error()
  const response = await fetch("https://"+url.hostname+"/sql", {
    method:"POST", redirect:"error", signal:AbortSignal.timeout(8000),
    headers:{"Content-Type":"application/json","Neon-Connection-String":db},
    body:JSON.stringify({query:"SELECT kinseso_test_hook.apply_event($1::jsonb) AS result",
      params:[JSON.stringify(input)]})
  })
  if (!response.ok) throw Error()
  const result = (await response.json()).rows[0].result
  if (typeof result !== "string") throw Error()
  return result
}
