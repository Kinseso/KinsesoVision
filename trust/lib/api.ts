import {views,importBytes,isFormat,matchesFormat,partBytes,partCount,partKey,readOriginal,removeParts,type Format} from "./video-files.ts"
import {warningPeriod} from "./evidence-alerts.ts"
import {securityNotice,type SecuritySignal} from "./security-alerts.ts"
import {searchWindow,type Candidate} from "./interruption-clips.ts"
import {maxBundleBytes} from "./recovery.ts"
import {byCapture,caseClipLimit,caseMomentLimit,validMarkers,validSources,type Source} from "./case-timeline.ts"
import {playback} from "./playback.ts"
import type {allowance} from "../../app/lib/business-settings.ts"
import {localJobs,ensureJobs,checkCapacity,prepaidJob,withDeliveries,refundQueue} from "./local.ts"
import {reference} from "./references.ts"
import {compareFees} from "../../app/lib/crypto-demo.ts"
import {calculate,catalog,expressPlan} from "./catalog.ts"
import { keys } from "./rights.ts";
import { z } from "zod";
import {validTitle,taskView} from "./assistant.ts"
import {dueIsValid,validWorkspaceTitle,workspaceView,type WorkspaceItem} from "./assistant-workspace.ts"
import {previewRequest,previewFor} from "./arrival-sandbox.ts"
import {gatewayChecklist,gatewayTaskId} from "./gateway-checklist.ts"
import {parseCareRequest,careView,retentionMs,careModeQuery,careRecordId} from "./care-operations.ts"
export const workspaceBytes=96_000_000
export const sharedBytes=256_000_000
export const clipBytes=partBytes
type Env = {
  push?: Pick<ReturnType<typeof import("../background.ts").background>,"action"|"watch"|"event">;
  tick?: import("../background.ts").Tick;
  seal?: (receipt:import("./case-receipt.ts").Receipt)=>string;
  limits?:ReturnType<typeof allowance>;
  pilot?:boolean;
  maintenance?:boolean;
  alerts?:boolean;
  storageAlert?:number;
  teamSeats?:(owner:string)=>Promise<number>;
  creativeAccess?:()=>Promise<boolean>;
  availableBytes?:()=>Promise<number>;
  DB: D1Database;
  BUCKET: R2Bucket;
  STRIPE_KEY?: string;
  STRIPE_SECRET?: string;
  PRICES?: string;
  LOCAL_COURIERS?: string;
  ADMIN_ID?: string;
  WORKER_KEY?: string;
  WORKER_OWNER?: string;
};
type Row = Record<string, any>;
export const hash = async (b: string | ArrayBuffer) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        typeof b === "string" ? new TextEncoder().encode(b) : b,
      ),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
const stored=(x:Row)=>({id:x.id,bytes:x.bytes,ext:x.ext})
const uid = () => crypto.randomUUID(),
  token = () => uid() + uid();
const fail = (status: number, message: string): never => {
  throw { status, message };
};
const str = z.string().trim().min(1).max(300),
  uuid = z.string().uuid();
export const plans = ["Personal", "Home", "Business", "Estate", "Fleet"];
export async function handle(r: Request, e: Env) {
  const requestId = uid(),
    now = Date.now(),
    url = new URL(r.url),
    [k, id, a, sub] = url.pathname.split("/").slice(3),
    m = r.method,
    get = m === "GET",
    post = m === "POST",
    del = m === "DELETE";
  const json = (data: any, status = 200) =>
    Response.json(
      status === 200
        ? { data, requestId }
        : { code: status, message: data, requestId },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  let t = r.headers.get("oai-authenticated-user-id") || "";
  const q = (s: string, ...v: any[]) => e.DB.prepare(s).bind(...v);
  const read = async (kind: string, i: string): Promise<Row | null> => {
    const x = await q(
      "SELECT * FROM records WHERE tenant=? AND kind=? AND id=?",
      t,
      kind,
      i,
    ).first<Row>();
    return x
      ? { ...JSON.parse(x.body), id: i, created: x.created, rev: x.revision }
      : null;
  };
  const need = async (kind: string, i: string) =>
    (await read(kind, i)) || fail(404, "Record unavailable");
  const list = async (kind: string) =>
    (
      await q(
        "SELECT * FROM records WHERE tenant=? AND kind=? AND created<? ORDER BY created DESC LIMIT 100",
        t,
        kind,
        Number(url.searchParams.get("before") || now + 1000),
      ).all<Row>()
    ).results.map(
      (x) => ({ ...JSON.parse(x.body), id: x.id, created: x.created, ...(kind === "incidents" ? {rev:x.revision} : {}) }) as Row,
    );
  const insert = (kind: string, i: string, b: Row) =>
    q(
      "INSERT OR IGNORE INTO records(tenant,kind,id,body,created) VALUES(?,?,?,?,?)",
      t,
      kind,
      i,
      JSON.stringify(b),
      now,
    );
  const audit = (action: string, i: string) =>
    insert("audit", uid(), { action, resource: i, requestId });
  const securityAlert=async(signal:SecuritySignal,clipId:string)=>{
    const notice=securityNotice(signal,clipId,now)
    // One inbox/audit record per clip and signal, with additional push rate cap.
    const added=await insert("notifications",notice.id,notice.body).run()
    if(added.meta.changes){
      await audit("security."+signal,clipId).run()
      e.push?.event(t,"security")
    }
  }
  const add = async (kind: string, b: Row, i: string = uid()) => {
    const [x] = await e.DB.batch([
      insert(kind, i, b),
      audit(kind + ".create", i),
    ]);
    if (!x.meta.changes) fail(409, "Already saved");
    return { id: i, ...b };
  };
  const edit = async (kind: string, x: Row, b: Row) => {
    const y = { ...x, ...b };
    const [v] = await e.DB.batch([
      q(
        "UPDATE records SET body=?,revision=revision+1 WHERE tenant=? AND kind=? AND id=? AND revision=?",
        JSON.stringify(y),
        t,
        kind,
        x.id,
        x.rev,
      ),
      audit(kind + ".update", x.id),
    ]);
    if (!v.meta.changes) fail(409, "Refresh and retry");
    return y;
  };
  const put = async (kind: string, i: string, b: Row) => {
    const x = await read(kind, i);
    return x ? edit(kind, x, b) : add(kind, b, i);
  };
  try {
    if (get && k === "health") return json({ ok: true });
    if (!e.DB || !e.BUCKET) fail(503, "Storage unavailable");
    if (get && k === "ready") {
      await q("SELECT count(*) FROM records").first();
      await e.BUCKET.head("ready");
      return json(true);
    }
    if (
      !get &&
      r.headers.get("origin") &&
      r.headers.get("origin") !== url.origin
    )
      fail(403, "Origin mismatch");
    if (k === "webhooks") {
      if (!post || id !== "billing" || !e.STRIPE_SECRET)
        fail(503, "Provider disabled");
      const raw = await r.text(),
        sig = r.headers.get("stripe-signature") || "",
        stamp = sig.match(/t=(\d+)/)?.[1] || "0";
      const enc = new TextEncoder(),
        key = await crypto.subtle.importKey(
          "raw",
          enc.encode(e.STRIPE_SECRET!),
          { name: "HMAC", hash: "SHA-256" },
          false,
          ["verify"],
        );
      if (
        Math.abs(now - Number(stamp) * 1000) > 300000 ||
        !(await crypto.subtle.verify(
          "HMAC",
          key,
          Uint8Array.from(
            (sig.match(/v1=([a-f0-9]{64})/)?.[1] || "").match(/../g) || [],
            (s) => parseInt(s, 16),
          ),
          enc.encode(stamp + "." + raw),
        ))
      )
        fail(403, "Invalid signature");
      const event = JSON.parse(raw),
        o = event.data.object;
      if(o?.metadata?.purpose==="local")return json(await localJobs(q,e,"","receipt",{...event,id:o.metadata.order},url.origin))
      if(o?.metadata?.purpose==="marketplace"){
        if(event.livemode!==false || o.livemode!==false || o.mode!=="payment" ||
           !["checkout.session.completed","checkout.session.expired"].includes(event.type))return json(false)
        t=str.parse(o.client_reference_id)
        const order=await need("shop_orders",uuid.parse(o.metadata.order))
        if(order.session!==o.id || order.total!==o.amount_total || o.currency!=="gbp" || order.status!=="Awaiting test payment")return json(false)
        const expired=event.type==="checkout.session.expired" && o.status==="expired" && o.payment_status==="unpaid"
        if(!expired && !(event.type==="checkout.session.completed" && o.status==="complete" && o.payment_status==="paid"))return json(false)
        const update={status:expired?"Expired":"Test paid",checkout:null,event:str.parse(event.id)}
        if(!expired&&order.express){
          await ensureJobs(q)
          const deliveryId=uid()
          const [paid]=await e.DB.batch([
            q("UPDATE records SET body=?,revision=revision+1 WHERE tenant=? AND kind='shop_orders' AND id=? AND revision=?",
              JSON.stringify({...order,...update,deliveryId}),t,order.id,order.rev),
            prepaidJob(q,t,order,deliveryId,now),
            audit("shop_orders.express",order.id)
          ])
          if(!paid.meta.changes)return json(false)
        }else await edit("shop_orders",order,update)
        return json({received:true})
      }
      if (
        event.livemode ||
        event.type !== "checkout.session.completed" ||
        o.payment_status !== "paid" ||
        !plans.includes(o.metadata?.plan)
      )
        return json(false);
      t = str.parse(o.client_reference_id);
      const res = await insert("billing_events", str.parse(event.id), {
        plan: o.metadata.plan,
        customer: o.customer,
        amount: o.amount_total,
        currency: o.currency,
      }).run();
      return json({ received: !!res.meta.changes });
    }
    if (
      !t &&
      post &&
      ["jobs", "maintenance"].includes(k) &&
      e.WORKER_OWNER &&
      e.WORKER_KEY &&
      e.WORKER_KEY.length >= 32 &&
      (await hash(r.headers.get("x-worker-key") || "")) ===
        (await hash(e.WORKER_KEY))
    )
      t = e.WORKER_OWNER;
    if (!t && k !== "contact") fail(401, "Sign in required");
    if (!t)
      t = "guest:" + (await hash(r.headers.get("cf-connecting-ip") || "local"));
    if (!get) {
      const n = await q(
        "INSERT INTO limits VALUES(?,1) ON CONFLICT(actor) DO UPDATE SET n=n+1 RETURNING n",
        t + ":" + k + ":" + Math.floor(now / 60000),
      ).first<number>("n");
      if (Number(n) > (k === "contact" ? 4 : k === "assistant" ? 12 : k === "uploads" ? 400 : 150))
        fail(429, "Please try later");
    }
    const data =
      ((k === "uploads" || k === "imports") && a === "bytes") || get || del
        ? {}
        : JSON.parse((await r.text()) || "{}");
    if (
      !data ||
      typeof data !== "object" ||
      JSON.stringify(data).length > 12000
    )
      fail(400, "Invalid request");
    if(e.maintenance&&!get&&!del&&!["account","settings","evidence","watch","maintenance","shares"].includes(k)
      &&!(k==="devices"&&["stop","revoke","interruption"].includes(a)))fail(503,"Maintenance in progress. Please retry later.")
    if(k==="push"&&!a&&e.push)return json(e.push.action(t,m,data,id))
    if(k==="care-operations"){
      if(id||a||sub)fail(404,"Rehearsal unavailable")
      if(e.ADMIN_ID===t)fail(403,"Switch to your personal member session")
      const careMode=careModeQuery(url.searchParams,m)
      if(!careMode)return fail(400,"Choose a fictional care setting")
      const kind="care_rehearsal",recordId=careRecordId(careMode)
      let prior=await read(kind,recordId)
      // Expired fictional status is erased when this member next uses the rehearsal.
      if(prior&&typeof prior.savedAt==="number"&&prior.savedAt+retentionMs<=now){
        await q("DELETE FROM records WHERE tenant=? AND kind=? AND id=? AND revision=?",t,kind,recordId,prior.rev).run()
        prior=null
      }
      if(get)return json(prior?careView(prior):null)
      if(del){
        const revision=url.searchParams.get("revision")
        if(!revision||!/^\d{1,12}$/.test(revision)||!prior||Number(revision)!==prior.rev)return fail(409,"Refresh the rehearsal before clearing")
        const deleted=await q("DELETE FROM records WHERE tenant=? AND kind=? AND id=? AND revision=?",t,kind,recordId,prior.rev).run()
        if(!deleted.meta.changes)fail(409,"Refresh the rehearsal before clearing")
        return json({deleted:true})
      }
      if(m!=="PUT")fail(405,"Unsupported method")
      const parsed=parseCareRequest(data)
      if(!parsed)return fail(400,"Use the fictional rehearsal choices only")
      if(parsed.baseRev!==(prior?.rev??null))fail(409,"Refresh the rehearsal before saving")
      const {baseRev,...board}=parsed
      if(prior)await edit(kind,prior,{...board,savedAt:now})
      else await add(kind,{...board,savedAt:now},recordId)
      return json(careView(await read(kind,recordId)))
    }
    if(k==="creative"){
      if(id || !e.creativeAccess)fail(404,"Creative pilot unavailable")
      if(get)return json({draft:await read("creative_drafts","brief"),canSave:await e.creativeAccess!()})
      if(del){
        await q("DELETE FROM records WHERE tenant=? AND kind='creative_drafts' AND id='brief'",t).run()
        return json({deleted:true})
      }
      if(!post)fail(405,"Unsupported method")
      if(!await e.creativeAccess!())fail(403,"An active subscription or trial is required to save a creative brief.")
      const brief=z.object({
        idea:z.string().trim().min(1).max(90),
        caption:z.string().trim().max(500),
        format:z.enum(["Image","Video","Script"])
      }).strict().parse(data)
      return json(await put("creative_drafts","brief",brief))
    }
    if(k==="local"){
      if(get&&!id)return json(await localJobs(q,e,t,"list",{},url.origin))
      if(post&&["register","create","accept","quote","reprice","approve","resume","cancel","collected","deliver","track","missed","retry","return","returned","release"].includes(id))return json(await localJobs(q,e,t,id,data,url.origin))
      fail(404,"Unknown local action")
    }
    if(k==="shop"){
      if(get && id==="options")return json({stripe:!!e.STRIPE_KEY?.startsWith("sk_test_")&&!!e.STRIPE_SECRET})
      if(get && !id)return json({orders:await withDeliveries(q,t,await list("shop_orders")),saved:(await read("shop_saved","me"))?.items||[]})
      if(post && id==="save"){
        const items=z.array(z.string().refine(v=>catalog.some(p=>p.id===v))).max(catalog.length).parse(data.items)
        return json(await put("shop_saved","me",{items:[...new Set(items)]}))
      }
      if(post && id==="order"){
        const token=uuid.parse(data.token)
        const lines=z.array(z.object({id:z.string(),option:z.string(),qty:z.number().int()})).parse(data.lines)
        let order
        try{order=calculate(lines)}catch{return json("Invalid basket",400)}
        if(order.total!==data.total)fail(409,"Review updated total")
        const destination=z.string().max(60).optional().parse(data.destination)
        let express
        try{express=expressPlan(order.items,destination)}catch(e){return json((e as Error).message,400)}
        const existing=await read("shop_orders",token)
        if(existing){
          if(JSON.stringify(existing.items)!==JSON.stringify(order.items)||existing.express&&existing.express.to!==express?.to)fail(409,"Use a new order reference")
          return json(existing)
        }
        return json(await add("shop_orders",{...order,express,quoteReference:reference("MKT",token),status:"Submitted",currency:"GBP",simulation:true},token))
      }
      if(post && id==="quote"){
        const input=z.object({id:uuid}).strict().parse(data)
        const order=await need("shop_orders",input.id)
        if(order.status!=="Submitted"||order.simulation!==true||order.currency!=="GBP")
          fail(409,"Only submitted trial orders can be compared")
        let current
        try{current=calculate(order.items)}catch{return json("Review catalogue changes",409)}
        if(current.total!==order.total)fail(409,"Review updated total")
        return json({simulation:true,quoteReference:reference("PAY"),expires:now+120000,rows:compareFees(current.total,0,0)})
      }
      if(post && id==="simulate-delivery"){
        // This route never produces a payment receipt or changes a provider session.
        if(e.STRIPE_KEY?.startsWith("sk_test_")&&e.STRIPE_SECRET)fail(409,"Use the configured test checkout")
        const input=z.object({id:uuid,total:z.number().int().positive()}).strict().parse(data)
        const order=await need("shop_orders",input.id)
        if(order.status==="Delivery simulated"&&order.deliveryId&&order.total===input.total)return json(true)
        if(order.status!=="Submitted"||order.session||!order.express||order.simulation!==true||
           order.currency!=="GBP"||order.total!==input.total||calculate(order.items).total!==order.total)
          fail(409,"Refresh and check your Express test order")
        await checkCapacity(q,t)
        const deliveryId=uid()
        const [saved]=await e.DB.batch([
          q("UPDATE records SET body=?,revision=revision+1 WHERE tenant=? AND kind='shop_orders' AND id=? AND revision=?",
            JSON.stringify({...order,deliveryId,status:"Delivery simulated"}),t,order.id,order.rev),
          prepaidJob(q,t,order,deliveryId,now,true),
          audit("shop_orders.simulate-delivery",order.id)
        ])
        if(!saved.meta.changes)fail(409,"Refresh and check delivery status")
        return json(true)
      }
      if(post && id==="checkout"){
        if(!e.STRIPE_KEY?.startsWith("sk_test_")||!e.STRIPE_SECRET)fail(409,"Stripe test setup required")
        const order=await need("shop_orders",uuid.parse(data.id))
        if(order.status==="Awaiting test payment")return json({url:order.checkout})
        if(order.status!=="Submitted"||!order.simulation||calculate(order.items).total!==order.total)fail(409,"Order unavailable")
        if(order.express)await checkCapacity(q,t)
        const back=url.origin+"/orders"
        const body=new URLSearchParams({
          mode:"payment","payment_method_types[0]":"card",client_reference_id:t,
          "metadata[purpose]":"marketplace","metadata[order]":order.id,
          "line_items[0][price_data][currency]":"gbp",
          "line_items[0][price_data][unit_amount]":String(order.total),
          "line_items[0][price_data][product_data][name]":"Kinseso trial order "+order.id.slice(0,8),
          "line_items[0][quantity]":"1",success_url:back,cancel_url:back
        })
        const response=await fetch("https://api.stripe.com/v1/checkout/sessions",{
          method:"POST",signal:AbortSignal.timeout(7000),body,
          headers:{Authorization:"Bearer "+e.STRIPE_KEY,"Idempotency-Key":await hash("marketplace|"+t+"|"+order.id)}
        })
        if(!response.ok)fail(409,"Test checkout unavailable")
        const session=await response.json() as Row
        if(session.livemode!==false||!/^cs_test_[a-zA-Z0-9]+$/.test(session.id)||session.amount_total!==order.total||
          session.currency!=="gbp"||session.client_reference_id!==t||!session.url?.startsWith("https://checkout.stripe.com/"))fail(409,"Checkout verification failed")
        await edit("shop_orders",order,{session:session.id,checkout:session.url,status:"Awaiting test payment"})
        return json({url:session.url})
      }
      if(post && id==="cancel"){
        const order=await need("shop_orders",uuid.parse(data.id))
        if(order.status==="Cancelled")return json(order)
        if(order.status!=="Submitted")fail(409,"Checkout already started")
        return json(await edit("shop_orders",order,{status:"Cancelled"}))
      }
      fail(404,"Unknown shop action")
    }
    if (k === "creators") {
      const actor = await q(
        "SELECT id,name,bio,shop FROM creators WHERE owner=?",
        t,
      ).first<Row>();
      const text = (n: number) => z.string().trim().min(1).max(n);
      const external = (v: unknown, shop = false) => {
        if (!v) return "";
        const u = new URL(z.string().url().max(1000).parse(v));
        const domains = shop
          ? [
              "ko-fi.com",
              "buymeacoffee.com",
              "patreon.com",
              "gumroad.com",
              "shopify.com",
              "etsy.com",
              "myshopify.com",
              "stan.store",
            ]
          : [
              "youtube.com",
              "youtu.be",
              "instagram.com",
              "facebook.com",
              "tiktok.com",
              "x.com",
              "linkedin.com",
              "vimeo.com",
              "twitch.tv",
              "soundcloud.com",
              "threads.net",
              "threads.com",
              "pinterest.com",
              "spotify.com",
            ];
        if (
          u.protocol !== "https:" ||
          u.username ||
          u.password ||
          u.port ||
          !domains.some((x) => u.hostname === x || u.hostname.endsWith("." + x))
        )
          fail(400, "Use an HTTPS link from a listed platform");
        return u.href;
      };
      if (post && id === "profile") {
        const name = text(42).parse(data.name),
          bio = z
            .string()
            .trim()
            .max(180)
            .parse(data.bio ?? ""),
          shop = external(data.shop, true);
        const r = await q(
          "INSERT OR IGNORE INTO creators VALUES(?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET name=excluded.name,bio=excluded.bio,shop=excluded.shop",
          uid(),
          t,
          name,
          bio,
          shop,
          now,
        ).run();
        if (!r.meta.changes) fail(409, "Choose another creator name");
        return json(true);
      }
      if(id==="activity"){
        if(!get||a)fail(405,"Read-only activity")
        // Current public contributions scoped to the authenticated owner, including day one.
        const counts=actor?await q(
          `SELECT
           (SELECT count(*) FROM posts WHERE creator=?) AS published,
           (SELECT count(*) FROM wall_shares s JOIN posts p ON s.post=p.id WHERE s.wall=? AND s.wall<>p.creator) AS shares,
           (SELECT count(DISTINCT p.creator) FROM helpful_replies h JOIN comments c ON c.id=h.reply JOIN posts p ON p.id=c.post WHERE c.creator=? AND c.creator<>p.creator) AS helpful,
           (SELECT count(*) FROM (
             SELECT c.creator FROM comments c JOIN posts p ON p.id=c.post WHERE p.creator=? AND c.creator<>p.creator
             UNION SELECT s.wall FROM wall_shares s JOIN posts p ON p.id=s.post WHERE p.creator=? AND s.wall<>p.creator
           )) AS engaged`,actor.id,actor.id,actor.id,actor.id,actor.id
        ).first<Row>():{published:0,shares:0,helpful:0,engaged:0}
        return json({counts,minimumFollowers:0,cashEnabled:false})
      }
      if (!actor) {
        if (get) return json({ profile: null });
        fail(403, "Join the creator community first");
      }
      const me = actor!.id;
      if (id === "recognition") {
        if (!get || a) fail(405, "Read-only summary");
        const periods = url.searchParams.getAll("days");
        if (periods.length > 1 || (periods.length && !["7","30","90"].includes(periods[0])))
          fail(400, "Choose 7, 30 or 90 days");
        const days = Number(periods[0] ?? 30);
        // Current marks only. Never accept a recipient, point count or timestamp from a client.
        const counts = await q(
          `SELECT count(*) AS replies, count(DISTINCT p.id) AS posts,
           count(DISTINCT p.creator) AS authors
           FROM helpful_replies h JOIN comments m ON h.reply=m.id
           JOIN posts p ON p.id=m.post JOIN creators c ON c.id=p.creator
           WHERE m.creator=? AND p.creator<>m.creator AND h.marked>? AND h.marked<=?`,
          me, now-days*86400000, now
        ).first<Row>();
        return json({days,asOf:now,replies:counts!.replies,posts:counts!.posts,authors:counts!.authors});
      }
      await q("CREATE TABLE IF NOT EXISTS friendships (lo TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE, hi TEXT NOT NULL REFERENCES creators(id) ON DELETE CASCADE, sender TEXT NOT NULL, accepted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(lo,hi))").run();
      await q("CREATE TABLE IF NOT EXISTS private_chat(id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER DEFAULT 0)").run();
      await q("CREATE TABLE IF NOT EXISTS saved_posts(owner TEXT, post TEXT REFERENCES posts(id) ON DELETE CASCADE, PRIMARY KEY(owner,post))").run();
      await q("CREATE TABLE IF NOT EXISTS calls(id TEXT PRIMARY KEY,host TEXT,guest TEXT,mode TEXT,offer TEXT,answer TEXT,expires INTEGER)").run()
      if(get&&id==="alerts"){
        return json(await q(`SELECT
          (SELECT count(*) FROM private_chat m JOIN friendships f ON f.lo=min(m.sender,m.recipient) AND f.hi=max(m.sender,m.recipient) WHERE m.recipient=? AND m.seen=0 AND f.accepted=1) AS messages,
          (SELECT count(*) FROM friendships WHERE (lo=? OR hi=?) AND sender<>? AND accepted=0) AS requests,
          (SELECT count(*) FROM calls WHERE guest=? AND answer IS NULL AND expires>?) AS calls`,me,me,me,me,me,now).first())
      }
      if(post && id==="calls"){
        await q("DELETE FROM calls WHERE expires<=?",now).run()
        await q("CREATE TABLE IF NOT EXISTS live_seats(call_id TEXT PRIMARY KEY, state TEXT NOT NULL, until_ms INTEGER NOT NULL)").run()
        await q("DELETE FROM live_seats WHERE call_id NOT IN (SELECT id FROM calls)").run()
        await q("UPDATE live_seats SET state='closed' WHERE state IN ('requested','approved') AND until_ms<=?",now).run()
        if(data.action==="list"){
          const rows=await q("SELECT id,host,mode FROM calls WHERE guest=? AND answer IS NULL AND expires>?",me,now).all()
          return json(rows.results)
        }
        if(data.action==="invite"){
          const peer=uuid.parse(data.peer),[lo,hi]=[me,peer].sort()
          const mode=z.enum(["audio","video","broadcast"]).parse(data.mode)
          if(!await q("SELECT lo FROM friendships WHERE lo=? AND hi=? AND accepted=1",lo,hi).first())fail(403,"Choose a current friend")
          if(await q("SELECT id FROM calls WHERE host=? AND guest=?",me,peer).first())fail(409,"Invitation already open")
          if(await q("SELECT id FROM calls WHERE host=? AND guest=?",peer,me).first())fail(409,"Incoming call pending")
          if(mode==="broadcast"){
            const count=await q("SELECT count(*) AS n FROM calls WHERE host=? AND mode='broadcast'",me).first<Row>()
            if(Number(count?.n)>=3)fail(409,"This private broadcast is full")
          }
          const key=uid()
          await q("INSERT INTO calls VALUES(?,?,?,?,?,NULL,?)",key,me,peer,mode,z.string().min(1).max(9500).parse(data.offer),now+90000).run()
          if(mode==="broadcast"&&data.allowGuest===true)await q("INSERT INTO live_seats VALUES(?,'watching',0)",key).run()
          if(e.push){
            const owner=await q("SELECT owner FROM creators WHERE id=?",peer).first<string>("owner")
            if(owner)e.push.event(owner,"call")
          }
          return json({id:key})
        }
        const key=uuid.parse(data.id)
        const c=await q("SELECT * FROM calls WHERE id=? AND (host=? OR guest=?)",key,me,me).first<Row>()||fail(404,"Call ended")
        if(data.action==="leave"){
          await q("DELETE FROM calls WHERE id=?",key).run()
          return json(true)
        }
        const [lo,hi]=[c.host,c.guest].sort()
        if(!await q("SELECT lo FROM friendships WHERE lo=? AND hi=? AND accepted=1",lo,hi).first())fail(403,"Friendship ended")
        if(data.action==="answer" && me===c.guest && !c.answer){
          const updated=await q("UPDATE calls SET answer=?,expires=? WHERE id=? AND answer IS NULL AND expires>?",z.string().min(1).max(9500).parse(data.answer),now+1800000,key,now).run()
          if(!updated.meta.changes)fail(409,"Invitation no longer available")
          return json(true)
        }
        const seat=c.mode==="broadcast"?await q("SELECT state FROM live_seats WHERE call_id=?",key).first<Row>():null
        if(data.action==="check")return json({mode:c.mode,offer:c.offer,answer:c.answer,stage:seat?.state})
        if(seat&&c.answer){
          const guest=me===c.guest
          const state=seat.state
          let next=""
          if(guest&&data.action==="request"&&state==="watching")next="requested"
          if(!guest&&data.action==="approve"&&state==="requested"){
            if(await q("SELECT call_id FROM live_seats JOIN calls ON calls.id=call_id WHERE host=? AND state IN ('approved','live')",me).first())fail(409,"Another guest has the floor")
            next="approved"
          }
          if(guest&&data.action==="publish"&&state==="approved")next="live"
          if(data.action==="dismiss"&&["requested","approved","live"].includes(state))next="closed"
          if(next){
            const updated=await q("UPDATE live_seats SET state=?,until_ms=? WHERE call_id=? AND state=?",next,now+90000,key,state).run()
            if(!updated.meta.changes)fail(409,"Guest status changed")
            return json({stage:next})
          }
        }
        fail(409,"Call action unavailable")
      }
      if(post && id==="bookmark"){
        const pid=uuid.parse(data.post);
        if(!await q("SELECT id FROM posts WHERE id=?",pid).first())fail(404,"Post unavailable");
        await q(z.boolean().parse(data.save)?"INSERT OR IGNORE INTO saved_posts VALUES(?,?)":"DELETE FROM saved_posts WHERE owner=? AND post=?",me,pid).run();
        return json(true)
      }
      if(post && id==="chat"){
        const peer=uuid.parse(data.peer),[lo,hi]=[me,peer].sort()
        if(!await q("SELECT lo FROM friendships WHERE lo=? AND hi=? AND accepted=1",lo,hi).first())fail(403,"Only accepted friends can exchange messages")
        if(data.body!==undefined)await q("INSERT OR IGNORE INTO private_chat VALUES(?,?,?,?,?,0)",uuid.parse(data.token),me,peer,text(600).parse(data.body),now).run()
        await q("UPDATE private_chat SET seen=1 WHERE recipient=? AND sender=?",me,peer).run()
        const thread=await q("SELECT id,sender,body,created FROM private_chat WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?) ORDER BY created DESC,rowid DESC LIMIT 50",me,peer,peer,me).all()
        return json(thread.results.reverse())
      }
      if (post && id === "friends") {
        const peer = uuid.parse(data.peer);
        if (peer === me || !(await q("SELECT id FROM creators WHERE id=?",peer).first()))
          fail(400,"Choose another member");
        const [lo,hi] = [me,peer].sort();
        const action = z.enum(["send","accept","decline","cancel","remove"]).parse(data.action);
        const statement = action === "send"
          ? q("INSERT OR IGNORE INTO friendships(lo,hi,sender) VALUES(?,?,?)",lo,hi,me)
          : action === "accept"
          ? q("UPDATE friendships SET accepted=1 WHERE lo=? AND hi=? AND sender=? AND accepted=0",lo,hi,peer)
          : action === "remove"
          ? q("DELETE FROM friendships WHERE lo=? AND hi=? AND accepted=1",lo,hi)
          : q("DELETE FROM friendships WHERE lo=? AND hi=? AND accepted=0 AND sender=?",lo,hi,action==="cancel"?me:peer);
        if (!(await statement.run()).meta.changes) fail(409,"Friend request changed. Refresh and try again.");
        if(action==="remove")await q("DELETE FROM calls WHERE (host=? AND guest=?) OR (host=? AND guest=?)",me,peer,peer,me).run()
        return json(true);
      }
      const enrolled = !!(await q(
        "SELECT creator FROM partners WHERE creator=?",
        me,
      ).first());
      await q("CREATE TABLE IF NOT EXISTS ad_orders(id TEXT PRIMARY KEY, owner TEXT NOT NULL, method TEXT NOT NULL, budget INTEGER NOT NULL, brand TEXT NOT NULL, copy TEXT NOT NULL, expires INTEGER NOT NULL, state TEXT NOT NULL, session TEXT UNIQUE)").run();
      const pennies = z.number().int().min(50).max(10000);
      if (id === "studio" && post) {
        if (a === "join") {
          await q("INSERT OR IGNORE INTO partners VALUES(?,?)", me, now).run();
          return json(true);
        }
        if(a==="quote"){
          const key=uuid.parse(data.token);
          const method=z.enum(["earnings","crypto","stripe","demo"]).parse(data.method);
          const budget=pennies.multipleOf(5).parse(data.budget);
          const brand=text(50).parse(data.brand),copy=text(180).parse(data.copy);
          const expires=now+600000;
          if(method==="stripe" && !e.STRIPE_KEY?.startsWith("sk_test_")) fail(409,"Stripe test mode is not configured");
          await q("INSERT OR IGNORE INTO ad_orders VALUES(?,?,?,?,?,?,?,'pending',NULL)",key,me,method,budget,brand,copy,expires).run();
          const order=await q("SELECT * FROM ad_orders WHERE id=? AND owner=?",key,me).first<Row>();
          if(!order || order.method!==method || order.budget!==budget || order.brand!==brand || order.copy!==copy) fail(409,"Create a fresh quote");
          return json({...order,units:method==="crypto"?budget*12500:null});
        }
        if(a==="confirm" || a==="close"){
          const key=uuid.parse(data.id);
          const o=(await q("SELECT * FROM ad_orders WHERE id=? AND owner=?",key,me).first<Row>()) || fail(404,"Order missing");
          if(a==="close"){
            if(o.state==="closed")return json({state:"closed"});
            if(o.state!=="active")fail(409,"No active campaign");
            const remaining=o.budget-Number((await q("SELECT coalesce(sum(gross),0) AS spent FROM sandbox_ledger WHERE campaign=?",key).first())?.spent);
            const updates=[q("UPDATE campaigns SET active=0 WHERE id=? AND sponsor=?",key,me),q("UPDATE ad_orders SET state='closed' WHERE id=?",key)];
            if(o.method==="earnings" && remaining>0)updates.push(q("INSERT INTO sandbox_ledger VALUES(?,?,?,'release','','',0,?,?)","release-"+key,me,me,remaining,now));
            await e.DB.batch(updates);
            return json({state:"closed",released:o.method==="earnings"?remaining:0});
          }
          if(o.state!=="pending")return json({state:o.state,id:key});
          const finish=async(state:string)=>{
            await q("UPDATE ad_orders SET state=? WHERE id=?",state,key).run();
            return json({state});
          };
          if(o.expires<=now && !o.session)return finish("expired");
          if(o.method==="crypto"){
            const outcome=z.enum(["paid","partial","failed","pending"]).parse(data.simulate);
            if(outcome==="pending")return json({state:"pending"});
            if(outcome!=="paid" || data.units!==o.budget*12500)return finish(outcome==="failed"?"failed":"partial");
          }
          if(o.method==="stripe"){
            if(!e.STRIPE_KEY?.startsWith("sk_test_"))fail(409,"Stripe test credentials missing");
            const headers={Authorization:"Bearer "+e.STRIPE_KEY};
            const endpoint="https://api.stripe.com/v1/checkout/sessions";
            if(!o.session){
              const back=url.origin+"/trust/creators?view=advertise";
              const res=await fetch(endpoint,{method:"POST",headers:{...headers,"Idempotency-Key":"ads-"+key},body:new URLSearchParams({
                mode:"payment",client_reference_id:key,"line_items[0][price_data][currency]":"gbp","line_items[0][price_data][unit_amount]":String(o.budget),
                "line_items[0][price_data][product_data][name]":"Kinseso test campaign","line_items[0][quantity]":"1",success_url:back+"&receipt="+key,cancel_url:back
              }),signal:AbortSignal.timeout(5000)});
              if(!res.ok)fail(409,"Stripe test checkout unavailable");
              const receipt=await res.json();
              if(receipt.livemode!==false || !/^cs_test_/.test(receipt.id) || !receipt.url?.startsWith("https://checkout.stripe.com/"))fail(409,"Invalid test checkout");
              await q("UPDATE ad_orders SET session=? WHERE id=?",receipt.id,key).run();
              return json({url:receipt.url});
            }
            const response=await fetch(endpoint+"/"+encodeURIComponent(o.session),{headers,signal:AbortSignal.timeout(5000)});
            if(!response.ok)fail(409,"Could not verify test payment");
            const check=await response.json();
            if(check.livemode!==false || check.id!==o.session || check.client_reference_id!==key || check.currency!=="gbp" || check.amount_total!==o.budget || check.mode!=="payment")fail(409,"Test receipt mismatch");
            if(check.status==="expired")return finish("expired");
            if(check.payment_status!=="paid" || check.status!=="complete")return json({state:"pending",url:check.url?.startsWith("https://checkout.stripe.com/")?check.url:undefined});
          }
          const batch=[q("INSERT INTO campaigns VALUES(?,?,?,?,?,1,?)",key,me,o.brand,o.copy,o.budget,now),q("UPDATE ad_orders SET state='active' WHERE id=?",key)];
          if(o.method==="earnings"){
            const balance=await q("SELECT coalesce(sum(net),0) AS total FROM sandbox_ledger WHERE recipient=?",me).first<Row>();
            if(!enrolled || Number(balance?.total)<o.budget)fail(409,"Insufficient available test earnings");
            batch.push(q("INSERT INTO sandbox_ledger VALUES(?,?,?,'reserve','','',0,?,?)","reserve-"+key,me,me,-o.budget,now));
          }
          await e.DB.batch(batch);
          return json({id:key,state:"active"});
        }
        if (a === "campaign") {
          const campaign = uid();
          await q(
            "INSERT INTO campaigns VALUES(?,?,?,?,?,1,?)",
            campaign,
            me,
            text(50).parse(data.brand),
            text(180).parse(data.copy),
            pennies.parse(data.budget),
            now,
          ).run();
          return json({ id: campaign });
        }
        if (a === "toggle") {
          const result = await q(
            "UPDATE campaigns SET active=? WHERE id=? AND sponsor=? AND id NOT IN (SELECT id FROM ad_orders WHERE state='closed')",
            z.boolean().parse(data.active) ? 1 : 0,
            uuid.parse(data.id),
            me,
          ).run();
          if (!result.meta.changes) fail(404, "Campaign unavailable");
          return json(true);
        }
        if (a === "payout" && enrolled) {
          const result = await q(
            `INSERT INTO sandbox_ledger SELECT ?,?,?,'request','','',0,-sum(net),? FROM sandbox_ledger WHERE recipient=? HAVING sum(net)>0`,
            uid(),
            me,
            me,
            now,
            me,
          ).run();
          if (!result.meta.changes) fail(409, "No test earnings available");
          return json({ status: "Simulation only" });
        }
        fail(403, "Unsupported studio action");
      }
      if (get && !id) {
        const wallId = url.searchParams.get("wall");
        const wall = wallId
          ? (await q(
              "SELECT id,name,bio FROM creators WHERE id=?",
              uuid.parse(wallId),
            ).first<Row>()) || fail(404, "Member wall unavailable")
          : null;
        const directory = await q(
          "SELECT c.id,c.name,(SELECT count(*) FROM wall_shares WHERE wall=c.id) AS shares FROM creators c WHERE c.id<>? ORDER BY joined DESC LIMIT 100",
          me,
        ).all();
        const items = await q(
          `SELECT p.*,EXISTS(SELECT 1 FROM helpful_replies h JOIN comments m ON m.id=h.reply WHERE m.creator=? AND m.post=p.id) AS recognised,r.byline,r.receipt,w.shared,EXISTS(SELECT 1 FROM wall_shares WHERE post=p.id AND wall=?) AS onWall,(SELECT count(*) FROM wall_shares WHERE post=p.id) AS shares, c.name,c.shop,c.bio,EXISTS(SELECT 1 FROM partners WHERE creator=p.creator) AS monetised,coalesce(o.price,0) AS price,coalesce(o.ads,0) AS ads,CASE WHEN p.creator=? OR EXISTS(SELECT 1 FROM sandbox_ledger WHERE payer=? AND post=p.id AND kind='unlock') THEN o.premium ELSE NULL END AS premium,(SELECT count(*) FROM reactions WHERE post=p.id AND kind='like') AS likes,(SELECT count(*) FROM comments WHERE post=p.id) AS replies,EXISTS(SELECT 1 FROM reactions WHERE post=p.id AND creator=? AND kind='like') AS liked,EXISTS(SELECT 1 FROM follows WHERE target=p.creator AND creator=?) AS following FROM posts p JOIN creators c ON c.id=p.creator LEFT JOIN offers o ON o.post=p.id LEFT JOIN credits r ON r.post=p.id LEFT JOIN wall_shares w ON w.post=p.id AND w.wall=? WHERE ? IS NULL OR p.creator=? OR w.shared IS NOT NULL ORDER BY coalesce(w.shared,p.created) DESC LIMIT 100`,
          me,
          me,
          me,
          me,
          me,
          me,
          wallId,
          wallId,
          wallId,
        ).all();
        const stats = await q(
          `SELECT (SELECT count(*) FROM wall_shares WHERE wall=?) AS sharedByMe,(SELECT count(*) FROM wall_shares s JOIN posts original ON original.id=s.post WHERE original.creator=?) AS shares,(SELECT count(*) FROM follows WHERE target=?) AS followers, count(distinct p.id) AS published,sum(CASE WHEN r.kind='like' THEN 1 ELSE 0 END) AS likes,count(distinct CASE WHEN r.kind='click' THEN r.creator END) AS visitors FROM posts p LEFT JOIN reactions r ON r.post=p.id WHERE p.creator=?`,
          me,
          me,
          me,
          me,
        ).first();
        const totals = await q(
          `SELECT kind,sum(net) AS net,sum(gross) AS gross,count(*) AS n FROM sandbox_ledger WHERE recipient=? GROUP BY kind`,
          me,
        ).all();
        const history = await q(
          "SELECT kind,net,created,post FROM sandbox_ledger WHERE recipient=? ORDER BY created DESC LIMIT 15",
          me,
        ).all();
        const campaigns = await q(
          `SELECT c.id,c.brand,c.copy,c.budget,c.active,c.sponsor,o.method,o.state,coalesce(sum(l.gross),0) AS spent FROM campaigns c LEFT JOIN ad_orders o ON o.id=c.id LEFT JOIN sandbox_ledger l ON l.campaign=c.id WHERE c.sponsor=? GROUP BY c.id ORDER BY c.created DESC LIMIT 50`,
          me,
        ).all();
        const ad = await q(
          `SELECT c.id,c.brand,c.copy,c.sponsor FROM campaigns c WHERE c.active=1 AND c.sponsor<>? AND c.budget>=5+coalesce((SELECT sum(gross) FROM sandbox_ledger WHERE campaign=c.id),0) ORDER BY random() LIMIT 1`,
          me,
        ).first();
        const friends = await q(
          "SELECT c.id,c.name,f.sender,f.accepted,(SELECT count(*) FROM private_chat m WHERE m.recipient=? AND m.sender=c.id AND m.seen=0) AS unread FROM friendships f JOIN creators c ON c.id=CASE WHEN f.lo=? THEN f.hi ELSE f.lo END WHERE f.lo=? OR f.hi=? ORDER BY f.accepted,c.name",
          me,me,me,me
        ).all();
        return json({
          saved:(await q("SELECT post FROM saved_posts WHERE owner=?",me).all()).results.map((x:any)=>x.post),
          friends: friends.results,
          profile: actor,
          wall,
          directory: directory.results,
          items: items.results,
          stats,
          studio: {
            enrolled,
            history: history.results,
            totals: totals.results,
            campaigns: campaigns.results,
            stripe: !!e.STRIPE_KEY?.startsWith("sk_test_"),
            orders:(await q("SELECT id,method,budget,brand,CASE WHEN expires<? AND session IS NULL AND state='pending' THEN 'expired' ELSE state END AS state,expires FROM ad_orders WHERE owner=? ORDER BY rowid DESC LIMIT 20",now,me).all()).results,
            ad: ad ?? null,
          },
        });
      }
      let dispatch:string|undefined
      if(id==="schedule"){
        if(get){
          const queue=(await list("studio_queue")).sort((x,y)=>x.due-y.due)
          const stats=await q("SELECT count(DISTINCT p.id) posts,count(r.post) likes FROM posts p LEFT JOIN reactions r ON r.post=p.id AND r.kind='like' WHERE p.creator=?",me).first()
          return json({profile:true,queue,stats})
        }
        if(del&&a){
          const result=await q("DELETE FROM records WHERE tenant=? AND kind='studio_queue' AND id=?",t,uuid.parse(a)).run()
          if(!result.meta.changes)fail(404,"Post already handled or unavailable")
          return json({canceled:true})
        }
        if(!post||!e.creativeAccess||!await e.creativeAccess())fail(403,"Active creative subscription required")
        if(!a){
          const entry=z.object({original:z.literal(true),approved:z.literal(true),caption:text(470),due:z.number().int().nonnegative()}).strict().parse(data)
          if(entry.due&&(entry.due<=now||entry.due>now+14*86400000))fail(400,"Choose a time within two weeks")
          const [count]=(await q("SELECT count(*) n FROM records WHERE tenant=? AND kind='studio_queue'",t).all<Row>()).results
          if(count.n>=10)fail(409,"Remove a scheduled post first")
          return json(await add("studio_queue",{caption:"AI-assisted · "+entry.caption,due:entry.due||now,creator:me}))
        }
        if(data.dispatch!==true)fail(400,"Dispatch confirmation missing")
        dispatch=uuid.parse(a)
        const entry=await need("studio_queue",dispatch)
        if(entry.creator!==me||entry.due>now||entry.due+300000<now)fail(409,"Posting time or profile changed. Cancel expired posts.")
        // Never allow the dispatch request to change the approved text or monetise it.
        Object.assign(data,{caption:entry.caption,topic:"Creative Pilot",link:"",price:0,original:true,ads:false})
      }
      if (post && ((id === "posts" && !a)||dispatch)) {
        const pid = uid();
        const price = data.price ? pennies.parse(data.price) : 0;
        const premium = price ? text(6000).parse(data.premium) : "";
        const ads = data.ads === true ? 1 : 0;
        if ((ads || price) && !enrolled)
          fail(403, "Join test monetisation first");
        if (data.original !== true)
          fail(400, "Confirm that you own this original work.");
        const caption = text(1800).parse(data.caption),
          link = external(data.link);
        const raw = keys(caption, premium, link);
        if (!raw.length || raw.length > 12)
          fail(400, "Add original text and use fewer links.");
        const digests = await Promise.all(raw.map((x) => hash(x)));
        const conflict = () =>
          fail(
            409,
            "This content matches an existing post. Share the original to your wall or report an ownership issue.",
          );
        if (
          await q(
            "SELECT post FROM fingerprints WHERE digest IN (" +
              digests.map(() => "?").join(",") +
              ") LIMIT 1",
            ...digests,
          ).first()
        )
          conflict();
        // Pre-update posts remain protected without changing their stored author or date.
        const older = await q(
          "SELECT p.caption,p.link,o.premium FROM posts p LEFT JOIN offers o ON o.post=p.id LEFT JOIN credits c ON c.post=p.id WHERE c.post IS NULL",
        ).all<Row>();
        if (
          older.results.some((x) =>
            keys(x.caption, x.premium || "", x.link).some((v) =>
              raw.includes(v),
            ),
          )
        )
          conflict();
        const receipt = await hash(
          JSON.stringify([pid, me, now, caption, link, premium]),
        );
        try {
          await e.DB.batch([
            q(
              "INSERT INTO posts VALUES(?,?,?,?,?,?)",
              pid,
              me,
              caption,
              link,
              text(30).parse(data.topic),
              now,
            ),
            q("INSERT INTO offers VALUES(?,?,?,?)", pid, price, premium, ads),
            q("INSERT INTO credits VALUES(?,?,?)", pid, actor!.name, receipt),
            ...(dispatch?[q("DELETE FROM records WHERE tenant=? AND kind='studio_queue' AND id=?",t,dispatch),audit("studio.publish",pid)]:[]),
            ...digests.map((d) =>
              q("INSERT INTO fingerprints VALUES(?,?)", d, pid),
            ),
          ]);
        } catch (err) {
          if (String(err).includes("fingerprints.digest")) conflict();
          throw err;
        }
        return json({ id: pid });
      }
      if (id === "posts") {
        const pid = uuid.parse(a),
          item =
            (await q(
              "SELECT creator FROM posts WHERE id=?",
              pid,
            ).first<Row>()) || fail(404, "Post unavailable");
        if (sub === "wall" && (post || del)) {
          if (item.creator === me)
            fail(409, "Your original is already on your wall");
          if (post)
            await q(
              "INSERT OR IGNORE INTO wall_shares VALUES(?,?,?)",
              me,
              pid,
              now,
            ).run();
          else
            await q(
              "DELETE FROM wall_shares WHERE wall=? AND post=?",
              me,
              pid,
            ).run();
          return json({ post: pid, wall: me, original: item.creator });
        }
        if (sub === "copyright" && post) {
          await q(
            "INSERT INTO rights_reports VALUES(?,?,?,?) ON CONFLICT(post,reporter) DO UPDATE SET details=excluded.details,created=excluded.created",
            pid,
            me,
            text(1000).parse(data.details),
            now,
          ).run();
          return json({ recorded: true });
        }
        if (sub === "helpful" && (post || del)) {
          if (me !== item.creator)
            fail(403, "Only the original author can recognise replies");
          const reply = uuid.parse(
            post ? data.reply : url.searchParams.get("reply"),
          );
          const comment = await q(
            "SELECT creator FROM comments WHERE id=? AND post=?",
            reply,
            pid,
          ).first<Row>();
          if (!comment || comment.creator === me)
            fail(400, "Select another member’s reply");
          await (
            post
              ? q(
                  "INSERT OR IGNORE INTO helpful_replies VALUES(?,?)",
                  reply,
                  now,
                )
              : q("DELETE FROM helpful_replies WHERE reply=?", reply)
          ).run();
          return json(true);
        }
        // Each event is created once. A rejected purchase or read leaves no matching
        // event ID, so the rest of this atomic D1 batch writes nothing.
        const settle = async (event: string, source: D1PreparedStatement) => {
          const eligible = `eligible AS (
            SELECT DISTINCT 'share' AS role,w.wall AS person FROM wall_shares w JOIN partners p ON p.creator=w.wall JOIN sale s ON s.post=w.post
            WHERE w.wall NOT IN (s.payer,s.recipient,s.sponsor)
            UNION
            SELECT DISTINCT 'engage',m.creator FROM comments m JOIN helpful_replies h ON h.reply=m.id JOIN partners p ON p.creator=m.creator JOIN sale s ON s.post=m.post
            WHERE m.creator NOT IN (s.payer,s.recipient,s.sponsor)
          )`;
          const sale = `sale AS (SELECT l.*,coalesce(c.sponsor,'') AS sponsor FROM sandbox_ledger l LEFT JOIN campaigns c ON c.id=l.campaign WHERE l.id=?)`;
          // Rotate fractional pennies across four 5p reads so 20p pays 10/5/3/2.
          const split = q(
            `INSERT INTO reward_events
            WITH ${sale},${eligible},
            step AS (SELECT count(*)%4 AS idx FROM reward_events r JOIN sandbox_ledger l ON r.event=l.id JOIN sale s ON s.post=r.post WHERE l.kind='ad'),
            amounts AS (SELECT id,post,gross,
              CASE WHEN kind='ad' THEN CASE idx WHEN 2 THEN 0 ELSE 1 END ELSE (gross*15+50)/100 END AS author,
              CASE WHEN kind='ad' THEN idx IN(1,3) ELSE (gross*10+50)/100 END AS fee,
              CASE WHEN kind='ad' THEN CASE WHEN idx IN(0,2) THEN 3 ELSE 2 END ELSE gross/2 END AS base,
              EXISTS(SELECT 1 FROM eligible WHERE role='share') AS a,
              EXISTS(SELECT 1 FROM eligible WHERE role='engage') AS b
              FROM sale CROSS JOIN step),
            pools AS (SELECT *,gross-author-fee AS pool FROM amounts)
            SELECT id,post,CASE WHEN a=0 THEN 0 WHEN b=0 THEN pool ELSE base END,
            CASE WHEN b=0 THEN 0 WHEN a=0 THEN pool ELSE pool-base END,author,fee,CASE WHEN a+b=0 THEN pool ELSE 0 END FROM pools`,
            event,
          );
          const distribute = q(
            `INSERT INTO sandbox_ledger
            WITH ${sale},${eligible},ranked AS (
            SELECT role,person,row_number() OVER(PARTITION BY role ORDER BY random()) AS pos,count(*) OVER(PARTITION BY role) AS n FROM eligible),
            portions AS (SELECT ranked.*,sale.id,sale.payer,sale.post,sale.created,CASE role WHEN 'share' THEN sharing ELSE discussion END AS amount
            FROM ranked CROSS JOIN sale JOIN reward_events r ON r.event=sale.id),
            awards AS (SELECT *,amount/n+(pos<=amount%n) AS credit FROM portions)
            SELECT id||':'||role||':'||person,person,payer,role,post,'',0,credit,created FROM awards WHERE credit>0`,
            event,
          );
          const results = await e.DB.batch([
            source,
            split,
            q(
              "UPDATE sandbox_ledger SET net=(SELECT author FROM reward_events WHERE event=?) WHERE id=?",
              event,
              event,
            ),
            distribute,
          ]);
          return json({ credited: !!results[0].meta.changes });
        };
        if (post && ["tip", "unlock", "start", "read"].includes(sub)) {
          if (item.creator === me) fail(403, "Self payments are unavailable");
          if (
            !(await q(
              "SELECT creator FROM partners WHERE creator=?",
              item.creator,
            ).first())
          )
            fail(403, "Creator not enrolled");
          const offer = await q(
            "SELECT price,ads FROM offers WHERE post=?",
            pid,
          ).first<Row>();
          if (sub === "start" || sub === "read") {
            if (!offer?.ads) fail(403, "Ads disabled for this post");
            const campaign = uuid.parse(data.campaign);
            const active = await q(
              "SELECT id FROM campaigns WHERE id=? AND active=1 AND sponsor NOT IN (?,?)",
              campaign,
              me,
              item.creator,
            ).first();
            if (!active) fail(403, "Ad unavailable");
            if (sub === "start") {
              await q(
                "INSERT INTO impressions VALUES(?,?,?,?) ON CONFLICT(campaign,viewer,post) DO UPDATE SET started=excluded.started",
                campaign,
                me,
                pid,
                now,
              ).run();
              return json(true);
            }
            const event = uid();
            return settle(
              event,
              q(
                `INSERT OR IGNORE INTO sandbox_ledger SELECT ?,?,?,'ad',?,c.id,5,0,? FROM campaigns c JOIN impressions i ON i.campaign=c.id WHERE c.active=1 AND c.id=? AND i.viewer=? AND i.post=? AND i.started BETWEEN ? AND ? AND c.budget>=5+coalesce((SELECT sum(gross) FROM sandbox_ledger WHERE campaign=c.id),0)`,
                event,
                item.creator,
                me,
                pid,
                now,
                campaign,
                me,
                pid,
                now - 60000,
                now - 8000,
              ),
            );
          }
          if (sub === "unlock") {
            if (!offer?.price) fail(400, "No paid content");
            const event = uid();
            return settle(
              event,
              q(
                "INSERT OR IGNORE INTO sandbox_ledger VALUES(?,?,?,'unlock',?,'',?,0,?)",
                event,
                item.creator,
                me,
                pid,
                offer!.price,
                now,
              ),
            );
          }
          const amount =
            sub === "tip" ? pennies.parse(data.amount) : offer?.price;
          if (!amount) fail(400, "No paid content");
          const payment = sub === "tip" ? uuid.parse(data.token) : uid();
          const result = await q(
            "INSERT OR IGNORE INTO sandbox_ledger VALUES(?,?,?,?,?,?,?,?,?)",
            payment,
            item.creator,
            me,
            sub,
            pid,
            "",
            amount,
            Math.floor(amount * 0.8),
            now,
          ).run();
          return json({ credited: !!result.meta.changes });
        }
        if (del && !sub) {
          if (item.creator !== me)
            fail(403, "Only the author can remove this post");
          await q("DELETE FROM posts WHERE id=? AND creator=?", pid, me).run();
          return json(true);
        }
        if (sub === "comments") {
          if (get)
            return json(
              (
                await q(
                  "SELECT m.id,c.name,m.body,m.created,m.creator,EXISTS(SELECT 1 FROM helpful_replies WHERE reply=m.id) AS helpful,pc.name AS responding FROM comments m JOIN creators c ON c.id=m.creator LEFT JOIN reply_parent rp ON rp.reply=m.id LEFT JOIN comments pm ON rp.parent=pm.id LEFT JOIN creators pc ON pm.creator=pc.id WHERE m.post=? ORDER BY m.created DESC LIMIT 50",
                  pid,
                ).all()
              ).results,
            );
          if (post) {
            const comment = uid();
            const ops = [
              q(
                "INSERT INTO comments VALUES(?,?,?,?,?)",
                comment,
                pid,
                me,
                text(500).parse(data.body),
                now,
              ),
            ];
            if (data.parent) {
              if (
                !(await q(
                  "SELECT id FROM comments WHERE post=? AND id=?",
                  pid,
                  uuid.parse(data.parent),
                ).first())
              )
                fail(404, "Reply unavailable");
              ops.push(
                q("INSERT INTO reply_parent VALUES(?,?)", comment, data.parent),
              );
            }
            await e.DB.batch(ops);
            return json(true);
          }
        }
        if ((post || del) && sub === "follow" && me !== item.creator) {
          await q(
            post
              ? "INSERT OR IGNORE INTO follows VALUES(?,?)"
              : "DELETE FROM follows WHERE creator=? AND target=?",
            me,
            item.creator,
          ).run();
          return json(true);
        }
        if ((post || del) && ["like", "report", "click"].includes(sub)) {
          if (me === item.creator) fail(400, "Choose another creator’s post");
          await q(
            post
              ? "INSERT OR IGNORE INTO reactions VALUES(?,?,?)"
              : "DELETE FROM reactions WHERE creator=? AND post=? AND kind=?",
            me,
            pid,
            sub,
          ).run();
          return json(true);
        }
      }
      return json("Unknown community action", 404);
    }
    if (k === "contact" && post)
      return json(
        await add(
          "enquiries",
          z.object({ email: str.email(), message: str }).parse(data),
        ),
      );
    if (k === "admin") {
      if (!e.ADMIN_ID || t !== e.ADMIN_ID) fail(403, "Administrator only");
      if(id==="recognition"){
        if(!get||a)fail(405,"Read-only review")
        const counts=await q(`WITH pairs AS (
          SELECT p.creator AS giver,m.creator AS recipient,count(*) AS n
          FROM helpful_replies h JOIN comments m ON m.id=h.reply JOIN posts p ON p.id=m.post
          JOIN creators c ON c.id=p.creator JOIN creators r ON r.id=m.creator
          WHERE p.creator<>m.creator AND h.marked>? AND h.marked<=?
          GROUP BY p.creator,m.creator
        ) SELECT coalesce(sum(x.n),0) AS marks,count(*) AS pairs,
          count(CASE WHEN x.n>=5 THEN 1 END) AS clustered,
          count(CASE WHEN x.giver<x.recipient AND y.n IS NOT NULL THEN 1 END) AS mutual
          FROM pairs x LEFT JOIN pairs y ON x.giver=y.recipient AND y.recipient=x.giver`,
          now-30*86400000,now).first<Row>()
        return json({...counts,asOf:now})
      }
      if(id==="operations"&&(get||post)){
        const refund=post&&data.action==="refundReview"
        const review=await localJobs(q,e,t,"review",post&&!refund?data:{},url.origin)
        if(refund)await localJobs(q,e,t,"refundReview",data,url.origin)
        const refunds=await refundQueue(q,t)
        const counts=(await q("SELECT kind,count(*) AS total FROM records WHERE kind IN ('devices','uploads','enquiries','audit','billing_events','shop_orders','incidents') GROUP BY kind").all<Row>()).results
        const total=(kind:string)=>Number(counts.find(r=>r.kind===kind)?.total||0)
        const community=await q("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('creators','posts')").first<number>("n")
        const social=community===2?await q("SELECT (SELECT count(*) FROM creators) AS Creators,(SELECT count(*) FROM posts) AS Posts").first<Row>():{}
        const metrics={...social,"Marketplace orders":total("shop_orders"),"Local requests":await q("SELECT count(*) AS n FROM local_jobs").first<number>("n"),Incidents:total("incidents"),Devices:total("devices"),"Clip records":total("uploads"),Enquiries:total("enquiries"),"Audit events":total("audit"),"Test billing events":total("billing_events"),"Courier profiles":Array.isArray(review)?review.length:0}
        return json({review,refunds,metrics,capacity:sharedBytes,available:await e.availableBytes?.()})
      }
      return json(
        (
          await q(
            "SELECT kind,count(*) AS total FROM records WHERE kind IN ('devices','enquiries','uploads','billing_events','audit','deletion') GROUP BY kind",
          ).all()
        ).results,
      );
    }
    const alarm = async (d: Row, reason: string) => {
      if (!d.armed || !d.episode || d.revoked) return false;
      const latest = await q(
        "SELECT id FROM records WHERE tenant=? AND kind='uploads' AND json_extract(body,'$.device')=? AND json_extract(body,'$.until')>? AND json_extract(body,'$.status')='Verified' ORDER BY json_extract(body,'$.capture') DESC LIMIT 1",
        t,
        d.id,
        now,
      ).first<string>("id");
      const alert = {
        device: d.id,
        title: reason + " • " + d.label,
        status: "Review",
        clip: latest || undefined,
        lastSeen: d.lastSeen,
        interruption: true,
        source:"Camera heartbeat/connection", confidence:"Observed missing signal only",
        limitation:"Connection loss does not establish theft, impact or an emergency.",
      };
      const result = await e.DB.batch([
        insert("incidents", d.episode, alert),
        insert("notifications", d.episode, {...alert,waitingForSignal:true}),
        q(
          "UPDATE records SET body=json_set(body,'$.until',max(json_extract(body,'$.until'),?),'$.saved',1) WHERE tenant=? AND kind='uploads' AND id=? AND json_extract(body,'$.until')>?",
          now + (e.limits?.days??30) * 86400000,
          t,
          latest || "",
          now,
        ),
        q(
          "UPDATE records SET body=json_set(body,'$.armed',0,'$.status','Interrupted'), revision=revision+1 WHERE tenant=? AND kind='devices' AND id=? AND json_extract(body,'$.episode')=?",
          t,
          d.id,
          d.episode,
        ),
      ]);
      if(result[0].meta.changes)e.push?.event(t,"camera")
      return !!result[0].meta.changes;
    };
    if ((k === "watch" || k === "maintenance") && post) {
      if(e.tick){
        const d=await read("devices",e.tick.device)
        if(t===e.tick.owner&&d?.armed&&d.episode===e.tick.episode&&now-d.lastSeen>30000)
          await alarm(d,"Connection lost")
        return json(true)
      }
      const devices = await list("devices");
      for (const d of devices)
        if (d.armed && now - d.lastSeen > 30000)
          await alarm(d, "Connection lost");
      if (k === "watch") {
        const notifications=await list("notifications")
        if(data.dashboard!==true)return json(notifications)
        // Re-read after alarm() so the camera and alert reflect the same observation.
        const cameras=(await list("devices")).filter(x=>!x.revoked)
          .map(({id,label,status,lastSeen,armed})=>({id,label,status,lastSeen,armed:!!armed}))
        const open=await q("SELECT count(*) AS n FROM records WHERE tenant=? AND kind='incidents' AND json_extract(body,'$.status')='Review'",t).first<number>("n")
        const alerts=e.alerts!==false&&(await read("settings","me"))?.alerts!==false
        // The notification is a snapshot. Resolve the current review state and
        // main clip from the owner's case. Keep notes, tickets and bytes private.
        const interruptions=alerts?(await q(`
          SELECT n.id, n.created, json_extract(n.body,'$.title') AS title,
            json_extract(n.body,'$.lastSeen') AS lastSeen, json_extract(n.body,'$.device') AS device,
            json_extract(i.body,'$.status') AS status,
            json_extract(i.body,'$.clip') IS NOT NULL AS attached,
            json_extract(u.body,'$.status') AS clipStatus,
            json_extract(u.body,'$.capture') AS capture, json_extract(u.body,'$.until') AS until
          FROM records n
          JOIN records i ON i.tenant=n.tenant AND i.kind='incidents' AND i.id=n.id
          LEFT JOIN records u ON u.tenant=i.tenant AND u.kind='uploads' AND u.id=json_extract(i.body,'$.clip')
          WHERE n.tenant=? AND n.kind='notifications' AND json_extract(n.body,'$.interruption')=1
          ORDER BY n.created DESC,n.id DESC LIMIT 20`,t).all<Row>()).results:[]
        // Inspect deadline metadata for all linked cases, including supporting
        // clips outside the latest uploads. No recording bytes or notes here.
        const deadlines=alerts?(await q(`
          WITH cases AS (
            SELECT id,created,json_extract(body,'$.clip') AS main,json_extract(body,'$.context') AS supporting
            FROM records WHERE tenant=? AND kind='incidents' AND json_extract(body,'$.clip') IS NOT NULL
          ), links AS (
            SELECT id,created,main AS clip FROM cases
            UNION ALL
            SELECT c.id,c.created,json_extract(j.value,'$.id') FROM cases c,json_each(c.supporting) j
          ), dates AS (
            SELECT l.id,l.created,CASE WHEN json_extract(u.body,'$.status')='Verified'
              AND json_extract(u.body,'$.until') BETWEEN ? AND 8640000000000000
              THEN json_extract(u.body,'$.until') END AS expiry
            FROM links l LEFT JOIN records u ON u.tenant=? AND u.kind='uploads' AND u.id=l.clip
          ), problems AS (
            SELECT id,created,count(*) AS total,count(*)-count(expiry) AS missing,
              sum(CASE WHEN expiry<=? THEN 1 ELSE 0 END) AS due,min(expiry) AS next
            FROM dates GROUP BY id,created
          )
          SELECT * FROM problems WHERE missing>0 OR due>0
          ORDER BY (due>0) DESC,next ASC,created DESC,id LIMIT 51`,t,now+1,t,now+warningPeriod).all<Row>()).results:[]
        return json({deadlines:deadlines.slice(0,50),moreDeadlines:deadlines.length>50,notifications:alerts?notifications:[],checked:now,cameras,alerts,open:open??0,
          interruptions:interruptions.map(({attached,clipStatus,capture,until,...item})=>{
            // SQLite's json_set can encode extended dates as floating point
            // numbers. Validate the millisecond value after decoding.
            const clipState=!attached?"none":clipStatus!=="Verified"||!Number.isSafeInteger(until)||
              until>8640000000000000?"unavailable":until<=now?"expired":"listed"
            return {...item,clipState,until:clipState==="listed"?until:null,
              capture:clipState==="listed"&&Number.isFinite(capture)&&capture>0?capture:null}
          })})
      }
    }
    if (k === "maintenance" && post) {
      const expired = await q(
        "SELECT id FROM records WHERE tenant=? AND kind='uploads' AND (json_extract(body,'$.until')<=? OR (json_extract(body,'$.status')='Pending' AND json_extract(body,'$.expires')<=?) OR json_extract(body,'$.status')='Deleted') LIMIT 15",
        t,
        now,
        now,
      ).all<Row>();
      for (const { id: i } of expired.results) {
        const record=await need("uploads",i)
        if(record.status==="Pending"&&record.expires<=now)await securityAlert("upload-expired",i)
        await removeParts(e.BUCKET,stored(record));
        await e.DB.batch([
          q(
            "DELETE FROM records WHERE tenant=? AND kind IN ('uploads','jobs') AND id=?",
            t,
            i,
          ),
          audit("purged", i),
        ]);
      }
      await q(
        "DELETE FROM records WHERE tenant=? AND kind IN ('shares','playback') AND json_extract(body,'$.expires')<=?",
        t,
        now,
      ).run();
      return json({ purged: expired.results.length });
    }
    const reserved=async()=>Number(await q(
      "SELECT coalesce(sum(json_extract(body,'$.bytes')),0) AS total FROM records WHERE tenant=? AND kind='uploads' AND json_extract(body,'$.status')!='Deleted'",
      t,
    ).first<number>("total"))
    const quota=e.limits
    const capacity=quota?.storageBytes??workspaceBytes
    const cameraCount=async()=>Number(await q(
      "SELECT count(*) AS total FROM records WHERE tenant=? AND kind='devices' AND coalesce(json_extract(body,'$.revoked'),0)=0",t
    ).first<number>("total"))
    async function checkCamera(device:string){
      if(!quota)return
      const allowed=await q("SELECT id FROM records WHERE tenant=? AND kind='devices' AND coalesce(json_extract(body,'$.revoked'),0)=0 ORDER BY created,id LIMIT ?",t,quota.cameras).all<Row>()
      if(!allowed.results.some(x=>x.id===device))fail(403,"Camera allowance exceeded. Review your plan or revoke unused cameras.")
    }
    // Team seats share aggregate reports only. Never switch the authenticated tenant.
    if(k==="team"){
      if(get&&!id){
        const grants=(await q("SELECT id,body FROM records WHERE kind='team' AND json_extract(body,'$.recipient')=?",await hash(t)).all<Row>()).results
        return json({seats:await list("team"),reports:grants.map(g=>({id:g.id,label:JSON.parse(g.body).label}))})
      }
      if(post&&!id){
        if(!quota?.team)fail(403,"Business required")
        const recipient=z.string().regex(/^[a-f0-9]{64}$/).parse(data.recipient)
        if(recipient===await hash(t))fail(400,"Choose another account")
        const seats=await list("team")
        if(seats.length>=quota!.team||seats.some(x=>x.recipient===recipient))fail(409,"Seat unavailable")
        return json(await add("team",{recipient,label:str.parse(data.label)}))
      }
      if(del&&id){
        await q("DELETE FROM records WHERE kind='team' AND id=? AND (tenant=? OR json_extract(body,'$.recipient')=?)",id,t,await hash(t)).run()
        return json({removed:true})
      }
      fail(404,"Unknown team action")
    }
    if (k === "company" && get){
      if(id){
        const owner=await q("SELECT tenant FROM records WHERE kind='team' AND id=? AND json_extract(body,'$.recipient')=?",id,await hash(t)).first<string>("tenant")
        if(!owner||!e.teamSeats) return json("Access unavailable",403)
        const n=await e.teamSeats(owner)
        const seats=(await q("SELECT id FROM records WHERE kind='team' AND tenant=? ORDER BY created,id LIMIT ?",owner,n).all<Row>()).results
        if(!seats.some(s=>s.id===id))fail(403,"Seat unavailable")
        return json(await q("SELECT count(*) AS incidents,sum(CASE WHEN json_extract(body,'$.status')='Confirmed' THEN 1 ELSE 0 END) AS confirmed FROM records WHERE tenant=? AND kind='incidents'",owner).first())
      }
      if(!quota||quota.analytics==="none")fail(403,"Company analytics requires Professional or Business.")
      const result=await q("SELECT count(*) AS incidents,sum(CASE WHEN json_extract(body,'$.status')='Confirmed' THEN 1 ELSE 0 END) AS confirmed FROM records WHERE tenant=? AND kind='incidents'",t).first()
      const trend=quota?.analytics==="advanced"?(await q("SELECT date(created/1000,'unixepoch') AS day,count(*) AS clips,sum(json_extract(body,'$.bytes')) AS bytes FROM records WHERE tenant=? AND kind='uploads' AND json_extract(body,'$.status')='Verified' AND created>=? GROUP BY day ORDER BY day DESC",t,now-30*86400000).all()).results:undefined
      return json({cameras:await cameraCount(),bytes:await reserved(),result,trend})
    }
    // KSEE's first tool registry is intentionally closed: one owned, read-only
    // summary and one user-reviewed incident action. No external/model calls.
    if(k==="assistant"){
      if(url.search||sub||url.pathname.split("/").length>(a?6:id?5:4))
        fail(400,"Unsupported assistant path");
      // Explicit, private workspace entries. These are never interpreted as commands.
      if(id==="workspace"){
        const kind="assistant_workspace"
        if(get&&!a)return json({items:(await list(kind)).map(row=>workspaceView(row as WorkspaceItem)),checked:now})
        if(r.headers.get("origin")!==url.origin)fail(403,"Workspace action requires same-origin confirmation")
        if(post&&a==="save"){
          const input=z.object({token:uuid,kind:z.enum(["note","reminder"]),title:z.string().refine(validWorkspaceTitle),due:z.number().optional()}).strict().parse(data)
          const prior=await read(kind,input.token)
          if(prior){
            if(prior.kind!==input.kind||prior.title!==input.title||prior.due!==input.due)fail(409,"Use a new item reference")
            return json(workspaceView(prior as WorkspaceItem))
          }
          if(input.kind==="note"&&input.due!==undefined||input.kind==="reminder"&&(input.due===undefined||!dueIsValid(input.due,now)))fail(400,"Choose a future reminder within one year")
          // The count and insert occur in one statement to cap the personal workspace.
          const body={kind:input.kind,title:input.title,status:"open",...(input.due!==undefined?{due:input.due}:{})}
          const [saved,logged]=await e.DB.batch([
            q("INSERT INTO records(tenant,kind,id,body,created) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM records WHERE tenant=? AND kind=?)<100",t,kind,input.token,JSON.stringify(body),now,t,kind),
            q("INSERT INTO records(tenant,kind,id,body,created) SELECT ?,'audit',?,?,? WHERE changes()=1",t,uid(),JSON.stringify({action:"assistant.workspace.save",resource:input.token,requestId}),now)
          ])
          if(saved.meta.changes!==1||logged.meta.changes!==1)fail(409,"Workspace full. Remove an item before saving.")
          return json(workspaceView({id:input.token,...body,created:now} as WorkspaceItem))
        }
        if(post&&["complete","forget"].includes(a)){
          const input=z.object({id:uuid}).strict().parse(data), item=await need(kind,input.id)
          if(a==="complete"){
            if(item.kind!=="reminder")fail(400,"Only reminders can be completed")
            if(item.status==="done")return json(workspaceView(item as WorkspaceItem))
            return json(workspaceView(await edit(kind,item,{status:"done"}) as WorkspaceItem))
          }
          const [removed,logged]=await e.DB.batch([
            q("DELETE FROM records WHERE tenant=? AND kind=? AND id=? AND revision=?",t,kind,input.id,item.rev),
            q("INSERT INTO records(tenant,kind,id,body,created) SELECT ?,'audit',?,?,? WHERE changes()=1",t,uid(),JSON.stringify({action:"assistant.workspace.forget",resource:input.id,requestId}),now)
          ])
          if(removed.meta.changes!==1||logged.meta.changes!==1)fail(409,"Item changed. Refresh before continuing.")
          return json({deleted:true})
        }
        fail(404,"Unknown workspace action")
      }
      if(get&&!id){
        const review=Number(await q("SELECT count(*) AS n FROM records WHERE tenant=? AND kind='incidents' AND json_extract(body,'$.status')='Review'",t).first<number>("n"))
        const verified=Number(await q("SELECT count(*) AS n FROM records WHERE tenant=? AND kind='uploads' AND json_extract(body,'$.status')='Verified' AND json_extract(body,'$.until')>?",t,now).first<number>("n"))
        return json({checked:now,usage:await reserved(),workspaceBytes:capacity,cameras:await cameraCount(),review,verified,
          tasks:(await list("assistant_tasks")).slice(0,10).map(task=>taskView(task as Parameters<typeof taskView>[0],now))})
      }
      if(!post||r.headers.get("origin")!==url.origin)fail(403,"Assistant action requires a same-origin confirmation")
      if(id==="plan"&&!a){
        const input=z.object({token:uuid,tool:z.literal("incident-create"),title:z.string().refine(validTitle)}).strict().parse(data)
        const prior=await read("assistant_tasks",input.token)
        if(prior){
          if(prior.title!==input.title||prior.tool!==input.tool)fail(409,"Use a new task reference")
          return json(taskView(prior as Parameters<typeof taskView>[0],now))
        }
        const task=await add("assistant_tasks",{tool:input.tool,title:input.title,status:"pending",expires:now+15*60000,incidentId:uid()},input.token)
        return json(taskView({...task,created:now} as Parameters<typeof taskView>[0],now))
      }
      if(!["confirm","cancel"].includes(a))fail(404,"Unknown assistant action")
      z.object({}).strict().parse(data)
      const taskId=uuid.parse(id),task=await need("assistant_tasks",taskId)
      if(task.tool!=="incident-create")fail(409,"Unsupported task")
      const view=()=>taskView(task as Parameters<typeof taskView>[0],now)
      // A duplicate confirmation returns the original receipt, never a second incident.
      if(task.status==="completed"&&a==="confirm")return json(view())
      if(task.status==="cancelled"&&a==="cancel")return json(view())
      if(view().status!=="pending")fail(409,"Task is no longer awaiting confirmation")
      if(a==="cancel")return json(taskView(await edit("assistant_tasks",task,{status:"cancelled"}) as Parameters<typeof taskView>[0],now))
      const incidentId=uuid.parse(task.incidentId),title=z.string().refine(validTitle).parse(task.title)
      const saved={...task,status:"completed"}
      // All three changes succeed as a batch or the task remains pending. The
      // client cannot supply the target owner, linked evidence, case status or action.
      const [created,changed,logged]=await e.DB.batch([
        q("INSERT INTO records(tenant,kind,id,body,created) SELECT ?,'incidents',?,?,? WHERE EXISTS(SELECT 1 FROM records WHERE tenant=? AND kind='assistant_tasks' AND id=? AND revision=?)",
          t,incidentId,JSON.stringify({title,status:"Review",reviewer:"Account owner",severity:"Medium"}),now,t,taskId,task.rev),
        q("UPDATE records SET body=?,revision=revision+1 WHERE tenant=? AND kind='assistant_tasks' AND id=? AND revision=? AND changes()=1",
          JSON.stringify(saved),t,taskId,task.rev),
        q("INSERT INTO records(tenant,kind,id,body,created) SELECT ?,'audit',?,?,? WHERE changes()=1",
          t,uid(),JSON.stringify({action:"assistant.incident-create",resource:incidentId,task:taskId,requestId}),now)
      ])
      if(created.meta.changes!==1||changed.meta.changes!==1||logged.meta.changes!==1)fail(409,"Task changed. Refresh before continuing.")
      return json(taskView(saved as Parameters<typeof taskView>[0],now))
    }
    if (k === "account" && get){
      const usage=await reserved()
      const available=e.availableBytes?await e.availableBytes():sharedBytes
      return json({
        usage,workspaceBytes:capacity,sharedBytes,clipBytes,storageAlert:e.storageAlert,limits:quota,cameras:await cameraCount(),
        sharedLow:available<clipBytes*2,
        sharedFull:available<clipBytes,
        registered: !!(await read("profiles", "me")),
        tenant: await hash(t),
      });
    }
    if (k === "account" && post)
      return json(await put("profiles", "me", { accepted: true }));
    if(k==="settings"&&post&&data.alerts===true&&!data.delete&&e.alerts===false)fail(403,"Alerts are disabled")
    if (k === "settings" && post)
      return json(
        data.delete
          ? await put("deletion", "me", { requested: now })
          : await put("settings", "me", {
              alerts: z.boolean().parse(data.alerts),
            }),
      );
    if (k === "settings" && get)
      return json((await read("settings", "me")) || { alerts: true });
    if (k === "devices") {
      if (get) return json((await list(k)).map(({ secret, ...x }) => x));
      if (post && !id) {
        if (await cameraCount() >= (quota?.cameras??5))
          fail(409, "Camera limit reached. Review subscription options.");
        return json(
          await add(k, {
            label: str.parse(data.label),
            model: "Browser • WebM",
            status: "Registered",
          }),
        );
      }
      const d = await need(k, id);
      if (post && a === "revoke")
        return json(
          await edit(k, d, { revoked: true, secret: null, status: "Revoked" }),
        );
      if (d.revoked) fail(403, "Device revoked");
      if(post&&["pair","heartbeat","simulate"].includes(a))await checkCamera(id)
      if (post && a === "simulate") {
        const event = z
          .enum(["Removal", "Power cut", "Impact"])
          .parse(data.event);
        const eventId = uid(),
          title = "Simulation • " + event + " • " + d.label;
        await e.DB.batch([
          insert("notifications", eventId, { title }),
          insert("incidents", eventId, {
            title,
            device: id,
            status: "Review",
            simulation: true,
          }),
          audit("simulate", eventId),
        ]);
        return json({ id: eventId, title });
      }
      if (post && a === "pair") {
        const key = token();
        await edit(k, d, {
          secret: await hash(key),
          status: "Paired",
          armed: false,
          episode: null,
          expires: now + 3600000,
        });
        return json({ key });
      }
      if (
        post &&
        ["heartbeat", "stop", "interruption"].includes(a) &&
        d.secret === (await hash(String(data.key))) &&
        d.expires > now
      ) {
        if (a === "interruption")
          return json(await alarm(d, "Camera feed interrupted"));
        if (a === "stop") {
          await edit(k, d, { armed: false, status: "Stopped" });
          return json(true);
        }
        if (d.armed && now - d.lastSeen > 30000)
          await alarm(d, "Connection lost");
        const current = await need(k, id);
        if (current.secret !== d.secret || current.revoked)
          fail(403, "Pair device again");
        const episode=current.armed?current.episode:uid()
        await edit(k, current, {
          lastSeen: now,
          status: "Connected",
          armed: true,
          episode,
          expires: now + 3600000,
        });
        e.push?.watch(t,id,episode)
        // Save the first return on the original alert, even after re-pairing.
        // The owner's incident revision and any open edits are independent.
        if(!current.armed)await q(`
          UPDATE records SET body=json_set(body,'$.signalReturned',?,'$.waitingForSignal',0)
          WHERE tenant=? AND kind='notifications' AND id=(
            SELECT id FROM records WHERE tenant=? AND kind='notifications'
            AND json_extract(body,'$.interruption')=1 AND json_extract(body,'$.device')=?
            ORDER BY created DESC,id DESC LIMIT 1)
          AND json_extract(body,'$.waitingForSignal')=1 AND created<=?`,now,t,t,id,now).run()
        return json(true);
      }
      fail(403, "Pair device again");
    }
    const valid = async (i: string, key: string) => {
      const d = await need("devices", i);
      await checkCamera(i)
      if (
        d.revoked ||
        !d.secret ||
        d.expires <= now ||
        d.secret !== (await hash(String(key)))
      )
        fail(403, "Pair device again");
    };
    // File imports are separate from camera pairing. They never generate a
    // heartbeat, motion job or interruption alert for a disconnected recorder.
    if(k==="imports"){
      const canImport=capacity>0&&(!quota||quota.recording)
      if(!canImport)fail(403,"Recording storage is unavailable on this account.")
      if(post&&id==="init"&&!a){
        const b=z.object({
          owner:z.string(),ext:z.custom<Format>(isFormat),
          bytes:z.number().int().min(32).max(importBytes),
          sha256:z.string().regex(/^[a-f0-9]{64}$/),
          capture:z.number().int().positive().max(8640000000000000),
          source:z.enum(["Memory card","USB drive","Phone or computer","Watched folder"]),
          consent:z.literal(true)
        }).strict().parse(data)
        if(b.owner!==await hash(t))fail(403,"Your account changed. Reload the Vault.")
        const prior=await q(`SELECT id FROM records WHERE tenant=? AND kind='uploads'
          AND json_extract(body,'$.ext') IS NOT NULL AND json_extract(body,'$.sha256')=?
          AND ((json_extract(body,'$.status')='Verified' AND json_extract(body,'$.until')>?)
          OR json_extract(body,'$.status')='Pending') ORDER BY created DESC LIMIT 1`,t,b.sha256,now).first<string>("id")
        if(prior){
          const x=await need("uploads",prior)
          if(x.bytes!==b.bytes)fail(409,"Recording size changed. Choose the original again.")
          if(x.status==="Verified"){
            const original=await readOriginal(e.BUCKET,stored(x))
            if(!original||await hash(original)!==x.sha256)fail(409,"Existing copy failed verification. Keep your original.")
            return json(x)
          }
          if(x.expires<=now)return json(await edit("uploads",x,{expires:now+900000}))
          return json(x)
        }
        if(await reserved()+b.bytes>capacity)fail(409,"Account storage full. Keep your originals and check Vault storage.")
        if(e.availableBytes&&await e.availableBytes()<b.bytes)fail(409,"Shared pilot storage is full. Keep your originals.")
        return json(await add("uploads",{
          ext:b.ext,bytes:b.bytes,sha256:b.sha256,capture:b.capture,source:b.source,
          timeSource:"File modified",device:"import-"+uid(),status:"Pending",parts:0,expires:now+900000
        }))
      }
      const x=await need("uploads",uuid.parse(id))
      if(!x.ext||sub)fail(404,"Import unavailable.")
      if(post&&a==="complete"&&x.status==="Verified"&&x.until>now)return json(x)
      if(x.status!=="Pending"||x.expires<=now)fail(409,"Import expired or closed. Choose the file again.")
      if(x.bytes>capacity||await reserved()>capacity)fail(409,"Account storage full. Keep your originals.")
      const count=partCount(x.bytes)
      if(m==="PUT"&&a==="bytes"){
        const index=Number(url.searchParams.get("part")??-1)
        const size=Math.min(partBytes,x.bytes-index*partBytes)
        if(!Number.isInteger(index)||index!==x.parts||index>=count||
          r.headers.get("content-type")!=="application/octet-stream"||
          Number(r.headers.get("content-length"))!==size)fail(400,"Unexpected file part. Retry the file.")
        const bytes=await r.arrayBuffer()
        if(bytes.byteLength!==size)fail(400,"Incomplete file part.")
        if(!index&&!matchesFormat(bytes,x.ext)){
          await edit("uploads",x,{status:"Deleted"})
          fail(400,"The file does not match a supported recording format.")
        }
        await e.BUCKET.put(partKey(id,index),bytes,{onlyIf:{etagDoesNotMatch:"*"}})
        await edit("uploads",x,{parts:index+1,expires:now+900000})
        return json({parts:index+1})
      }
      if(post&&a==="complete"){
        if(x.parts!==count)fail(409,"Upload every part before verification.")
        const bytes=await readOriginal(e.BUCKET,stored(x))
        if(!bytes||await hash(bytes)!==x.sha256||!matchesFormat(bytes,x.ext)){
          await removeParts(e.BUCKET,stored(x))
          await edit("uploads",x,{status:"Deleted"})
          if(bytes&&(bytes.byteLength!==x.bytes||await hash(bytes)!==x.sha256))await securityAlert("upload-mismatch",id)
          fail(409,"File verification failed. Keep your original and retry.")
        }
        return json(await edit("uploads",x,{status:"Verified",received:now,verified:Date.now(),
          until:now+(e.pilot?7:quota?.days??7)*86400000,expires:null,analysed:false}))
      }
      fail(405,"Unknown import action")
    }
    if (k === "uploads") {
      if (post && id === "init") {
        const b = z
          .object({
            device: uuid,
            sequence: z.number().int().nonnegative(),
            bytes: z.number().int().positive().max(clipBytes),
            sha256: z.string().regex(/^[a-f0-9]{64}$/),
            capture: z.number().positive(),
            motion: z.number().min(0).max(1).optional(),
          })
          .parse(data);
        await valid(b.device, data.key);
        const old = await q(
          "SELECT id FROM records WHERE tenant=? AND kind='uploads' AND json_extract(body,'$.device')=? AND json_extract(body,'$.sequence')=?",
          t,
          b.device,
          b.sequence,
        ).first<string>("id");
        if (old) {
          const x = await need(k, old);
          if (x.sha256 !== b.sha256 || x.bytes !== b.bytes) fail(409, "Sequence conflict");
          if (x.status === "Pending" && x.expires <= now)
            return json(
              await edit(k, x, { ticket: token(), expires: now + 900000 }),
            );
          return json(x);
        }
        if ((await reserved()) + b.bytes > capacity)
          fail(409, "Storage full. Your account has reached its recording limit.");
        if(e.availableBytes && (await e.availableBytes())<b.bytes)
          fail(409,"Storage full. Shared capacity is low. Keep your local copy and contact support.");
        return json(
          await add(k, {
            ...b,
            status: "Pending",
            ticket: token(),
            expires: now + 900000,
          }),
        );
      }
      const x = await need(k, id);
      if(x.ext)fail(404,"Use file import for this recording.")
      if (get) return json(x);
      if (x.status === "Verified" && a === "complete") return json(x);
      if (x.status !== "Pending" || x.expires < now)
        fail(409, "Upload expired or closed");
      const key = "clips/" + id;
      if (m === "PUT" && a === "bytes") {
        await valid(x.device, r.headers.get("x-device") || "");
        if (
          x.ticket !== r.headers.get("x-ticket") ||
          r.headers.get("content-type") !== "video/webm" ||
          Number(r.headers.get("content-length")) !== x.bytes
        )
          fail(400, "Upload mismatch");
        const buf = await r.arrayBuffer();
        if (buf.byteLength !== x.bytes) fail(400, "Upload mismatch");
        if (buf.byteLength < 4 || new DataView(buf).getUint32(0) !== 0x1a45dfa3)
          fail(400, "WebM required");
        await e.BUCKET.put(key, buf, { onlyIf: { etagDoesNotMatch: "*" } });
        return json(true);
      }
      if (post && a === "complete") {
        await valid(x.device, data.key);
        const obj = (await e.BUCKET.get(key)) || fail(409, "Upload first");
        const ok =
          obj.size === x.bytes &&
          (await hash(await obj.arrayBuffer())) === x.sha256;
        const out = await edit(k, x, {
          ticket: null,
          received: obj.uploaded.getTime(),
          verified: ok ? Date.now() : null,
          until: now + (ok ? (e.pilot?7:quota?.days??7) : 1) * 86400000,
          status: ok ? "Verified" : "Quarantined",
        });
        if (!ok) await securityAlert("upload-mismatch",id)
        if (ok)
          await insert("jobs", id, {
            motion: x.motion,
            capture: x.capture,
          }).run();
        return json(out);
      }
    }
    if (k === "jobs" && post) {
      await q(
        "INSERT OR IGNORE INTO records(tenant,kind,id,body,created) SELECT tenant,'jobs',id,json_object('motion',json_extract(body,'$.motion'),'capture',json_extract(body,'$.capture')),created FROM records WHERE tenant=? AND kind='uploads' AND json_extract(body,'$.status')='Verified' AND json_extract(body,'$.analysed') IS NULL AND json_extract(body,'$.until')>? LIMIT 20",
        t,
        now,
      ).run();
      for (const j of await list("jobs")) {
        if (j.motion >= 0.18) {
          const [added]=await e.DB.batch([
            insert("incidents", j.id, {
              title: "KSEE • Motion suggestion",
              model: "Frame delta v1",
              score: j.motion,
              capture: j.capture,
              status: "Review",
              clip: j.id,
            }),
            insert("notifications", j.id, { title: "Review possible motion", source:"Frame delta v1", confidence:"Unconfirmed motion suggestion", detail:"Lighting or camera movement can trigger this suggestion. It is not an emergency detector." }),
          ]);
          if(added.meta.changes)e.push?.event(t,"camera")
        }
        await e.DB.batch([
          q(
            "UPDATE records SET body=json_set(body,'$.analysed',?) WHERE tenant=? AND kind='uploads' AND id=?",
            now,
            t,
            j.id,
          ),
          q(
            "DELETE FROM records WHERE tenant=? AND kind='jobs' AND id=?",
            t,
            j.id,
          ),
        ]);
      }
      return json(true);
    }
    if (k === "notifications" && get) return json(await list(k));
    const clip = async (i: string) => {
      const x = await need("uploads", i);
      if (x.status !== "Verified" || x.until <= now)
        fail(404, "Clip unavailable");
      return x;
    };
    const stream = async (i: string) => {
      const record=await clip(i);
      const bytes=(await readOriginal(e.BUCKET,stored(record)))??fail(404,"Clip unavailable")
      if(bytes.byteLength!==record.bytes || await hash(bytes)!==record.sha256){
        await audit("integrity-failed",i).run()
        if(k==="evidence"&&!sub)await securityAlert("stored-mismatch",i)
        return json("Integrity check failed. Playback blocked. Keep the original recording.",409)
      }
      await audit("playback", i).run();
      return playback(bytes,r.headers.get("range"),record.ext);
    };
    if (k === "shares") {
      const code = await hash(id || "");
      if (del) return json(await edit(k, await need(k, id), { revoked: true }));
      if (get && !id) return json(await list(k));
      if (get) {
        const recipient = await hash(t),
          grant = await q(
            "SELECT tenant FROM records WHERE kind='shares' AND id=? AND json_extract(body,'$.recipient')=?",
            code,
            recipient,
          ).first<string>("tenant");
        t = grant || fail(404, "Share unavailable");
        const g = await need(k, code);
        if (g.revoked || g.expires <= now) fail(404, "Share expired");
        return stream(g.clip);
      }
    }
    if (k === "evidence") {
      if (get && !id)
        return json(
          (
            await q(
              "SELECT * FROM records WHERE tenant=? AND kind='uploads' AND json_extract(body,'$.status')='Verified' AND json_extract(body,'$.until')>? AND created<? ORDER BY created DESC LIMIT 100",
              t,
              now,
              Number(url.searchParams.get("before") || now + 1000),
            ).all<Row>()
          ).results.map((row) => ({
            ...JSON.parse(row.body),
            id: row.id,
            created: row.created,
          })),
        );
      if (del) {
        const x = await need("uploads", id);
        await edit("uploads", x, { status: "Deleted", ticket: null });
        await removeParts(e.BUCKET,stored(x));
        return json(true);
      }
      const x = await clip(id);
      if(post&&a==="view"&&!sub){
        const {view}=z.object({view:z.enum(views)}).strict().parse(data)
        return json(await edit("uploads",x,{view}))
      }
      if(post&&a==="save"&&quota&&!quota.days)fail(403,"Subscription required for extended retention")
      if (post && a === "save")
        return json(
          await edit("uploads", x, {
            saved: true,
            until: Math.max(x.until, now + (quota?.days??30) * 86400000),
          }),
        );
      if (get && a === "media") {
        const g = await need(
          "playback",
          await hash(url.searchParams.get("token") || ""),
        );
        if (g.clip !== id || g.expires <= now) fail(403, "Expired");
        return stream(id);
      }
      if (get) return json(x);
      if (post && a === "export")
        return json({
          ...x,
          audit: (await list("audit")).filter((y) => y.resource === id),
        });
      if (post && (a === "playback" || a === "share")) {
        const key = token(),
          code = await hash(key),
          share = a === "share";
        await add(
          share ? "shares" : "playback",
          {
            clip: id,
            expires: now + (share ? 3600000 : 300000),
            recipient: share
              ? z
                  .string()
                  .regex(/^[a-f0-9]{64}$/)
                  .parse(data.recipient)
              : null,
          },
          code,
        );
        return json({
          url:
            "/api/v1/" +
            (share
              ? "shares/" + key
              : "evidence/" + id + "/media?token=" + key),
          id: code,
        });
      }
    }
    if (k === "incidents") {
      if(a==="recovery"&&id&&get&&!sub){
        const item=await need(k,id)
        if(!item.interruption||!item.device)fail(404,"Camera interruption unavailable.")
        const alert=await need("notifications",id)
        if(!alert.interruption||alert.device!==item.device)fail(404,"Camera interruption unavailable.")
        const period=searchWindow(alert.lastSeen,alert.created,now,alert.signalReturned,alert.waitingForSignal)
        if(!period)return fail(409,"Check the camera times in the Vault.")
        const main=item.clip?await read("uploads",item.clip):null
        const mainUnavailable=!!item.clip&&(!main||main.status!=="Verified"||main.until<=now)
        const linked=[...(item.clip?[item.clip]:[]),...(item.context??[]).map((x:Source)=>x.id)]
        const used=(item.recording?.bytes??main?.bytes??0)+(item.context??[]).reduce((total:number,x:Source)=>total+x.bytes,0)
        // Select only verified, unexpired uploads for this camera and account.
        // A clip can arrive before the next heartbeat triggers a delayed alarm.
        const rows=(await q(`
          SELECT id,json_extract(body,'$.device') AS device,json_extract(body,'$.capture') AS capture,
            json_extract(body,'$.verified') AS verified,json_extract(body,'$.bytes') AS bytes,
            json_extract(body,'$.until') AS until,json_extract(body,'$.sha256') AS sha256
          FROM records WHERE tenant=? AND kind='uploads' AND json_extract(body,'$.status')='Verified'
            AND json_extract(body,'$.device')=? AND json_extract(body,'$.until')>?
            AND json_extract(body,'$.capture') BETWEEN ? AND ?
            AND json_extract(body,'$.verified')>? AND json_extract(body,'$.verified')<=?
            AND id NOT IN (SELECT value FROM json_each(?))
          ORDER BY capture,id LIMIT 41`,t,item.device,now,period.from,period.end,alert.lastSeen,now,
          JSON.stringify(linked)).all<Candidate>()).results
        return json({caseId:id,rev:item.rev,checked:now,lastSeen:alert.lastSeen,
          end:period.end,endReason:period.endReason,linked:linked.length,used,mainUnavailable,
          more:rows.length>40,clips:rows.slice(0,40)})
      }
      if(a==="retention"&&id&&post&&!sub){
        const {rev,action}=z.object({
          rev:z.number().int().nonnegative(),action:z.enum(["check","keep"])
        }).strict().parse(data)
        const item=await need(k,id)
        if(item.rev!==rev)fail(409,"The saved case changed. Reload it before checking recordings.")
        if(!item.clip)fail(409,"Link a recording first.")
        const days=quota?.days??30
        if(action==="keep"&&!days)fail(403,"Your plan does not include extended retention.")
        // Never take the clip list, expiry or owner from the client. Legacy alerts
        // can have a main clip ID with no separate recording stamp.
        const refs=[{id:item.clip,stamp:item.recording},...(item.context??[]).map((c:Source)=>({id:c.id,stamp:c}))]
        if(refs.length>caseClipLimit||new Set(refs.map(x=>x.id)).size!==refs.length)fail(409,"Review the case timeline.")
        const rows:{id:string;role:string;result:string;until?:number;sha256?:string;capture?:number}[]=[]
        const versions:{id:string;rev:number}[]=[]
        let total=0
        for(const {id:clipId,stamp} of refs){
          const entry={id:clipId,role:clipId===item.clip?"Main":"Supporting"}
          const x=await read("uploads",clipId)
          if(!x||x.status!=="Verified"||!Number.isSafeInteger(x.until)||x.until<=now){
            rows.push({...entry,result:"Unavailable"})
            continue
          }
          const info={...entry,capture:x.capture,until:x.until,...(x.ext?{timeSource:"File modified"}:{})}
          if(!Number.isSafeInteger(x.bytes)||x.bytes<=0||x.bytes>(x.ext?importBytes:clipBytes)||(total+=x.bytes)>maxBundleBytes)
            fail(409,"The case exceeds the recording size limit.")
          if(stamp&&(stamp.capture!==x.capture||stamp.bytes!==x.bytes||stamp.sha256!==x.sha256)){
            rows.push({...info,result:"Details changed"})
            continue
          }
          const obj=await readOriginal(e.BUCKET,stored(x))
          if(!obj){
            rows.push({...info,result:"Missing file"})
            continue
          }
          if(obj.byteLength!==x.bytes||await hash(obj)!==x.sha256){
            rows.push({...info,result:"Fingerprint mismatch"})
            continue
          }
          rows.push({...info,result:"Verified",sha256:x.sha256})
          versions.push({id:clipId,rev:x.rev})
        }
        const checked=Date.now()
        const target=checked+days*86400000
        for(const row of rows)if(row.until&&row.until<=checked)row.result="Expired"
        const complete=rows.every(x=>x.result==="Verified")
        let changed=false
        if(action==="keep"&&complete&&rows.some(x=>(x.until??0)<target-60000)){
          // The uncorrelated revision check runs against one snapshot. Update
          // the whole set in a single statement, or leave all expiry dates alone.
          const expected=JSON.stringify(versions)
          const [saved]=await e.DB.batch([
            q(`UPDATE records SET revision=revision+1,
              body=json_set(body,'$.saved',1,'$.until',max(json_extract(body,'$.until'),?))
              WHERE tenant=? AND kind='uploads' AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?))
              AND EXISTS(SELECT 1 FROM records WHERE tenant=? AND kind='incidents' AND id=? AND revision=?)
              AND (SELECT count(*) FROM records r JOIN json_each(?) v ON r.id=json_extract(v.value,'$.id')
                WHERE r.tenant=? AND r.kind='uploads' AND r.revision=json_extract(v.value,'$.rev')
                AND json_extract(r.body,'$.status')='Verified' AND json_extract(r.body,'$.until')>?)=?`,
              target,t,expected,t,id,rev,expected,t,checked,rows.length),
            q("INSERT INTO records(tenant,kind,id,body,created) SELECT ?,'audit',?,?,? WHERE changes()=?",
              t,uid(),JSON.stringify({action:"incidents.keep",resource:id,rev,until:target,requestId}),checked,rows.length)
          ])
          if(saved.meta.changes!==rows.length)fail(409,"Recordings changed. Check the saved case again.")
          for(const row of rows)row.until=Math.max(row.until!,target)
          changed=true
        }
        const receipt={caseId:id,version:rev+1,checked,days,complete,changed,rows,
          canExtend:days>0&&complete&&rows.some(x=>(x.until??0)<target-60000)}
        return json({...receipt,signature:e.seal?.(receipt)})
      }
      if (a && (!id || !["evidence","context"].includes(a) || !post || sub)) fail(405, "Unknown case action");
      if (get) return json(id ? await need(k, id) : await list(k));
      // Preserve a reference even after retention ends. Never copy playback
      // grants, device keys or raw upload records into the incident.
      async function referenceFor(id: string) {
        const {capture,bytes,sha256,ext,source,timeSource,view}=await clip(id)
        return {capture,bytes,sha256,...(view?{view}:{}),...(ext?{ext,source,timeSource}:{})}
      }
      const fields = z.object({
        title: str.optional(),
        notes: z.string().max(1500).optional(),
        status: z.enum(["Review", "Confirmed", "Rejected"]).optional(),
        clip: uuid.optional(),
        reviewer: z.string().trim().min(1).max(48).optional(),
        severity: z.enum(["Low", "Medium", "High"]).optional(),
      });
      if (post && !id) {
        const {supporting,...input}=fields.extend({
          supporting:z.array(uuid).min(1).max(caseClipLimit-1).optional()
        }).strict().parse(data)
        const recording = input.clip ? {recording: await referenceFor(input.clip)} : {};
        const context:Source[]=[]
        if(supporting){
          const main=input.clip??fail(400,"Choose a main clip first.")
          for(const id of supporting)context.push({id,...await referenceFor(id)})
          if(!validSources([{id:main,...recording.recording!},...context]))
            fail(400,"Choose distinct recordings totalling up to 16 MB.")
          context.sort(byCapture)
        }
        const created = await add(k, {
          status: "Review", reviewer: "Account owner", severity: "Medium",
          ...input, ...recording, ...(supporting?{context}:{}), title: str.parse(input.title),
        });
        return json({...created,rev:0,created:now});
      }
      if (id && ((m === "PATCH" && !a) || (post && (a === "evidence" || a === "context")))) {
        const current = await need(k, id);
        const currentContext:Source[] = current.context ?? [];
        const {rev,supporting,...input} = fields.extend({
          supporting:z.array(uuid).max(caseClipLimit-1).optional(),
          rev:z.number().int().nonnegative(),
          moments:z.array(z.object({
            ms:z.number().int().min(0).max(86400000), note:z.string().max(140),clip:uuid.optional(),
          }).strict()).max(caseMomentLimit).optional(),
        }).strict().parse(data);
        if (rev !== current.rev) fail(409, "Case changed. Compare your draft with the latest version.");
        if (a !== "context" && supporting) fail(400,"Use the case timeline to change supporting clips.");
        if (a === "context") {
          if (!current.clip || !supporting || Object.keys(input).length ||
              supporting.includes(current.clip) || new Set(supporting).size!==supporting.length)
            fail(400,"Choose distinct supporting clips for a linked case.");
          const requested = supporting!;
          if (currentContext.length===requested.length && currentContext.every(c=>requested.includes(c.id)))
            return json(current);
          if (current.moments?.some((m:Row)=>m.clip && !requested.includes(m.clip)))
            fail(409,"Remove and save the marked moments on that clip before unlinking it.");
          // Only server-read, owner-scoped references may enter a case. Unlinking
          // expired footage must remain possible even if another clip expired.
          const added = requested.filter(i=>!currentContext.some(c=>c.id===i));
          const removed = currentContext.filter(c=>!requested.includes(c.id));
          const context=currentContext.filter(c=>requested.includes(c.id));
          for (const id of added) context.push({id,...await referenceFor(id)});
          context.sort(byCapture);
          const recording = current.recording ?? await referenceFor(current.clip);
          if (added.length) {
            const main = await referenceFor(current.clip);
            if (main.sha256!==recording.sha256 || main.capture!==recording.capture || main.bytes!==recording.bytes)
              fail(409,"Original recording details changed. Keep your backup.");
            if (!validSources([{id:current.clip,...recording},...context]))
              fail(400,"Choose up to 8 clips with a combined size of 16 MB.");
          }
          const changes=[...added.map(i=>"Added clip "+i),...removed.map(c=>"Unlinked clip "+c.id)];
          const event={time:now,rev:rev+1,changes,status:"Review",
            reviewer:current.reviewer??"Account owner",severity:current.severity??"Medium"};
          const history=[...(current.history??[]),event].slice(-30);
          const updated=await edit(k,current,{context,recording,status:"Review",history});
          return json({...updated,rev:rev+1});
        }
        if (a === "evidence" && (!input.clip || Object.keys(input).length !== 1))
          fail(400, "Choose one verified clip");
        if (input.moments && !current.clip) fail(400,"Link a recording before marking a moment.");
        if (input.moments && !validMarkers(input.moments,currentContext))
          fail(400,"Mark distinct moments in order on linked clips only.");
        if (input.moments && JSON.stringify(input.moments)===JSON.stringify(current.moments||[])) delete input.moments;
        const attaching = !!input.clip && input.clip !== current.clip;
        if (attaching && current.clip) fail(409, "This case already has a recording. Create another case for a different clip.");
        const recording = attaching ? {recording: await referenceFor(input.clip!)} : {};
        // A decision made without this footage cannot stand in for its review.
        if (attaching) input.status = "Review";
        const changes = Object.keys(input).filter(key => current[key] !== (input as Row)[key]);
        if (!changes.length) return json(current);
        const event = {
          time: now, rev: rev+1, changes,
          reviewer: input.reviewer ?? current.reviewer ?? "Account owner",
          status: input.status ?? current.status,
          severity: input.severity ?? current.severity ?? "Medium",
        };
        // Only server-generated summaries are retained. Do not duplicate prior notes.
        const history = [...(current.history ?? []), event].slice(-30);
        const updated = await edit(k,current,{...input,...recording,history});
        return json({...updated,rev:rev+1});
      }
      fail(405,"Unknown case action");
    }
    if (k === "arrival-id") {
      if(!get&&!del&&quota&&!quota.arrival)fail(403,"ArrivalID requires a subscription.")
      if(post&&id==="consents"&&quota&&!quota.advanced&&
        (z.array(z.string()).parse(data.attributes??["alias"]).some(v=>v!=="alias")||data.hours===168))
        fail(403,"Extended sharing requires advanced ArrivalID.")
      if (get && id === "profile") return json(await read("arrival", "me"));
      if (m==="PUT"&&id==="profile")z.object({name:str}).strict().parse(data)
      if(post&&id==="consents")z.object({recipient:str,attributes:z.array(z.string()).optional(),hours:z.number().optional()}).strict().parse(data)
      if(post&&(id==="documents"||id==="verification"))z.object({}).strict().parse(data)
      if (m === "PUT" && id === "profile")
        return json(
          await put("arrival", "me", {
            name: str.parse(data.name),
            status: "Unverified",
          }),
        );
      const profile = await need("arrival", "me");
      if (post && id === "documents") {
        await e.BUCKET.put("synthetic/" + (await hash(t)), "DEMO DOCUMENT");
        return json(await edit("arrival", profile, { document: true }));
      }
      if (post && id === "verification" && profile.document)
        return json(await edit("arrival", profile, { status: "Pending" }));
      if (id === "consents") {
        if (get) return json(await list(id));
        if (del)
          return json(await edit(id, await need(id, a), { withdrawn: true }));
        if (post)
          return json(
            await add(id, {
              recipient: str.parse(data.recipient),
              purpose: "Gateway referral",
              attributes: z
                .array(
                  z.enum([
                    "alias",
                    "check status",
                    "synthetic document present",
                  ]),
                )
                .min(1)
                .max(3)
                .parse(data.attributes ?? ["alias"]),
              expires:
                now +
                z
                  .union([z.literal(1), z.literal(24), z.literal(168)])
                  .parse(data.hours ?? 24) *
                  3600000,
            }),
          );
      }
    }
    if (k === "gateway") {
      // Checklist marks are distinct from the existing synthetic identity/referral
      // workflows. They never grant consent or verify any documents.
      if(id==="checklist"){
        if(url.pathname!=="/api/v1/gateway/checklist")fail(404,"Unknown checklist action")
        if(get){
          const rows=await Promise.all(gatewayChecklist([]).map(({task})=>read("life-checklist",task)))
          return json(gatewayChecklist(rows.flatMap(row=>row?[{id:row.id,done:row.done}]:[])))
        }
        if(m!=="PATCH")fail(405,"Unknown checklist action")
        const input=z.object({task:z.string().refine(gatewayTaskId),done:z.boolean()}).strict().parse(data)
        const previous=await read("life-checklist",input.task)
        if((previous?.done===true)!==input.done)await put("life-checklist",input.task,{done:input.done})
        return json({task:input.task,done:input.done})
      }
      if(post&&id==="partner-preview"){
        const input=previewRequest.parse(data)
        const grant=await need("consents",input.consent)
        const summary=previewFor(grant,input.recipient,Date.now())
        if(!summary)fail(403,"Active consent for the selected recipient is required.")
        return json(summary)
      }
      if (get) return json(await list(id === "tasks" ? "tasks" : "referrals"));
      if (id === "tasks" && m === "PATCH")
        return json(
          await put("tasks", str.parse(data.task), {
            done: z.boolean().parse(data.done),
          }),
        );
      if (post && id === "referrals") {
        z.object({consent:uuid}).strict().parse(data)
        const g = await need("consents", uuid.parse(data.consent));
        if (g.withdrawn || g.expires <= now)
          fail(403, "Consent expired or withdrawn");
        return json(
          await add("referrals", {
            recipient: g.recipient,
            attributes: g.attributes,
            status: "Sandbox only",
          }),
        );
      }
    }
    if (k === "billing") {
      if(e.limits&&!get)fail(410,"Use the subscription page for billing.")
      if (get)
        return json({
          plans,
          selection: await read("selection", "me"),
          invoices: await list("billing_events"),
        });
      const plan = z
        .enum(["Personal", "Home", "Business", "Estate", "Fleet"])
        .parse(data.plan || "Personal");
      if (data.cancel)
        return json(await put("selection", "me", { plan: "Cancelled" }));
      if (!e.STRIPE_KEY?.startsWith("sk_test_"))
        return json(
          await put("selection", "me", { plan, status: "Simulation only" }),
        );
      const back = url.origin + "/trust/app/billing",
        portal = id === "portal",
        price = JSON.parse(e.PRICES || "{}")[plan],
        customer = (await list("billing_events"))[0]?.customer;
      if (portal ? !customer : !price)
        fail(409, "Configure test customer or price");
      const body = new URLSearchParams(
        portal
          ? { customer, return_url: back }
          : {
              mode: "subscription",
              "line_items[0][price]": price,
              "line_items[0][quantity]": "1",
              success_url: back,
              cancel_url: back,
              client_reference_id: t,
              "metadata[plan]": plan,
            },
      );
      const res = await fetch(
        "https://api.stripe.com/v1/" +
          (portal ? "billing_portal" : "checkout") +
          "/sessions",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + e.STRIPE_KEY,
            "Idempotency-Key": await hash(t+"|"+id+"|"+(r.headers.get("idempotency-key") || uid())),
          },
          body,
        },
      );
      if (!res.ok) fail(503, "Stripe test unavailable");
      return json({ url: ((await res.json()) as Row).url });
    }
    return json("Unknown route", 404);
  } catch (err: any) {
    return err instanceof z.ZodError || err instanceof SyntaxError
      ? json("Check the supplied fields", 400)
      : json(
          err.status ? err.message : "Temporary service error",
          err.status || 503,
        );
  }
}
