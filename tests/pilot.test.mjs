import { test } from "node:test";
import { strict as assert } from "node:assert";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { handle, hash } from "../trust/lib/api.ts";
import { retry } from "../trust/lib/retry.ts";
const db = new DatabaseSync(":memory:"),
  objects = new Map();
db.exec(readFileSync("drizzle/0001_pilot.sql", "utf8"));
const env = {
  STRIPE_SECRET: crypto.randomUUID(),
  DB: {
    prepare(sql) {
      const q = db.prepare(sql);
      return {
        bind(...args) {
          return {
            first(k) {
              const v = q.get(...args);
              return k ? v?.[k] : v;
            },
            all() {
              return { results: q.all(...args) };
            },
            run() {
              return { meta: q.run(...args) };
            },
          };
        },
      };
    },
    batch(items) {
      db.exec("SAVEPOINT api_batch");
      try {
        const results = items.map((x) => x.run());
        db.exec("RELEASE api_batch");
        return results;
      } catch (error) {
        db.exec("ROLLBACK TO api_batch; RELEASE api_batch");
        throw error;
      }
    },
  },
  BUCKET: {
    head() {},
    put(k, b) {
      if (!objects.has(k))
        objects.set(k, {
          uploaded: new Date(),
          size: b.byteLength,
          arrayBuffer: () => b,
          body: b,
        });
    },
    get: (k) => objects.get(k),
    delete: (k) => objects.delete(k),
  },
};
async function call(
  path,
  body,
  user = "a",
  status = 200,
  method = body ? "POST" : "GET",
  headers = {},
) {
  const r = await handle(
    new Request("https://pilot.test/api/v1/" + path, {
      method,
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
      headers: { "oai-authenticated-user-id": user, ...headers },
    }),
    env,
  );
  assert.equal(r.status, status, path + " " + r.status);
  if (r.headers.get("content-type") === "video/webm") return r.arrayBuffer();
  const j = await r.json();
  assert.ok(j.requestId);
  return j.data;
}
test("SHA-256 known vector", async () =>
  assert.equal(
    await hash("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  ));
test("readiness, anonymous denial, origin and privileged boundaries", async () => {
  await call("ready");
  await call("devices", undefined, "", 401);
  await call("admin", undefined, "a", 403);
  await call("devices", {}, "a", 403, "POST", { origin: "https://other.test" });
  await call("account", {});
  assert.ok((await call("account")).registered);
  await call("settings", { alerts: false });
  assert.equal((await call("settings")).alerts, false);
  await call("settings", { delete: true });
});
test("contact validation and rate limit", async (t) => {
  // The endpoint counts attempts in fixed UTC minute windows.
  let instant = Math.floor(Date.now()/60000)*60000+15000;
  t.mock.method(Date, "now", () => instant);
  await call("contact", {}, "a", 400);
  for (let i = 0; i < 3; i++)
    await call("contact", { email: "x@example.org", message: "test" });
  await call("contact", {}, "a", 429);
  instant += 60000;
  await call("contact", {}, "a", 400);
});
test("synthetic identity isolation, consent, checklist and withdrawal", async () => {
  await call("arrival-id/profile", { name: "Demo" }, "a", 200, "PUT");
  assert.equal(await call("arrival-id/profile", undefined, "b"), null);
  await call("arrival-id/documents", {});
  assert.equal((await call("arrival-id/verification", {})).status, "Pending");
  const g = await call("arrival-id/consents", { recipient: "Demo" });
  await call(
    "gateway/tasks",
    { task: "Travel", done: true },
    "a",
    200,
    "PATCH",
  );
  assert.ok((await call("gateway/tasks"))[0].done);
  await call("gateway/referrals", { consent: g.id });
  await call("arrival-id/consents/" + g.id, undefined, "a", 200, "DELETE");
  await call("gateway/referrals", { consent: g.id }, "a", 403);
});
test("test plan cancellation and signed billing replay", async () => {
  await call("billing/checkout", { plan: "Fleet" });
  await call("billing/checkout", { cancel: true });
  assert.equal((await call("billing/plans")).selection.plan, "Cancelled");
  const body = {
      id: "event1",
      type: "checkout.session.completed",
      livemode: false,
      data: {
        object: {
          payment_status: "paid",
          metadata: { plan: "Fleet" },
          client_reference_id: "a",
        },
      },
    },
    t = Math.floor(Date.now() / 1000),
    sig = createHmac("sha256", env.STRIPE_SECRET)
      .update(t + "." + JSON.stringify(body))
      .digest("hex");
  await call("webhooks/billing", body, "", 403);
  for (const received of [true, false])
    assert.equal(
      (
        await call("webhooks/billing", body, "", 200, "POST", {
          "stripe-signature": "t=" + t + ",v1=" + sig,
        })
      ).received,
      received,
    );
  assert.equal((await call("billing/plans")).invoices.length, 1);
});
test("API journey with real WebM bytes", async (t) => {
  const { id: device } = await call("devices", { label: "test" }),
    { key } = await call("devices/" + device + "/pair", {});
  await call("devices/" + device + "/heartbeat", { key });
  const bytes = readFileSync("tests/test.webm"),
    sha256 = await hash(bytes);
  const input = {
    device,
    key,
    sequence: 1,
    bytes: bytes.length,
    sha256,
    capture: Date.now(),
    motion: 0.5,
  };
  async function upload(b) {
    const x = await call("uploads/init", b);
    await call("uploads/" + x.id + "/bytes", bytes, "a", 200, "PUT", {
      "x-ticket": x.ticket,
      "x-device": key,
      "content-length": String(bytes.length),
      "content-type": "video/webm",
    });
    return call("uploads/" + x.id + "/complete", { key });
  }
  let x;
  await t.test("offline retry followed by duplicate sequence", async () => {
    let attempts = 0;
    await retry(
      async () => {
        if (++attempts < 3) throw Error("offline");
        x = await upload(input);
      },
      async () => {},
    );
    assert.equal(x.status, "Verified");
    assert.equal((await call("uploads/init", input)).id, x.id);
    assert.equal((await call("evidence")).length, 1);
  });
  await t.test("reject oversized clips and changed retry lengths",async()=>{
    await call("uploads/init",{...input,sequence:98,bytes:4000001},"a",400)
    await call("uploads/init",{...input,bytes:input.bytes+1},"a",409)
  })
  await t.test("corrupted checksum quarantined", async () => {
    const y = await upload({ ...input, sequence: 2, sha256: "0".repeat(64) });
    assert.equal(y.status, "Quarantined");
    await call("evidence/" + y.id, undefined, "a", 404);
  });
  const path = "evidence/" + x.id;
  await t.test("capacity checks include reservations and permit a retry at shared capacity",async()=>{
    env.availableBytes=async()=>0
    try{
      const account=await call("account")
      assert.equal(account.workspaceBytes,96000000)
      assert.equal(account.sharedBytes,256000000)
      assert.equal(account.sharedFull,true)
      assert.equal((await call("uploads/init",input)).id,x.id)
      await call("uploads/init",{...input,sequence:90},"a",409)
    }finally{delete env.availableBytes}
    db.exec("SAVEPOINT capacity_test")
    try{
      for(let i=0;i<23;i++)await call("uploads/init",{...input,sequence:i+100,bytes:4000000})
      await call("uploads/init",{...input,sequence:130,bytes:4000000},"a",409)
      assert.equal((await call("account",undefined,"b")).usage,0)
    }finally{db.exec("ROLLBACK TO capacity_test; RELEASE capacity_test")}
  })
  await t.test("block corrupt playback for owner and recipient",async()=>{
    const link=await call(path+"/playback",{})
    const grant=await call(path+"/share",{recipient:await hash("b")})
    const key="clips/"+x.id,original=objects.get(key)
    objects.set(key,{...original,arrayBuffer:()=>new ArrayBuffer(original.size)})
    try{
      await call(link.url.slice(8),undefined,"a",409)
      await call(grant.url.slice(8),undefined,"b",409)
    }finally{objects.set(key,original)}
  })
  await t.test(
    "tenant B denied, revoked device blocked, export matches after disconnect",
    async () => {
      await call(path, undefined, "b", 404);
      await call("devices/" + device + "/revoke", {});
      await call("uploads/init", { ...input, sequence: 3 }, "a", 403);
      const manifest = await call(path + "/export", {}),
        link = await call(path + "/playback", {});
      assert.equal(await hash(await call(link.url.slice(8))), manifest.sha256);
    },
  );
  await t.test(
    "KSEE review, alerts, manual incident and attachment",
    async () => {
      await call("jobs", {});
      const [i] = await call("incidents");
      assert.equal(i.model, "Frame delta v1");
      assert.equal(
        (
          await call(
            "incidents/" + i.id,
            { status: "Confirmed", rev: i.rev },
            "a",
            200,
            "PATCH",
          )
        ).status,
        "Confirmed",
      );
      assert.equal((await call("notifications")).filter(x=>!x.security).length, 1);
      const j = await call("incidents", { title: "Review" });
      const ref = "incidents/"+j.id;
      await call(ref+"/evidence",{clip:x.id,rev:0,notes:"change"},"a",400);
      await call(ref+"/evidence",{clip:x.id,rev:0},"b",404);
      await call(ref,{recording:{sha256:"fake"},rev:0},"a",400,"PATCH");
      const other=await call("incidents",{title:"Other review"},"b");
      await call("incidents/"+other.id+"/evidence",{rev:0,clip:x.id},"b",404);
      const point={ms:900,note:"Motion at window"};
      await call(ref,{rev:0,moments:[point]},"a",400,"PATCH");
      const closed=await call(ref,{rev:0,status:"Confirmed"},"a",200,"PATCH");
      const linked=await call(ref+"/evidence",{clip:x.id,rev:closed.rev});
      assert.equal(linked.status,"Review");
      assert.equal(linked.clip,x.id);
      assert.deepEqual(linked.recording,{bytes:x.bytes,sha256:x.sha256,capture:x.capture});
      assert.ok(linked.history.at(-1).changes.includes("clip"));
      await call(ref+"/evidence",{rev:linked.rev,clip:crypto.randomUUID()},"a",409);
      await call(ref,{rev:linked.rev,clip:crypto.randomUUID()},"a",409,"PATCH");
      assert.equal((await call(ref)).clip,x.id);
      const mark=(moments,rev=linked.rev,code=200)=>call(ref,{rev,moments},"a",code,"PATCH");
      for(const invalid of [[{...point,ms:-1}],[{...point,note:"x".repeat(141)}],[point,point],
        [{...point,ms:2030},point],Array.from({length:11},(_,ms)=>({ms,note:"Test"}))])
        await mark(invalid,linked.rev,400);
      const marked=await mark([point]);
      assert.deepEqual(marked.moments,[point]);
      assert.deepEqual(marked.history.at(-1).changes,["moments"]);
      await mark([],linked.rev,409);
      assert.equal((await mark([point],marked.rev)).rev,marked.rev);
      assert.deepEqual((await mark([],marked.rev)).moments,[]);
      const automatic=await call("incidents",{title:"Linked from Vault",clip:x.id});
      assert.deepEqual(automatic.recording,linked.recording);
    },
  );
  await t.test("recipient restriction, revocation, expiry", async () => {
    const g = await call(path + "/share", { recipient: await hash("b") });
    await call(g.url.slice(8), undefined, "c", 404);
    await call(g.url.slice(8), undefined, "b");
    await call("shares/" + g.id, undefined, "a", 200, "DELETE");
    await call(g.url.slice(8), undefined, "b", 404);
    const h = await call(path + "/share", { recipient: await hash("b") });
    db.exec(
      "UPDATE records SET body=json_set(body,'$.expires',0) WHERE kind='shares'",
    );
    await call(h.url.slice(8), undefined, "b", 404);
  });
  await t.test(
    "retention denies access and manual deletion removes bytes",
    async () => {
      db.exec(
        "UPDATE records SET body=json_set(body,'$.until',0) WHERE kind='uploads'",
      );
      await call(path, undefined, "a", 404);
      await call(path, undefined, "a", 200, "DELETE");
      assert.ok(!objects.has("clips/" + x.id));
    },
  );
});
test("maintenance purges expired objects", async () => {
  db.exec(
    "UPDATE records SET body=json_set(body,'$.until',0) WHERE kind='uploads'",
  );
  assert.ok((await call("maintenance", {})).purged);
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM records WHERE kind='uploads'").get()
      .n,
    0,
  );
});
import { archive } from "../trust/lib/archive.ts";
import { execFileSync } from "node:child_process";
test("ZIP original bytes and manifest survive extraction", async () => {
  const data = readFileSync("tests/test.webm"),
    json = JSON.stringify({ sha256: await hash(data) }),
    zip = archive([
      ["original.webm", data],
      ["manifest.json", Buffer.from(json)],
    ]);
  const input = Buffer.from(await zip.arrayBuffer());
  execFileSync(
    "python3",
    [
      "-c",
      "import zipfile,sys,io,json,hashlib; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert hashlib.sha256(z.read('original.webm')).hexdigest()==json.loads(z.read('manifest.json'))['sha256']",
    ],
    { input },
  );
});
test("simulated device alarms and granular grant scope", async () => {
  const d = await call("devices", { label: "Test" });
  for (const event of ["Removal", "Power cut", "Impact"]) {
    const alert = await call("devices/" + d.id + "/simulate", { event });
    assert.ok(
      (await call("notifications")).some(
        (x) => x.id === alert.id && x.title.includes("Simulation"),
      ),
    );
  }
  const g = await call("arrival-id/consents", {
    recipient: "Demo",
    attributes: ["check status"],
    hours: 1,
  });
  assert.deepEqual(
    (await call("gateway/referrals", { consent: g.id })).attributes,
    ["check status"],
  );
  await call(
    "arrival-id/consents",
    { recipient: "test", attributes: ["camera use"] },
    "a",
    400,
  );
});
test("camera interruption preserves last clip and creates a single alert", async () => {
  const who = "loss",
    device = (await call("devices", { label: "Dashcam" }, who)).id,
    root = "devices/" + device + "/";
  const { key } = await call(root + "pair", {}, who);
  await call(root + "heartbeat", { key }, who);
  const bytes = readFileSync("tests/test.webm"),
    sha256 = await hash(bytes);
  const x = await call(
    "uploads/init",
    {
      device,
      key,
      sequence: 4,
      capture: Date.now(),
      sha256,
      bytes: bytes.length,
    },
    who,
  );
  await call("uploads/" + x.id + "/bytes", bytes, who, 200, "PUT", {
    "content-length": String(bytes.length),
    "x-ticket": x.ticket,
    "content-type": "video/webm",
    "x-device": key,
  });
  await call("uploads/" + x.id + "/complete", { key }, who);
  await call(root + "interruption", { key: "wrong" }, who, 403);
  assert.equal(await call(root + "interruption", { key }, who), true);
  assert.equal(await call(root + "interruption", { key }, who), false);
  const alerts = await call("watch", {}, who);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].clip, x.id);
  const monitor=await call("watch",{dashboard:true},who)
  assert.equal(monitor.open,1)
  assert.equal(monitor.cameras[0].status,"Interrupted")
  assert.equal(monitor.cameras[0].armed,false)
  assert.equal(monitor.notifications[0].clip,x.id)
  assert.equal(monitor.interruptions[0].clipState,"listed")
  assert.equal(monitor.interruptions[0].until,(await call("evidence/"+x.id,undefined,who)).until)
  assert.ok(!("secret" in monitor.cameras[0]))
  assert.deepEqual((await call("watch",{dashboard:true},"other")).cameras,[])
  await call("settings",{alerts:false},who)
  assert.deepEqual((await call("watch",{dashboard:true},who)).notifications,[])
  const saved = await call("evidence/" + x.id, undefined, who);
  assert.ok(saved.until > Date.now() + 29 * 86400000);
  await call(root + "revoke", {}, who);
  const link = await call("evidence/" + x.id + "/playback", {}, who);
  assert.equal(
    await hash(await call(link.url.slice(8), undefined, who)),
    sha256,
  );
  await call("evidence/" + x.id + "/save", {}, who);
  assert.deepEqual(await call("watch", {}, "other"), []);
});
test("watchdog detects missing heartbeat once, ignores ordinary stops and rearms", async () => {
  const who = "watcher",
    device = (await call("devices", { label: "Test" }, who)).id,
    root = "devices/" + device + "/";
  const { key } = await call(root + "pair", {}, who);
  const age = () =>
    db
      .prepare(
        "UPDATE records SET body=json_set(body,'$.lastSeen',?) WHERE tenant=? AND kind='devices'",
      )
      .run(Date.now() - 35000, who);
  await call(root + "heartbeat", { key }, who);
  await call(root + "stop", { key }, who);
  age();
  assert.equal((await call("watch", {}, who)).length, 0);
  await call(root + "heartbeat", { key }, who);
  age();
  for (let i = 0; i < 2; i++)
    assert.equal((await call("watch", {}, who)).length, 1);
  await call(root + "heartbeat", { key }, who);
  age();
  await call("maintenance", {}, who);
  assert.equal((await call("incidents", undefined, who)).length, 2);
});
import { advise } from "../trust/lib/copilot.ts";
db.exec(readFileSync("drizzle/0002_creators.sql", "utf8"));
db.exec(readFileSync("drizzle/0003_social.sql", "utf8"));
db.exec(readFileSync("drizzle/0004_rights.sql", "utf8"));
db.exec(readFileSync("drizzle/0005_rewards.sql", "utf8"));
test("creator profiles require membership and unique names", async () => {
  await call("creators", undefined, "", 401);
  await call("creators/posts", { caption: "spam" }, "outsider", 403);
  await call(
    "creators/profile",
    { name: "Owner", shop: "https://ko-fi.com/demo" },
    "author",
  );
  await call("creators/profile", { name: "owner" }, "fan", 409);
  await call("creators/profile", { name: "Reader" }, "fan");
  await call(
    "creators/profile",
    { name: "Reader", shop: "javascript:alert(1)" },
    "fan",
    400,
  );
  await call(
    "creators/profile",
    { name: "Reader", shop: "https://ko-fi.com.evil.example/" },
    "fan",
    400,
  );
  await call(
    "creators/profile",
    { name: "Reader", bio: "test profile" },
    "fan",
  );
  assert.equal(
    (await call("creators", undefined, "fan")).profile.bio,
    "test profile",
  );
});
test("community feed, follows, organic likes, replies and shop clicks are isolated", async () => {
  const draft = {
    caption: "My cooking video",
    original: true,
    link: "https://youtu.be/demo",
    topic: "Food",
  };
  await call(
    "creators/posts",
    { ...draft, link: "https://example.org/api/v1/evidence/private" },
    "author",
    400,
  );
  const x = await call("creators/posts", draft, "author"),
    base = "creators/posts/" + x.id;
  const feed = await call("creators", undefined, "fan");
  assert.equal(feed.items[0].caption, draft.caption);
  assert.equal(feed.items[0].owner, undefined);
  assert.equal(
    (await call("creators", undefined, "outsider")).items,
    undefined,
  );
  await call(base + "/like", {}, "author", 400);
  for (const action of ["like", "like", "follow", "click", "click", "report"])
    await call(base + "/" + action, {}, "fan");
  const me = await call("creators", undefined, "author");
  assert.equal(me.stats.likes, 1);
  assert.equal(me.stats.followers, 1);
  assert.equal(me.stats.visitors, 1);
  await call(base + "/comments", { body: "Great recipe" }, "fan");
  assert.equal(
    (await call(base + "/comments", undefined, "author"))[0].body,
    "Great recipe",
  );
  await call(base + "/like", undefined, "fan", 200, "DELETE");
  assert.equal((await call("creators", undefined, "fan")).items[0].liked, 0);
  await call(base, undefined, "fan", 403, "DELETE");
  await call(base, undefined, "author", 200, "DELETE");
  assert.equal((await call("creators", undefined, "fan")).items.length, 0);
});
test("local creator suggestions adapt to topic and platform", () => {
  assert.equal(
    advise("Cooking an easy recipe in the kitchen", "YouTube").topic,
    "Food",
  );
  assert.equal(advise("Camera tech review", "LinkedIn").topic, "Technology");
  assert.ok(advise("A new song and music video", "X").caption.length <= 280);
});
import { recommend } from "../trust/lib/copilot.ts";
test("personal ranking prioritises relevant creators and excludes self", () => {
  const item = {
    creator: "a",
    topic: "Food",
    liked: 1,
    following: 1,
    created: 1,
  };
  const posts = [
    item,
    { ...item, creator: "self" },
    { ...item, creator: "b", topic: "Music", liked: 0, following: 0 },
    { ...item, creator: "c", liked: 0 },
  ];
  const ranked = recommend(posts, "self", 1);
  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].creator, "c");
});
test("Social Hub premium access and payment isolation", async () => {
  const draft = {
    topic: "Food",
    caption: "Public preview",
    original: true,
    price: 200,
    premium: "Secret recipe",
    ads: true,
  };
  await call("creators/posts", draft, "author", 403);
  await call("creators/studio/join", {}, "author");
  const { id } = await call("creators/posts", draft, "author");
  const p = "creators/posts/" + id;
  const feed = async (who) => await call("creators", undefined, who);
  assert.equal((await feed("fan")).items[0].premium, null);
  await call(p + "/unlock", {}, "author", 403);
  await call(
    p + "/tip",
    { amount: -500, token: crypto.randomUUID() },
    "fan",
    400,
  );
  for (const expected of [true, false])
    assert.equal(
      (await call(p + "/unlock", { price: 1 }, "fan")).credited,
      expected,
    );
  assert.equal((await feed("fan")).items[0].premium, "Secret recipe");
  const token = crypto.randomUUID();
  for (const expected of [true, false])
    assert.equal(
      (await call(p + "/tip", { amount: 100, token }, "fan")).credited,
      expected,
    );
  const totals = (await feed("author")).studio.totals;
  assert.equal(
    totals.reduce((a, x) => a + x.net, 0),
    110,
  );
  assert.equal((await feed("fan")).studio.totals.length, 0);
  await call("creators/studio/payout", {}, "author");
  await call("creators/studio/payout", {}, "author", 409);
  await call(p + "/comments", { body: "Can you explain?" }, "fan");
  const parent = (await call(p + "/comments", undefined, "author"))[0].id;
  await call(p + "/comments", { body: "Yes", parent }, "author");
  assert.ok(
    (await call(p + "/comments", undefined, "fan")).some(
      (x) => x.responding === "Reader",
    ),
  );
});
test("Sponsored reads exclude owners, duplicates and fast views, honour pauses and budget", async () => {
  await call("creators/profile", { name: "Sponsor" }, "brand");
  const root = "creators/studio/";
  const campaign = (
    await call(
      root + "campaign",
      { brand: "Test", copy: "Demo", budget: 50 },
      "brand",
    )
  ).id;
  const x = (await call("creators", undefined, "brand")).items[0];
  assert.equal(x.premium, null);
  const p = "creators/posts/" + x.id;
  for (const who of ["author", "brand"])
    await call(p + "/start", { campaign }, who, 403);
  await call(root + "toggle", { id: campaign, active: false }, "author", 404);
  await call(root + "toggle", { id: campaign, active: false }, "brand");
  await call(p + "/start", { campaign }, "fan", 403);
  await call(root + "toggle", { id: campaign, active: true }, "brand");
  for (let i = 0; i < 11; i++) {
    const who = "guest" + i;
    await call("creators/profile", { name: who }, who);
    await call(p + "/start", { campaign }, who);
    assert.equal((await call(p + "/read", { campaign }, who)).credited, false);
    db.prepare("UPDATE impressions SET started=? WHERE campaign=?").run(
      Date.now() - 9000,
      campaign,
    );
    assert.equal((await call(p + "/read", { campaign }, who)).credited, i < 10);
    assert.equal((await call(p + "/read", { campaign }, who)).credited, false);
  }
  assert.equal(
    (await call("creators", undefined, "brand")).studio.campaigns[0].spent,
    50,
  );
  assert.equal(
    (await call("creators", undefined, "author")).studio.totals.find(
      (x) => x.kind === "ad",
    ).net,
    8,
  );
  assert.equal((await call("creators", undefined, "fan")).studio.ad, null);
});
test("Originals keep credit across walls, premium unlocks, tips and sponsor revenue", async () => {
  for (const who of ["maker", "sharer", "customer", "sponsor"])
    await call("creators/profile", { name: "wall-" + who }, who);
  await call("creators/studio/join", {}, "maker");
  await call("creators/studio/join", {}, "sharer");
  const draft = {
    caption: "My own   Studio Tour!",
    topic: "Video",
    premium: "My secret studio filming trick",
    price: 300,
    link: "https://youtu.be/abcde12345?si=1",
    ads: true,
    original: true,
  };
  const { id } = await call("creators/posts", draft, "maker");
  const path = "creators/posts/" + id;
  await call(path + "/wall", {}, "maker", 409);
  const ref = await call(
    path + "/wall",
    { creator: "sharer", caption: "stolen" },
    "sharer",
  );
  await call(path + "/wall", {}, "sharer");
  const wall = "creators?wall=" + ref.wall;
  const view = async (viewer) => (await call(wall, undefined, viewer)).items;
  const [entry] = await view("customer");
  assert.equal(entry.creator, ref.original);
  assert.equal(entry.caption, draft.caption);
  assert.equal(entry.premium, null);
  assert.equal(entry.shares, 1);
  assert.equal(entry.receipt.length, 64);
  assert.equal((await view("sharer"))[0].onWall, 1);
  await call(path, undefined, "sharer", 403, "DELETE");
  await call("creators/profile", { name: "New maker alias" }, "maker");
  assert.equal((await view("customer"))[0].byline, "wall-maker");
  await call(
    path + "/tip",
    { token: crypto.randomUUID(), amount: 100, recipient: ref.wall },
    "customer",
  );
  await call(path + "/unlock", { recipient: ref.wall }, "customer");
  assert.equal((await view("customer"))[0].premium, draft.premium);
  assert.equal((await view("sharer"))[0].premium, null);
  const { id: campaign } = await call(
    "creators/studio/campaign",
    { brand: "Test", copy: "Demo", budget: 100 },
    "sponsor",
  );
  await call(path + "/start", { campaign }, "customer");
  db.prepare("UPDATE impressions SET started=? WHERE campaign=?").run(
    Date.now() - 9000,
    campaign,
  );
  await call(path + "/read", { campaign, recipient: ref.wall }, "customer");
  const total = async (viewer) =>
    (await call(wall, undefined, viewer)).studio.totals.reduce(
      (n, r) => n + r.net,
      0,
    );
  assert.equal(await total("maker"), 126);
  assert.equal(await total("sharer"), 229);
  await call(path + "/copyright", { details: "Ownership dispute" }, "customer");
  assert.equal((await view("sharer"))[0].details, undefined);
  await call(path + "/wall", undefined, "sharer", 200, "DELETE");
  assert.equal((await view("customer")).length, 0);
  await call(path + "/wall", {}, "sharer");
  await call(path, undefined, "maker", 200, "DELETE");
  assert.equal((await view("customer")).length, 0);
  assert.equal(await total("maker"), 126);
});
test("Originality checks reject copied captions, duplicate video links and paid text", async () => {
  const d = {
    original: true,
    topic: "Other",
    caption: "Copyright trial from Bradford!",
    link: "https://www.youtube.com/watch?v=trialId123",
    price: 120,
    premium: "Bonus page with protected tips",
  };
  await call("creators/posts", d, "maker");
  const attempt = (caption, link = "", original = true, status = 409) =>
    call(
      "creators/posts",
      { caption, link, original, topic: "Test" },
      "sharer",
      status,
    );
  await attempt("COPYRIGHT trial  from Bradford");
  await attempt("My version", "https://youtu.be/trialId123?t=40");
  await attempt("Copied video https://youtube.com/shorts/trialId123");
  await attempt(d.premium);
  await attempt("A different post", "", false, 400);
  await attempt("Another original post", "", true, 200);
});
test("Member-first rewards split 50/25/15/10, protect attribution and deduplicate participation", async () => {
  const author = "artist5",
    buyer = "reader5",
    a = "one5",
    b = "two5",
    helper = "helper5";
  for (const user of [author, buyer, a, b, helper]) {
    await call("creators/profile", { name: user }, user);
    await call("creators/studio/join", {}, user);
  }
  const draft = {
    caption: "A unique story from the studio",
    original: true,
    price: 1000,
    topic: "Arts",
    premium: "An original interview about creativity",
    ads: true,
  };
  const { id } = await call("creators/posts", draft, author),
    p = "creators/posts/" + id;
  const earned = async (user) =>
    (await call("creators", undefined, user)).studio.totals.reduce(
      (s, x) => s + x.net,
      0,
    );
  for (const user of [a, b, buyer, a]) await call(p + "/wall", {}, user);
  for (const user of [author, helper, helper, buyer])
    await call(
      p + "/comments",
      { body: "A detailed contribution by " + user },
      user,
    );
  for (const c of await call(p + "/comments", undefined, author)) {
    await call(p + "/helpful", { reply: c.id }, a, 403);
    await call(
      p + "/helpful",
      { reply: c.id },
      author,
      c.name === author ? 400 : 200,
    );
  }
  await call(p + "/like", {}, helper);
  assert.equal(await earned(helper), 0);
  for (const expected of [true, false])
    assert.equal((await call(p + "/unlock", {}, buyer)).credited, expected);
  assert.equal(await earned(a), 250);
  assert.equal(await earned(b), 250);
  assert.equal(await earned(helper), 250);
  assert.equal(await earned(author), 150);
  assert.equal(await earned(buyer), 0);
  const split = db.prepare("SELECT * FROM reward_events WHERE post=?").get(id);
  assert.deepEqual(
    [
      split.sharing,
      split.discussion,
      split.author,
      split.platform,
      split.reserve,
    ],
    [500, 250, 150, 100, 0],
  );
  await call("creators/studio/payout", {}, helper);
  assert.equal(await earned(helper), 0);
  await call("creators/studio/payout", {}, helper, 409);
  for (const user of [a, b, buyer])
    await call(p + "/wall", undefined, user, 200, "DELETE");
  await call(p + "/unlock", {}, a);
  assert.equal(await earned(buyer), 375);
  assert.equal(await earned(helper), 375);
  assert.equal(await earned(a), 250);
  for (const c of await call(p + "/comments", undefined, author))
    if (c.helpful)
      await call(
        p + "/helpful?reply=" + c.id,
        undefined,
        author,
        200,
        "DELETE",
      );
  await call(p + "/unlock", {}, b);
  assert.equal(await earned(helper), 375);
  assert.equal(
    db
      .prepare("SELECT sum(reserve) AS res FROM reward_events WHERE post=?")
      .get(id).res,
    750,
  );
});
test("Sponsor accounting conserves every penny and excludes sponsor, viewer and owner", async () => {
  const author = "artist5",
    helper = "helper5",
    sharer = "one5",
    brand = "brand";
  const x = (await call("creators", undefined, author)).items.find(
    (v) => v.caption === "A unique story from the studio",
  );
  const p = "creators/posts/" + x.id;
  await call("creators/studio/join", {}, brand);
  const { id: campaign } = await call(
    "creators/studio/campaign",
    { brand: "Reward demo", copy: "Test ad", budget: 100 },
    brand,
  );
  for (const user of [brand, sharer]) await call(p + "/wall", {}, user);
  const comment = (await call(p + "/comments", undefined, author)).find(
    (x) => x.name === helper,
  );
  await call(p + "/helpful", { reply: comment.id }, author);
  for (let i = 0; i < 4; i++) {
    const who = "guest" + i;
    await call(p + "/start", { campaign }, who);
    db.prepare("UPDATE impressions SET started=? WHERE campaign=?").run(
      Date.now() - 9000,
      campaign,
    );
    for (const ok of [true, false])
      assert.equal((await call(p + "/read", { campaign }, who)).credited, ok);
  }
  const r = db
    .prepare(
      "SELECT sum(sharing) AS a,sum(discussion) AS b,sum(author) AS c,sum(platform) AS d FROM reward_events JOIN sandbox_ledger ON event=id WHERE campaign=?",
    )
    .get(campaign);
  assert.deepEqual([r.a, r.b, r.c, r.d], [10, 5, 3, 2]);
  assert.equal(
    (await call("creators", undefined, brand)).studio.totals.length,
    0,
  );
  for (const row of db.prepare("SELECT * FROM reward_events").all()) {
    const event = db
      .prepare("SELECT gross,net FROM sandbox_ledger WHERE id=?")
      .get(row.event);
    const sum = db
      .prepare(
        "SELECT coalesce(sum(net),0) AS n FROM sandbox_ledger WHERE id LIKE ?",
      )
      .get(row.event + ":%").n;
    assert.equal(sum, row.sharing + row.discussion);
    assert.equal(event.net + sum + row.reserve + row.platform, event.gross);
  }
});

test("Friend requests protect both participants and stay independent of follows",async()=>{
  const profile=async user=>{
    await call("creators/profile",{name:user},user);
    return (await call("creators",undefined,user)).profile.id;
  };
  const a="NorthFriend",b="SouthFriend",c="OtherFriend";
  const x=await profile(a),y=await profile(b);
  await profile(c);
  const act=(who,peer,action,status=200)=>call("creators/friends",{peer,action},who,status);
  const list=async who=>(await call("creators",undefined,who)).friends;
  await act(a,x,"send",400);
  await act(a,y,"send");
  await act(a,y,"send",409);
  await act(b,x,"send",409);
  await act(a,y,"accept",409);
  await act(c,x,"accept",409);
  assert.equal((await list(c)).length,0);
  await act(b,x,"decline");
  await act(a,y,"send");
  await act(a,y,"cancel");
  await act(b,x,"send");
  await act(a,y,"accept");
  for(const user of [a,b]){
    assert.equal((await list(user))[0].accepted,1);
    assert.equal((await call("creators",undefined,user)).stats.followers,0);
  }
  await act(a,y,"remove");
  assert.equal((await list(b)).length,0);
});

test("21N wall sharing applies only to future eligible reads and tip retries are safe",async()=>{
  const [author,member,viewer,sponsor]=["PilotWriter","PilotMember","PilotReader","PilotBrand"];
  for(const user of [author,member,viewer,sponsor]){
    await call("creators/profile",{name:user},user);
    if(user!==viewer) await call("creators/studio/join",{},user);
  }
  const {id}=await call("creators/posts",{caption:"Independent wall sharing verification 21N",topic:"Technology",original:true,ads:true},author);
  const p="creators/posts/"+id;
  const {id:campaign}=await call("creators/studio/campaign",{brand:"Cloud demo",copy:"Trial placement",budget:90},sponsor);
  const state=user=>call("creators",undefined,user);
  const credit=async(user,kind)=>(await state(user)).studio.totals.find(t=>t.kind===kind)?.net??0;
  async function read(user){
    await call(p+"/start",{campaign},user);
    db.prepare("UPDATE impressions SET started=? WHERE campaign=?").run(Date.now()-9000,campaign);
    return (await call(p+"/read",{campaign},user)).credited;
  }
  assert.equal(await read(member),true);
  await call(p+"/wall",{},member);
  assert.equal((await state(member)).stats.sharedByMe,1);
  assert.equal((await state(member)).stats.shares,0);
  assert.equal((await state(author)).stats.shares,1);
  assert.equal(await read(member),false);
  assert.equal(await credit(member,"share"),0);
  assert.equal(await read(viewer),true);
  assert.equal(await credit(member,"share"),3);
  assert.equal(await credit(author,"ad"),2);
  assert.equal((await state(sponsor)).studio.campaigns.find(c=>c.id===campaign).spent,10);
  const tip={amount:200,token:crypto.randomUUID()};
  for(const expected of [true,false]) assert.equal((await call(p+"/tip",tip,viewer)).credited,expected);
  assert.equal(await credit(author,"tip"),160);
});

test("Campaign earnings reservation, payout isolation, 5p spend, release and repeat actions",async()=>{
 const user="SponsorTrial",other="CreatorTrial",guest="GuestTrial";
 for(const u of [user,other,guest]){
   await call("creators/profile",{name:u},u);
   await call("creators/studio/join",{},u);
 }
 const studio=(a,d,status=200,u=user)=>call("creators/studio/"+a,d,u,status);
 const balance=async()=> (await call("creators",undefined,user)).studio.totals.reduce((s,x)=>s+x.net,0);
 const draft={token:crypto.randomUUID(),method:"earnings",budget:90,brand:"Studio",copy:"Test campaign"};
 const {id}=await studio("quote",draft);
 await studio("confirm",{id},409);
 await studio("confirm",{id},404,other);
 const post=await call("creators/posts",{caption:"First test reservation project",original:true,topic:"Design"},user);
 await call("creators/posts/"+post.id+"/tip",{token:crypto.randomUUID(),amount:400},other);
 assert.equal(await balance(),320);
 for(let i=0;i<2;i++)await studio("confirm",{id});
 assert.equal(await balance(),230);
 const space=await call("creators/posts",{caption:"Another test placement for refunds",original:true,topic:"Arts",ads:true},other);
 const p="creators/posts/"+space.id;
 await call(p+"/start",{campaign:id},guest);
 db.prepare("UPDATE impressions SET started=? WHERE campaign=?").run(Date.now()-9000,id);
 await call(p+"/read",{campaign:id},guest);
 for(let i=0;i<2;i++)await studio("close",{id});
 assert.equal(await balance(),315);
 await studio("toggle",{id,active:true},404);
 await studio("payout",{});
 assert.equal(await balance(),0);
 const next=await studio("quote",{...draft,token:crypto.randomUUID()});
 await studio("confirm",{id:next.id},409);
});
test("Test USDC checkout rejects partial, failed, expired and repeated credits",async()=>{
 const u="SponsorTrial";
 for(const state of ["failed","partial","expired","pending","active"]){
   const o=await call("creators/studio/quote",{method:"crypto",brand:"Crypto pilot",copy:"Test stablecoin",budget:90,token:crypto.randomUUID()},u);
   assert.equal(o.units,1125000);
   if(state==="expired")db.prepare("UPDATE ad_orders SET expires=0 WHERE id=?").run(o.id);
   for(let i=0;i<2;i++){
     const r=await call("creators/studio/confirm",{id:o.id,simulate:["failed","pending"].includes(state)?state:"paid",units:state==="partial"?2:o.units},u);
     assert.equal(r.state,state);
   }
   assert.equal(db.prepare("SELECT count(*) AS n FROM campaigns WHERE id=?").get(o.id).n,state==="active"?1:0);
 }
});
test("Stripe test checkout rejects live responses, amount changes and duplicate activations",async()=>{
 const user="SponsorTrial",path="creators/studio/",data={token:crypto.randomUUID(),method:"stripe",budget:90,brand:"Provider",copy:"Preview"};
 await call(path+"quote",data,user,409);
 const before=global.fetch;
 env.STRIPE_KEY="sk_test_mock";
 try{
  const {id}=await call(path+"quote",data,user);
  const receipt={id:"cs_test_mock",livemode:false,client_reference_id:id,mode:"payment",currency:"gbp",amount_total:90,status:"complete",payment_status:"paid"};
  global.fetch=async(url,init)=>{assert.ok(url.startsWith("https://api.stripe.com/v1/checkout/sessions"));return Response.json(init.method==="POST"?{...receipt,url:"https://checkout.stripe.com/test"}:receipt)};
  assert.equal((await call(path+"confirm",{id},user)).url,"https://checkout.stripe.com/test");
  receipt.livemode=true;await call(path+"confirm",{id},user,409);
  receipt.livemode=false;receipt.amount_total=10;await call(path+"confirm",{id},user,409);
  receipt.amount_total=90;
  for(let i=0;i<2;i++)assert.equal((await call(path+"confirm",{id},user)).state,"active");
  assert.equal(db.prepare("SELECT count(*) AS n FROM campaigns WHERE id=?").get(id).n,1);
 }finally{global.fetch=before;delete env.STRIPE_KEY}
});

test("Only current friends can send and read messages, and saved posts stay private",async()=>{
 const a="NorthFriend",b="SouthFriend",c="OtherFriend";
 const state=u=>call("creators",undefined,u),peer=(await state(b)).profile.id,x=(await state(a)).profile.id
 await call("creators/friends",{peer,action:"send"},a)
 await call("creators/chat",{peer},a,403)
 await call("creators/friends",{peer:x,action:"accept"},b)
 const msg={peer,body:"Test message",token:crypto.randomUUID()}
 await call("creators/chat",msg,a);await call("creators/chat",msg,a)
 assert.equal((await state(b)).friends[0].unread,1)
 assert.equal((await call("creators/alerts",undefined,b)).messages,1)
 assert.equal((await call("creators/alerts",undefined,c)).messages,0)
 await call("creators/chat",{peer},c,403)
 assert.equal((await call("creators/chat",{peer:x},b)).length,1)
 assert.equal((await call("creators/alerts",undefined,b)).messages,0)
 assert.equal((await state(b)).friends[0].unread,0)
 await call("creators/friends",{peer,action:"remove"},a)
 await call("creators/chat",{peer},a,403)
 const post=(await state(a)).items[0].id
 await call("creators/bookmark",{post,save:true},a)
 assert.deepEqual((await state(a)).saved,[post])
 assert.deepEqual((await state(b)).saved,[])
})

test("Only invited viewers can request the floor, only the host approves, and one guest must consent",async()=>{
 const a="LiveHost",b="LiveArtist",c="LiveViewer",d="LiveThird"
 for(const name of [a,b,c,d,"LiveFourth"])await call("creators/profile",{name},name)
 const host=(await call("creators",undefined,a)).profile.id
 const signal=(action,user,id,status=200,extra={})=>call("creators/calls",{action,id,...extra},user,status)
 async function invite(name,status=200){
  const peer=(await call("creators",undefined,name)).profile.id
  await call("creators/friends",{peer,action:"send"},a)
  await call("creators/friends",{peer:host,action:"accept"},name)
  return signal("invite",a,undefined,status,{peer,mode:"broadcast",allowGuest:true,offer:"offer"})
 }
 const {id}=await invite(b),second=(await invite(c)).id
 await invite(d);await invite("LiveFourth",409)
 await signal("request",b,id,409)
 for(const [who,key] of [[b,id],[c,second]])await signal("answer",who,key,200,{answer:"answered"})
 await signal("request",c,id,404)
 await signal("request",a,id,409)
 await signal("publish",b,id,409)
 await signal("request",b,id)
 await signal("approve",b,id,409)
 await signal("approve",a,id)
 await signal("publish",a,id,409)
 await signal("request",c,second)
 await signal("approve",a,second,409)
 await signal("publish",b,id)
 assert.equal((await signal("check",a,id)).stage,"live")
 await signal("dismiss",a,id)
 await signal("publish",b,id,409)
 await signal("request",b,id,409)
 await signal("approve",a,second)
 await signal("dismiss",c,second)
 assert.equal((await signal("check",a,second)).stage,"closed")
 await signal("leave",a,second)
 await signal("check",c,second,404)
})
test("Invited broadcasts protect signalling and end on friendship removal",async()=>{
 const a="NorthFriend",b="SouthFriend",c="OtherFriend";
 const x=(await call("creators",undefined,a)).profile.id,peer=(await call("creators",undefined,b)).profile.id;
 const signal=(action,user,data={},status=200)=>call("creators/calls",{action,...data},user,status)
 const invite={mode:"broadcast",peer,offer:"local offer"}
 await signal("invite",a,invite,403)
 await call("creators/friends",{peer,action:"send"},a)
 await call("creators/friends",{peer:x,action:"accept"},b)
 const {id}=await signal("invite",a,invite)
 await signal("invite",b,{mode:"video",peer:x,offer:"reverse offer"},409)
 assert.equal((await signal("list",a)).length,0)
 assert.equal((await signal("list",b))[0].id,id)
 assert.equal((await signal("list",c)).length,0)
 await signal("check",c,{id},404)
 await signal("answer",a,{id,answer:"secret"},409)
 await signal("answer",b,{id,answer:"accepted"})
 assert.equal((await signal("check",a,{id})).answer,"accepted")
 await call("creators/friends",{peer,action:"remove"},a)
 await signal("check",b,{id},404)
})
test("Shop validates quotes, scopes records and replays order references",async()=>{
 const token=crypto.randomUUID(),lines=[{id:"express",option:"Morning",qty:2}],payload={token,lines,total:998}
 await call("shop/save",{items:["express"]},"buyer")
 await call("shop/order",{...payload,total:1},"buyer",409)
 for(const part of [{qty:11},{option:"Bad"}])await call("shop/order",{...payload,lines:[{...lines[0],...part}]},"buyer",400)
 for(let i=0;i<2;i++)assert.equal((await call("shop/order",payload,"buyer")).id,token)
 const own=await call("shop",undefined,"buyer")
 assert.equal(own.orders.length,1)
 assert.match(own.orders[0].quoteReference,/^MKT(-[A-F0-9]{4}){4}$/)
 assert.deepEqual(own.saved,["express"])
 assert.deepEqual(await call("shop",undefined,"other"),{orders:[],saved:[]})
 await call("shop/cancel",{id:token},"other",404)
 assert.equal((await call("shop/cancel",{id:token},"buyer")).status,"Cancelled")
})
test("Marketplace checkout verifies tenant, total, signed settlement and replay",async()=>{
 const before=global.fetch,id=crypto.randomUUID(),owner="shopper"
 const session={id:"cs_test_123",url:"https://checkout.stripe.com/c/pay/test",client_reference_id:owner,amount_total:499,currency:"gbp",livemode:false,mode:"payment",metadata:{purpose:"marketplace",order:id}}
 await call("shop/order",{token:id,lines:[{id:"express",option:"Morning",qty:1}],total:499},owner)
 await call("shop/checkout",{id},owner,409)
 let requests=0
 try{
 env.STRIPE_KEY="sk_test_mock"
 global.fetch=async(url,opts)=>{
  requests++
  assert.equal(opts.body.get("line_items[0][price_data][unit_amount]"),"499")
  return Response.json({...session,livemode:requests===1})
 }
 await call("shop/checkout",{id},"stranger",404)
 await call("shop/checkout",{id},owner,409)
 for(let i=0;i<2;i++)assert.equal((await call("shop/checkout",{id},owner)).url,session.url)
 assert.equal(requests,2)
 await call("shop/cancel",{id},owner,409)
 async function notify(change){
 const event={id:"evt_shop",livemode:false,type:"checkout.session.completed",data:{object:{...session,payment_status:"paid",status:"complete",...change}}}
 const t=Math.floor(Date.now()/1000)
 const h=createHmac("sha256",env.STRIPE_SECRET).update(t+"."+JSON.stringify(event)).digest("hex")
 return call("webhooks/billing",event,"",200,"POST",{"stripe-signature":"t="+t+",v1="+h})
 }
 for(const change of [{amount_total:1},{id:"other"},{currency:"usd"},{payment_status:"unpaid"},{livemode:true}])assert.equal(await notify(change),false)
 assert.equal((await notify({})).received,true)
 assert.equal(await notify({}),false)
 assert.equal((await call("shop",undefined,owner)).orders[0].status,"Test paid")
 }finally{global.fetch=before;delete env.STRIPE_KEY}
})
const requestJob=()=>({id:crypto.randomUUID(),zone:"BD7",kind:"Shopping",items:"Milk",from:"Example shop",to:"Example door",limit:2000})
const board=user=>call("local",undefined,user)
test("Shopping Call protects private details, budget, approval and handover",async()=>{
 const input=requestJob(),{id}=input
 for(const user of ["client","rider","otherRider"])await call("local/register",{name:user,zone:"BD7"},user)
 await call("local/create",input,"client")
 await call("local/create",input,"client")
 const {jobs}=await board("client")
 assert.equal(jobs.length,1)
 const {invite}=jobs[0]
 assert.equal(jobs[0].pin,undefined)
 assert.deepEqual((await board("rider")).pool,[])
 await call("local/accept",{id,invite},"client",403)
 await call("local/accept",{id},"rider",403)
 await call("local/accept",{id,invite},"rider")
 await call("local/accept",{id,invite},"otherRider",409)
 assert.equal((await board("rider")).jobs[0].pin,undefined)
 await call("local/quote",{id,cost:2001,rev:1},"rider",400)
 await call("local/quote",{id,cost:1599,rev:1},"rider")
 await call("local/collected",{id,rev:2},"rider",409)
 await call("local/approve",{id,total:1,rev:2},"client",409)
 await call("local/approve",{id,total:2098,rev:2},"rider",409)
 await call("local/approve",{id,total:2098,rev:2},"client")
 await call("local/approve",{id,total:2098,rev:2},"client",409)
 await call("local/collected",{id,rev:3},"rider")
 await call("local/deliver",{id,rev:4,pin:"bad"},"rider",409)
 const {pin}= (await board("client")).jobs[0]
 assert.match(pin,/^[a-f0-9]{8}$/)
 await call("local/deliver",{id,rev:4,pin},"rider")
 assert.equal((await board("client")).jobs[0].pin,undefined)
 assert.equal((await board("client")).jobs[0].state,"Delivered")
})
test("Pickup board is staff-only and district scoped. Cancellation blocks acceptance",async()=>{
 env.LOCAL_COURIERS="driver"
 try{
 const input={...requestJob(),kind:"Pickup",limit:0},id=input.id
 await call("local/create",input,"sender")
 await call("local/register",{name:"Driver",zone:"BD1"},"driver")
 assert.equal((await board("driver")).pool.length,0)
 await call("local/accept",{id},"driver",403)
 await call("local/register",{name:"Driver",zone:"BD7"},"driver")
 const listing=(await board("driver")).pool.find(x=>x.id===id)
 assert.deepEqual(listing,{id,kind:"Pickup",zone:"BD7",limit:0,fee:299})
 await call("local/accept",{id},"driver")
 assert.equal((await board("sender")).jobs[0].total,299)
 await call("local/cancel",{id,rev:1},"sender")
 await call("local/accept",{id},"driver",409)
 }finally{delete env.LOCAL_COURIERS}
})
test("Local test checkout checks signature, amount, reference and reuse of saved card customer",async()=>{
 const before=global.fetch
 let customers=0
 env.STRIPE_KEY="sk_test_mock"
 try{
 global.fetch=async(url,opts)=>{
 if(url.endsWith("/customers")){customers++;return Response.json({id:"cus_test",livemode:false})}
 assert.equal(opts.body.get("saved_payment_method_options[payment_method_save]"),"enabled")
 assert.equal(opts.body.get("customer"),"cus_test")
 return Response.json({id:"cs_test_local",url:"https://checkout.stripe.com/c/pay/mock",customer:"cus_test",currency:"gbp",amount_total:299,livemode:false})
 }
 await call("local/register",{name:"Driver",zone:"BD7"},"worker8")
 for(let i=0;i<2;i++){
 const input={...requestJob(),kind:"Pickup",limit:0},id=input.id
 await call("local/create",input,"customer8")
 const job=(await board("customer8")).jobs.find(j=>j.id===id)
 await call("local/accept",{id,invite:job.invite},"worker8")
 const status=()=>call("local/track",{trackingNumber:job.trackingNumber},"customer8")
 const {quoteReference}=await status()
 assert.match(quoteReference,/^SHP(-[A-F0-9]{4}){4}-1$/)
 await call("local/approve",{id,rev:1,total:299},"customer8")
 await call("local/receipt",{id},"worker8",404)
 const notify=async amount_total=>{
 const event={id:"evt_order",type:"checkout.session.completed",livemode:false,data:{object:{metadata:{order:id,purpose:"local"},amount_total,client_reference_id:"customer8",customer:"cus_test",mode:"payment",status:"complete",payment_status:"paid",currency:"gbp",id:"cs_test_local",livemode:false}}}
 const t=Math.floor(Date.now()/1000),h=createHmac("sha256",env.STRIPE_SECRET).update(t+"."+JSON.stringify(event)).digest("hex")
 return call("webhooks/billing",event,"",200,"POST",{"stripe-signature":"t="+t+",v1="+h})
 }
 assert.equal(await notify(1),false)
 assert.equal(await notify(299),true)
 assert.equal(await notify(299),false)
 assert.equal((await status()).quoteReference,quoteReference)
 }
 assert.equal(customers,1)
 }finally{global.fetch=before;delete env.STRIPE_KEY}
})

test("Shopping price review withdraws old approval and records revised totals",async()=>{
 const input=requestJob(),{id}=input
 await call("local/create",input,"buyer24")
 await call("local/register",{name:"Tester",zone:"BD7"},"shopper24")
 const {invite}=(await board("buyer24")).jobs[0]
 await call("local/accept",{id,invite},"shopper24")
 await call("local/quote",{id,cost:1500,rev:1},"shopper24")
 const first=(await board("buyer24")).jobs[0]
 assert.match(first.quoteReference,/^SHP(-[A-F0-9]{4}){4}-2$/)
 const review={id,rev:2,reason:"Review substitutions"}
 await call("local/reprice",review,"shopper24",409)
 await call("local/reprice",review,"buyer24")
 await call("local/approve",{id,rev:2,total:1999},"buyer24",409)
 const job=(await board("shopper24")).jobs[0]
 assert.equal(job.total,null)
 assert.equal(job.quoteReference,undefined)
 assert.equal(job.history[2].quoteReference,first.quoteReference)
 assert.equal(job.reason,review.reason)
 assert.equal(job.invite,undefined)
 await call("local/quote",{id,cost:1100,rev:3},"shopper24")
 await call("local/approve",{id,rev:4,total:1599},"buyer24")
 const final=(await board("buyer24")).jobs[0]
 assert.equal(final.trackingNumber,first.trackingNumber)
 assert.notEqual(final.quoteReference,first.quoteReference)
 assert.equal(final.quoteReference,final.history[4].quoteReference)
 assert.equal(final.quoteReference,(await board("shopper24")).jobs[0].quoteReference)
 assert.deepEqual(final.history.map(x=>x.state),["Open","Accepted","Quoted","Accepted","Quoted","Approved"])
 assert.deepEqual(final.history.filter(x=>x.total).map(x=>x.total),[1999,1599])
})
test("Tracking is private, stays stable through handover and excludes credentials",async()=>{
 const owner="trackOwner",driver="trackDriver",outsider="trackOther"
 const input={...requestJob(),kind:"Pickup",limit:0,tracking:"fake"},id=input.id
 await call("local/create",input,owner)
 const first=(await board(owner)).jobs[0],trackingNumber=first.trackingNumber
 assert.match(trackingNumber,/^KIN(-[A-F0-9]{4}){4}$/)
 const track=(user,status=200)=>call("local/track",{trackingNumber:trackingNumber.toLowerCase().replaceAll("-"," ")},user,status)
 assert.equal((await track(owner)).state,"Open")
 await track(driver,404)
 await call("local/track",{trackingNumber:first.invite},owner,400)
 await call("local/register",{name:"Test",zone:"BD7"},driver)
 await call("local/accept",{id,invite:first.invite},driver)
 assert.equal((await track(driver)).quoteReference,(await track(owner)).quoteReference)
 await call("local/approve",{id,total:299,rev:1},owner)
 await call("local/collected",{id,rev:2},driver)
 const {pin}=(await board(owner)).jobs[0]
 const progress=await track(driver)
 assert.deepEqual(Object.keys(progress).sort(),["history","kind","quoteReference","state","trackingNumber"])
 assert.equal(progress.state,"On the way")
 assert.ok(!JSON.stringify(progress).includes(first.invite)&&!JSON.stringify(progress).includes(pin))
 await track(outsider,404)
 await call("local/deliver",{id,rev:3,pin},driver)
 assert.equal((await track(owner)).state,"Delivered")
 assert.equal((await track(driver)).trackingNumber,trackingNumber)
})
test("Existing delivery records receive unique numbers without changing their revision",async()=>{
 const owner="existingOwner"
 for(let i=0;i<2;i++){
  const input=requestJob()
  await call("local/create",input,owner)
  db.prepare("UPDATE local_jobs SET body=json_remove(body,'$.tracking') WHERE id=?").run(input.id)
 }
 const {jobs}=await board(owner)
 assert.equal(new Set(jobs.map(job=>job.trackingNumber)).size,2)
 assert.deepEqual((await board(owner)).jobs,jobs)
 for(const {trackingNumber,rev} of jobs){
  assert.equal(rev,0)
  assert.equal((await call("local/track",{trackingNumber},owner)).trackingNumber,trackingNumber)
 }
})
test("Revised prices retain their original reference after older history rolls off",async()=>{
 const input=requestJob(),{id}=input
 await call("local/create",input,"repeatBuyer")
 const {invite,trackingNumber}=(await board("repeatBuyer")).jobs[0]
 await call("local/register",{name:"Shopper",zone:"BD7"},"repeatShopper")
 await call("local/accept",{id,invite},"repeatShopper")
 const issued=[]
 for(let rev=1;rev<34;rev+=2){
  if(rev>1)await call("local/reprice",{id,rev:rev-1,reason:"Check the price"},"repeatBuyer")
  await call("local/quote",{id,rev,cost:1000},"repeatShopper")
  issued.push((await call("local/track",{trackingNumber},"repeatBuyer")).quoteReference)
 }
 assert.equal(new Set(issued).size,17)
 const latest=(await board("repeatShopper")).jobs[0]
 assert.equal(latest.trackingNumber,trackingNumber)
 assert.deepEqual(latest.history.filter(h=>h.quoteReference).map(h=>h.quoteReference),issued.slice(-15))
 const byQuote=(trackingNumber,user="repeatBuyer",status=200)=>call("local/track",{trackingNumber},user,status)
 const result=await byQuote(issued.at(-1).toLowerCase().replaceAll("-"," "))
 assert.deepEqual(result.matchedQuote,{reference:issued.at(-1),current:true,total:1499})
 assert.equal(result.trackingNumber,trackingNumber)
 const old=await byQuote(issued[2],"repeatShopper")
 assert.deepEqual(old.matchedQuote,{reference:issued[2],current:false,total:1499})
 assert.ok(!JSON.stringify(old).includes(invite))
 await byQuote(issued[0],"repeatBuyer",404)
 await byQuote(issued.at(-1),"differentBuyer",404)
 await byQuote(issued.at(-1).replace(/-\d+$/,"-99"),"repeatBuyer",404)
 await byQuote(issued.at(-1).replace(/-\d+$/,"-034"),"repeatBuyer",400)
})
test("Shopping help escalates delivery issues and filters private invitations",async()=>{
 const {answer,sensitive}=await import("../app/support/answers.ts")
 assert.ok(answer("late delivery").handoff)
 assert.ok(answer("wrong item").handoff)
 assert.ok(sensitive(crypto.randomUUID()+".abcdef1234567890"))
 assert.ok(sensitive("handover code: 1234abcd"))
 assert.equal(sensitive("Shopping Call request ab12cd34 — I need help with delivery"),false)
})
test("Courier reviews require an administrator and current profile",async()=>{
 const staff="operator",id="driver2"
 const review=body=>call("admin/operations",body,staff)
 await call("admin/operations",undefined,staff,403)
 env.ADMIN_ID=staff
 try{
  for(const user of [staff,id])await call("local/register",{name:"Sam",zone:"BD7"},user)
  const input={id,name:"Sam",area:"BD7",seq:0,approve:true}
  await call("admin/operations",input,id,403)
  await call("admin/operations",{...input,id:staff},staff,403)
  const row=(await review(input)).review.find(r=>r.id===id)
  assert.equal(row.status,"Approved")
  assert.equal((await call("local",undefined,id)).approved,true)
  await call("admin/operations",input,staff,409)
  await call("local/register",{name:"Samuel",zone:"BD7"},id)
  assert.equal((await call("local",undefined,id)).approved,false)
  const pending=(await review()).review.find(r=>r.id===id)
  await review({...pending,approve:false})
  assert.equal((await review()).review.find(r=>r.id===id).status,"Suspended")
 }finally{delete env.ADMIN_ID}
})

test("creative briefs are private, gated on save and removable after expiry",async()=>{
 const brief={idea:"Launch",caption:"Studio notes",format:"Script"}
 await call("creative",undefined,"",401)
 await call("creative",brief,"one",404)
 try{
  env.creativeAccess=async()=>false
  await call("creative",brief,"one",403)
  env.creativeAccess=async()=>true
  await call("creative",{...brief,publish:true},"one",400)
  await call("creative",brief,"one")
  assert.equal((await call("creative",undefined,"two")).draft,null)
  env.creativeAccess=async()=>false
  assert.equal((await call("creative",undefined,"one")).draft.caption,brief.caption)
  await call("creative",brief,"one",403)
  await call("creative",undefined,"one",200,"DELETE")
  assert.equal((await call("creative",undefined,"one")).draft,null)
 }finally{delete env.creativeAccess}
})

test("plan controls reject spoofed grants, retain evidence and isolate team reports",async()=>{
 const {allowance,defaults}=await import("../app/lib/business-settings.ts")
 const limits=tier=>allowance(defaults(),tier)
 const owner="tier-test",other="seat-test"
 try{
  env.limits=limits("essential")
  const device=(await call("devices",{label:"one"},owner)).id
  await call("devices",{label:"two",plan:"premium"},owner,409)
  const {key}=await call("devices/"+device+"/pair",{},owner)
  const bytes=readFileSync("tests/test.webm")
  const x=await call("uploads/init",{device,key,sequence:10,bytes:bytes.length,sha256:await hash(bytes),capture:Date.now()},owner)
  await call("uploads/"+x.id+"/bytes",bytes,owner,200,"PUT",{"x-ticket":x.ticket,"x-device":key,"content-length":String(bytes.length),"content-type":"video/webm"})
  const clip=await call("uploads/"+x.id+"/complete",{key},owner)
  assert.ok(Math.abs(clip.until-Date.now()-7*86400000)<5000)
  await call("company",undefined,owner,403)
  await call("arrival-id/profile",{name:"Test"},owner,200,"PUT")
  await call("arrival-id/consents",{recipient:"test",hours:168},owner,403)
  env.limits=limits("professional")
  assert.equal((await call("company",undefined,owner)).trend,undefined)
  await call("team",{label:"unit",recipient:await hash(other)},owner,403)
  env.limits=limits("premium")
  env.teamSeats=async id=>id===owner?5:0
  const {id}=await call("team",{label:"unit",recipient:await hash(other)},owner)
  for(let n=1;n<5;n++)await call("team",{label:"unit",recipient:await hash(other+n)},owner)
  await call("team",{label:"extra",recipient:await hash("extra")},owner,409)
  assert.ok((await call("company",undefined,owner)).trend)
  env.limits=limits(null)
  assert.equal((await call("company/"+id,undefined,other)).incidents,0)
  await call("company/"+id,undefined,"stranger",403)
  await call("evidence/"+x.id,undefined,other,404)
  await call("team/"+id,undefined,owner,200,"DELETE")
  await call("company/"+id,undefined,other,403)
  await call("devices/"+device+"/pair",{},owner,403)
  await call("devices",{label:"upgrade"},owner,409)
  await call("billing/checkout",{plan:"Business"},owner,410)
  assert.equal((await call("evidence/"+x.id,undefined,owner)).until,clip.until)
  await call("settings",{delete:true},owner)
  await call("evidence/"+x.id,undefined,owner,200,"DELETE")
 }finally{delete env.limits;delete env.teamSeats}
})

test("studio queue freezes approval, checks entitlement and prevents early, duplicate and cross-account dispatch",async()=>{
 const owner="studio-publisher",other="studio-stranger"
 await call("creators/profile",{name:"Pilot Author"},owner)
 await call("creators/profile",{name:"Pilot Visitor"},other)
 const input={caption:"This is my original blue clothing showcase for the new season",original:true,approved:true,due:0}
 const path="creators/schedule"
 try{
  env.creativeAccess=async()=>false
  await call(path,input,owner,403)
  env.creativeAccess=async()=>true
  await call(path,{...input,approved:false},owner,400)
  const later=await call(path,{...input,due:Date.now()+60000},owner)
  await call(path+"/"+later.id,{dispatch:true},owner,409)
  await call(path+"/"+later.id,undefined,other,404,"DELETE")
  await call(path+"/"+later.id,undefined,owner,200,"DELETE")
  const entry=await call(path,input,owner)
  const target=path+"/"+entry.id
  assert.equal((await call(path,undefined,other)).queue.length,0)
  await call(target,{dispatch:true},other,404)
  env.creativeAccess=async()=>false
  await call(target,{dispatch:true},owner,403)
  env.creativeAccess=async()=>true
  await call(target,{dispatch:true,caption:"modified",price:1200,ads:true},owner)
  await call(target,{dispatch:true},owner,404)
  const result=await call(path,undefined,owner)
  assert.equal(result.queue.length,0)
  assert.equal(result.stats.posts,1)
  assert.ok((await call("creators",undefined,owner)).items.some(x=>x.caption==="AI-assisted · "+input.caption))
 }finally{delete env.creativeAccess}
})

test("partner rehearsal isolates recipient and account and cannot claim travel approval",async()=>{
 const user="traveller",recipient="Demo seaport"
 await call("arrival-id/profile",{name:"Alias only"},user,200,"PUT")
 await call("arrival-id/profile",{name:"Alias only",creditScore:100},user,400,"PUT")
 await call("arrival-id/consents",{recipient,attributes:["bank account"]},user,400)
 const g=await call("arrival-id/consents",{recipient,hours:1,attributes:["check status"]},user)
 const payload={recipient,consent:g.id}
 await call("gateway/partner-preview",payload,"another",404)
 await call("gateway/partner-preview",{...payload,recipient:"Demo airline"},user,403)
 await call("gateway/partner-preview",{...payload,bankDetails:"test"},user,400)
 const response=await call("gateway/partner-preview",payload,user)
 assert.deepEqual(response,{sandbox:true,recipient,purpose:"Gateway referral",expires:g.expires,fields:["check status"],identityVerified:false,checkIn:false,borderClearance:false,transmission:"none"})
 await call("arrival-id/consents/"+g.id,undefined,user,200,"DELETE")
 await call("gateway/partner-preview",payload,user,403)
})

test("trial quote checks ownership, rejects supplied totals and leaves the order untouched",async()=>{
 const token=crypto.randomUUID(),buyer="quoteBuyer"
 await call("shop/order",{token,lines:[{id:"express",qty:1,option:"Morning"}],total:499},buyer)
 const before=await call("shop",undefined,buyer)
 await call("shop/quote",{id:token},"quoteOther",404)
 await call("shop/quote",{id:token,total:1},buyer,400)
 const now=Date.now()
 const result=await call("shop/quote",{id:token},buyer)
 assert.equal(result.simulation,true)
 assert.match(result.quoteReference,/^PAY(-[A-F0-9]{4}){4}$/)
 assert.notEqual(result.quoteReference,(await call("shop/quote",{id:token},buyer)).quoteReference)
 assert.ok(result.expires>=now+120000&&result.expires<=Date.now()+120000)
 assert.deepEqual(result.rows.map(row=>[row.coin,row.cost]),[["BTC",499],["ETH",499]])
 assert.deepEqual(await call("shop",undefined,buyer),before)
 await call("shop/cancel",{id:token},buyer)
 await call("shop/quote",{id:token},buyer,409)
})

test("recognition is account-bound, counts distinct authors, and respects time and revocation",async()=>{
 const users=["origin26","second26","helper26","other26"]
 const [author,second,member,other]=users
 for(const name of users)await call("creators/profile",{name},name)
 const summary=(user,days=30)=>call("creators/recognition?days="+days,undefined,user)
 const expectCounts=async(user,days,counts)=>{
  const data=await summary(user,days)
  assert.deepEqual(Object.keys(data).sort(),["asOf","authors","days","posts","replies"])
  assert.deepEqual([data.days,data.authors,data.posts,data.replies],[days,...counts])
 }
 const add=async(name,caption)=>{
  const {id}=await call("creators/posts",{caption,topic:"Arts",original:true},name)
  const path="creators/posts/"+id
  await call(path+"/comments",{body:"Personal reply for "+caption},member)
  const [reply]=await call(path+"/comments",undefined,name)
  for(let n=0;n<2;n++)await call(path+"/helpful",{reply:reply.id},name)
  return [path,reply.id]
 }
 const [path,id]=await add(author,"First garden watercolour project")
 await add(author,"Another chapter about my painting")
 const [last]=await add(second,"Capturing a sunrise with new brushes")
 await expectCounts(member,30,[2,3,3])
 await expectCounts(other,30,[0,0,0])
 assert.equal((await call("creators/recognition?owner="+member,undefined,other)).authors,0)
 for(const value of ["0","-1","365","30&days=7","7.0"])
  await call("creators/recognition?days="+value,undefined,member,400)
 await call("creators/recognition",{points:5},member,405)
 db.prepare("UPDATE helpful_replies SET marked=? WHERE reply=?").run(Date.now()-40*86400000,id)
 await expectCounts(member,7,[2,2,2])
 await expectCounts(member,90,[2,3,3])
 await call(last,undefined,second,200,"DELETE")
 await expectCounts(member,30,[1,1,1])
 await call(path+"/helpful?reply="+id,undefined,author,200,"DELETE")
 await expectCounts(member,90,[1,1,1])
 assert.deepEqual((await call("creators",undefined,member)).studio.totals,[])
})

test("administrator reviews repeat marks and mutual recognition without identities",async()=>{
 const users=["artist27","writer27","staff27"]
 for(const name of users)await call("creators/profile",{name},name)
 const [artist,writer,staff]=users
 const path="admin/recognition"
 await call(path,undefined,staff,403)
 env.ADMIN_ID=staff
 try{
  await call(path,undefined,writer,403)
  await call(path,{},staff,405)
  const read=()=>call(path,undefined,staff)
  const before=await read()
  const submit=async(name,helper,caption,n)=>{
   const {id}=await call("creators/posts",{caption,topic:"Arts",original:true},name)
   const p="creators/posts/"+id
   for(let i=0;i<n;i++)await call(p+"/comments",{body:"Suggestion number "+i},helper)
   for(const c of await call(p+"/comments",undefined,name))await call(p+"/helpful",{reply:c.id},name)
   return p
  }
  const p=await submit(artist,writer,"Charcoal landscape supplies and sketch practice",5)
  await submit(writer,artist,"Textile patterns and woodblock printing",1)
  const result=await read()
  assert.deepEqual(Object.keys(result).sort(),["asOf","clustered","marks","mutual","pairs"])
  for(const [k,n] of Object.entries({pairs:2,marks:6,mutual:1,clustered:1}))assert.equal(result[k]-before[k],n)
  await call(p,undefined,artist,200,"DELETE")
  const after=await read()
  assert.equal(after.clustered,before.clustered)
  assert.equal(after.mutual,before.mutual)
 }finally{delete env.ADMIN_ID}
})

test("Express reserves capacity, settles once and recovers from a failed dispatch",async()=>{
 const previous={fetch:global.fetch,admin:env.ADMIN_ID,key:env.STRIPE_KEY}
 const buyer="express-buyer",courier="express-courier",admin="dispatch-admin"
 const lines=[{id:"jacket",qty:1,option:"M · 100 cm"},{id:"express",qty:1,option:"Afternoon"}]
 const input=()=>({token:crypto.randomUUID(),lines,destination:"Demo parcel desk",total:6899})
 const orders=async()=> (await call("shop",undefined,buyer)).orders
 const delivery=async id=>(await board(buyer)).jobs.find(j=>j.id===id)
 async function book(order) {
   const id=order.token
   await call("shop/order",order,buyer)
   const session={id:"cs_test_"+id.replaceAll("-",""),url:"https://checkout.stripe.com/c/pay/test",client_reference_id:buyer,amount_total:order.total,currency:"gbp",livemode:false,mode:"payment",metadata:{purpose:"marketplace",order:id}}
   global.fetch=async()=>Response.json(session)
   await call("shop/checkout",{id},buyer)
   return async (status=200,expired=false)=>{
    const event={id:"evt_"+id,livemode:false,type:"checkout.session."+(expired?"expired":"completed"),data:{object:{...session,payment_status:expired?"unpaid":"paid",status:expired?"expired":"complete"}}}
    const t=Math.floor(Date.now()/1000)
    const h=createHmac("sha256",env.STRIPE_SECRET).update(t+"."+JSON.stringify(event)).digest("hex")
    return call("webhooks/billing",event,"",status,"POST",{"stripe-signature":"t="+t+",v1="+h})
   }
 }
 try{
   env.STRIPE_KEY="sk_test_fake"
   env.ADMIN_ID=admin
   const order=input()
   await call("shop/order",{...order,destination:"Unknown"},buyer,400)
   await call("shop/order",{...order,lines:[...lines,{...lines[1],option:"Morning"}],total:7398},buyer,400)
   await call("local/register",{name:"Sample courier",zone:"BD7"},courier)
   const notify=await book(order)
   await call("shop/order",{...order,destination:"Demo reception"},buyer,409)
   for(let i=0;i<4;i++)await call("local/create",requestJob(),buyer)
   const extra=input()
   await call("shop/order",extra,buyer)
   await call("shop/checkout",{id:extra.token},buyer,409)
   await call("local/create",requestJob(),buyer,409)
   db.exec("CREATE TEMP TRIGGER dispatch_error BEFORE INSERT ON local_jobs WHEN NEW.owner='express-buyer' BEGIN SELECT RAISE(ABORT,'Simulated failure');END")
   try {await notify(503)}finally{db.exec("DROP TRIGGER dispatch_error")}
   assert.equal((await orders()).find(o=>o.id===order.token).status,"Awaiting test payment")
   assert.equal((await board(buyer)).jobs.length,4)
   assert.equal((await notify()).received,true)
   assert.equal(await notify(),false)
   assert.equal(await notify(200,true),false)
   const settled=(await orders()).find(o=>o.id===order.token)
   assert.equal(settled.status,"Test paid")
   assert.deepEqual(Object.keys(settled.delivery).sort(),["state","trackingNumber"])
   assert.equal((await board(buyer)).jobs.length,5)
   const id=settled.deliveryId,first=await delivery(id)
   assert.equal(first.to,order.destination)
   assert.equal(first.window,"Afternoon")
   assert.equal(first.marketQuote,settled.quoteReference)
   assert.match(first.items,/City jacket/)
   assert.equal(first.trackingNumber,settled.delivery.trackingNumber)
   const track={trackingNumber:first.trackingNumber}
   const change=async (action,user,status=200,fields={})=>call("local/"+action,{id,rev:(await delivery(id)).rev,...fields},user,status)
   await change("accept",courier,403)
   await change("accept",courier,200,{invite:first.invite})
   assert.equal((await delivery(id)).state,"Approved")
   await change("approve",buyer,409,{total:499})
   await change("release",courier)
   await call("local/track",track,courier,404)
   await change("accept",courier,403,{invite:first.invite})
   await change("accept",courier,200,{invite:(await delivery(id)).invite})
   await change("collected",courier,409,{rev:0})
   await change("collected",courier)
   const old=(await delivery(id)).pin
   assert.ok(old)
   assert.equal((await board(courier)).jobs[0].pin,undefined)
   await change("cancel",buyer,409)
   await change("missed",courier)
   assert.equal((await delivery(id)).pin,undefined)
   await change("retry",courier,409)
   await change("retry",buyer)
   await change("deliver",courier,409,{pin:old})
   await change("deliver",courier,200,{pin:(await delivery(id)).pin})
   assert.equal((await call("local/track",track,buyer)).state,"Delivered")
   assert.equal((await orders()).find(o=>o.id===order.token).delivery.state,"Delivered")
   assert.equal(await notify(),false)
   for(const cancel of [true,false]){
    const next=input(),settle=await book(next)
    assert.equal((await settle()).received,true)
    const jobId=(await orders()).find(o=>o.id===next.token).deliveryId
    const act=async(action,user,fields={})=>call("local/"+action,{id:jobId,rev:(await delivery(jobId)).rev,...fields},user)
    await act("accept",courier,{invite:(await delivery(jobId)).invite})
    if(cancel)await act("cancel",buyer)
    else{
     await act("collected",courier)
     await act("missed",courier)
     await act("return",buyer)
     await act("returned",courier)
    }
    const job=await delivery(jobId)
    assert.equal(job.state,cancel?"Cancelled":"Returned")
    assert.equal(job.refund,"Review requested")
    const data={id:jobId,action:"refundReview",total:next.total,rev:job.rev}
    await call("admin/operations",data,buyer,403)
    for(const user of [buyer,courier]){
      env.ADMIN_ID=user
      await call("admin/operations",data,user,403)
    }
    env.ADMIN_ID=admin
    for(const edit of [{total:1},{rev:0}])await call("admin/operations",{...data,...edit},admin,409)
    const queued=(await call("admin/operations",undefined,admin)).refunds.find(x=>x.id===jobId)
    assert.equal(queued.total,6899)
    assert.equal((await call("admin/operations",data,admin)).refunds.some(x=>x.id===jobId),false)
    await call("admin/operations",data,admin,409)
    assert.equal((await delivery(jobId)).refund,"Simulated refund recorded")
    assert.equal((await orders()).find(o=>o.id===next.token).delivery.refund,"Simulated refund recorded")
   }
   const expires=await book(input())
   await expires(200,true)
   assert.equal(await expires(),false)
   await call("local/create",requestJob(),buyer)
 }finally{
   global.fetch=previous.fetch
   env.ADMIN_ID=previous.admin
   env.STRIPE_KEY=previous.key
 }
})

test("Case decisions respect account boundaries, reject stale edits and preserve a bounded history",async()=>{
 const user="case-review", stranger="other-review"
 const item=await call("incidents",{title:"Parking test"},user)
 const path="incidents/"+item.id
 const patch=(fields,status=200,who=user)=>call(path,fields,who,status,"PATCH")
 assert.equal(item.rev,0)
 await call(path,undefined,stranger,404)
 await patch({rev:0,notes:"Unrelated account"},404,stranger)
 await patch({status:"Confirmed"},400)
 await patch({rev:0,history:[]},400)
 await patch({rev:0,reviewer:" "},400)
 await patch({rev:0,clip:crypto.randomUUID()},404)
 const first=await patch({rev:0,reviewer:"Fleet desk",severity:"High",notes:"Initial draft",status:"Confirmed"})
 assert.equal(first.rev,1)
 assert.equal(first.history[0].status,"Confirmed")
 assert.equal(first.history[0].reviewer,"Fleet desk")
 await patch({rev:0,notes:"Old draft",status:"Rejected"},409)
 await call(path+"/evidence",{rev:0,clip:crypto.randomUUID()},user,409)
 const [read]=await call("incidents",undefined,user)
 assert.deepEqual(read,first)
 assert.deepEqual(await patch({rev:1,status:"Confirmed"}),first)
 const next=await patch({rev:1,notes:"Second review",status:"Review"})
 assert.equal(next.rev,2)
 assert.equal(next.history.length,2)
 assert.ok(!JSON.stringify(next.history).includes("Initial draft"))
 for(let rev=2;rev<33;rev++)await patch({rev,notes:"Review "+rev})
 const current=await call(path,undefined,user)
 assert.equal(current.history.length,30)
 assert.equal(current.history[0].rev,4)
 assert.equal(current.history.at(-1).rev,33)
 assert.equal(current.rev,33)
})

test("Case timelines only link owned verified footage, reopen decisions and keep marks on their clips",async()=>{
 const user="case-timeline", other="other-timeline"
 function clip(capture,fields={},owner=user){
   const id=crypto.randomUUID()
   const value={status:"Verified",bytes:1000,until:Date.now()+1e6,sha256:"a".repeat(64),capture,...fields}
   db.prepare("INSERT INTO records(tenant,kind,id,body,created) VALUES(?,'uploads',?,?,?)")
    .run(owner,id,JSON.stringify(value),Date.now())
   return id
 }
 const main=clip(200), early=clip(100), late=clip(300)
 const item=await call("incidents",{title:"Vehicle",clip:main,status:"Confirmed"},user)
 const path="incidents/"+item.id
 const link=(rev,supporting,status=200,who=user)=>call(path+"/context",{rev,supporting},who,status)
 const mark=(rev,moments,status=200)=>call(path,{rev,moments},user,status,"PATCH")
 await link(0,[early],404,other)
 for(const id of [clip(400,{},other),clip(500,{until:1}),clip(600,{status:"Pending",expires:Date.now()+10000})])
   await link(0,[id],404)
 for(const ids of [[main],[early,early],[clip(700,{bytes:17e6})],Array.from({length:8},(_,i)=>clip(i+1))])
   await link(0,ids,400)
 const saved=await link(0,[late,early])
 assert.deepEqual(saved.context.map(c=>c.id),[early,late])
 assert.deepEqual(Object.keys(saved.context[0]).sort(),["bytes","capture","id","sha256"])
 assert.equal(saved.status,"Review")
 assert.equal(saved.history[0].changes.length,2)
 assert.deepEqual(await link(1,[early,late]),saved)
 await link(0,[],409)
 const first={ms:400,note:"Main"},second={ms:400,note:"Earlier",clip:early}
 await mark(1,[{...second,clip:crypto.randomUUID()}],400)
 await mark(1,[second,second],400)
 assert.deepEqual((await mark(1,[first,second])).moments,[first,second])
 await link(2,[late],409)
 await mark(2,[first])
 const cleared=await link(3,[])
 assert.equal(cleared.clip,main)
 assert.deepEqual(cleared.context,[])
 assert.deepEqual(cleared.moments,[first])
})

test("Card-free Express simulations are private and never represent a successful Stripe payment",async()=>{
 const buyer="demo-buyer",id=crypto.randomUUID(),total=6899
 const lines=[{id:"jacket",qty:1,option:"M · 100 cm"},{id:"express",qty:1,option:"Afternoon"}]
 const simulate=(user=buyer,status=200,amount=total)=>call("shop/simulate-delivery",{id,total:amount},user,status)
 await call("shop/order",{token:id,lines,total},buyer)
 await simulate("unrelated",404)
 await simulate(buyer,409,1)
 const key=env.STRIPE_KEY
 try{
  env.STRIPE_KEY="sk_test_demo"
  await simulate(buyer,409)
 }finally{env.STRIPE_KEY=key}
 assert.equal((await board(buyer)).jobs.length,0)
 await simulate()
 await simulate()
 const jobs=(await board(buyer)).jobs
 assert.equal(jobs.length,1)
 const [order]=(await call("shop",undefined,buyer)).orders
 assert.equal(order.status,"Delivery simulated")
 assert.equal(order.session,undefined)
 assert.equal(order.event,undefined)
 assert.equal(order.delivery.trackingNumber,jobs[0].trackingNumber)
 assert.equal(jobs[0].paid,"Simulated")
 await call("shop/cancel",{id},buyer,409)
 await call("local/track",{trackingNumber:order.delivery.trackingNumber},"unrelated",404)
 await call("local/cancel",{id:jobs[0].id,rev:jobs[0].rev},buyer)
 assert.equal((await board(buyer)).jobs[0].refund,"Review requested")
 const plain=crypto.randomUUID()
 await call("shop/order",{token:plain,lines:lines.slice(0,1),total:6400},buyer)
 await call("shop/simulate-delivery",{id:plain,total:6400},buyer,409)
})

async function retentionFixture(user,count=3){
 const ids=[],until=Date.now()+2*86400000
 for(let i=0;i<count;i++){
  const id=crypto.randomUUID(),bytes=new TextEncoder().encode("synthetic video "+i).buffer
  const value={status:"Verified",bytes:bytes.byteLength,capture:10000+i,sha256:await hash(bytes),
    until:i===1?until+40*86400000:until,ticket:"private-field"}
  db.prepare("INSERT INTO records(tenant,kind,id,body,created) VALUES(?,'uploads',?,?,?)")
   .run(user,id,JSON.stringify(value),Date.now())
  env.BUCKET.put("clips/"+id,bytes);ids.push(id)
 }
 let item=await call("incidents",{title:"Staged cabin scene",clip:ids[0]},user)
 const path="incidents/"+item.id
 if(count>1)item=await call(path+"/context",{rev:item.rev,supporting:ids.slice(1)},user)
 const check=(action="check",code=200,who=user)=>call(path+"/retention",{action,rev:item.rev},who,code)
 const dates=()=>ids.map(id=>JSON.parse(db.prepare("SELECT body FROM records WHERE tenant=? AND kind='uploads' AND id=?").get(user,id).body).until)
 return {ids,check,dates,item,path}
}
test("Keep eight clips only after checking the saved case, never shortening an existing date",async()=>{
 const who="retain-eight"
 const {check,dates,item,path}=await retentionFixture(who,8)
 const before=dates(),report=await check()
 assert.equal(report.rows.length,8)
 assert.equal(report.complete,true)
 assert.equal(report.canExtend,true)
 assert.equal(JSON.stringify(report).includes("private-field"),false)
 assert.deepEqual(dates(),before)
 const receipt=await check("keep")
 assert.equal(receipt.changed,true)
 assert.equal(receipt.canExtend,false)
 assert.deepEqual(dates(),before.map(x=>Math.max(x,receipt.checked+30*86400000)))
 assert.deepEqual(await call(path,undefined,who),item)
 assert.equal((await check("keep")).changed,false)
 const audit=db.prepare("SELECT body FROM records WHERE tenant=? AND kind='audit' AND json_extract(body,'$.action')='incidents.keep'").all(who)
 assert.equal(audit.length,1)
})
test("Missing or altered files leave all linked expiry dates alone",async()=>{
 const {check,dates,ids}=await retentionFixture("retain-broken")
 const before=dates()
 objects.delete("clips/"+ids[1])
 const changed=new TextEncoder().encode("synthetic video z").buffer
 objects.set("clips/"+ids[2],{size:changed.byteLength,arrayBuffer:()=>changed})
 const report=await check("keep")
 assert.deepEqual(report.rows.map(x=>x.result),["Verified","Missing file","Fingerprint mismatch"])
 assert.equal(report.complete,false)
 assert.equal(report.changed,false)
 assert.deepEqual(dates(),before)
})
test("Case retention rejects foreign, unentitled, tampered and stale requests",async()=>{
 const who="retain-guard"
 const {check,dates,item,path}=await retentionFixture(who,1)
 const before=dates()
 await check("keep",404,"other-account")
 await call(path+"/retention",{rev:item.rev,action:"keep",days:400},who,400)
 const prior=env.limits
 try{
  env.limits={days:0}
  assert.equal((await check()).canExtend,false)
  await check("keep",403)
 }finally{env.limits=prior}
 await call(path,{rev:item.rev,notes:"Updated from another tab"},who,200,"PATCH")
 await check("keep",409)
 assert.deepEqual(dates(),before)
})
test("Retention cannot resurrect a deleted recording or overwrite a concurrent change",async()=>{
 const who="retain-race"
 const {ids,check,dates}=await retentionFixture(who)
 const before=dates()
 const last=objects.get("clips/"+ids[2])
 const read=last.arrayBuffer
 last.arrayBuffer=()=>{
  db.prepare("UPDATE records SET revision=revision+1 WHERE tenant=? AND kind='uploads' AND id=?").run(who,ids[0])
  return read()
 }
 await check("keep",409)
 assert.deepEqual(dates(),before)
 await call("evidence/"+ids[0],undefined,who,200,"DELETE")
 const r=await check("keep")
 assert.equal(r.rows[0].result,"Unavailable")
 assert.equal(r.changed,false)
 assert.deepEqual(dates(),before)
})

import {newInterruptions,signalBack,recordingGap} from "../trust/lib/camera-alerts.ts"
test("Monitor reads the current decision and main clip, without notes, tickets or cross-account data",async()=>{
 const user="recovery-monitor",other=user+"-other"
 const device=(await call("devices",{label:"Front camera"},user)).id
 const root="devices/"+device+"/"
 const {key}=await call(root+"pair",{},user)
 const poll=()=>call("watch",{dashboard:true},user)
 await call(root+"heartbeat",{key},user)
 await call(root+"interruption",{key},user)
 const first=await poll()
 const event=first.interruptions[0]
 assert.equal(event.clipState,"none")
 assert.equal(event.status,"Review")
 assert.equal(first.interruptions.length,1)
 assert.deepEqual((await call("watch",{dashboard:true},other)).interruptions,[])
 const path="incidents/"+event.id
 await call(path,{rev:0,status:"Confirmed",notes:"private note",reviewer:"private name"},user,200,"PATCH")
 assert.equal((await poll()).interruptions[0].status,"Confirmed")
 const {ids:[id]}=await retentionFixture(user,1)
 await call(path+"/evidence",{rev:1,clip:id},user)
 const linked=await poll()
 assert.equal(linked.interruptions[0].status,"Review")
 assert.equal(linked.interruptions[0].clipState,"listed")
 assert.equal(linked.interruptions[0].capture,10000)
 assert.ok(linked.interruptions[0].until>Date.now())
 assert.doesNotMatch(JSON.stringify(linked),/private note|private name|private-field|ticket|sha256|secret/)
 assert.deepEqual(newInterruptions(first,linked),[])
 db.prepare("UPDATE records SET body=json_set(body,'$.until',1) WHERE kind='uploads' AND id=? AND tenant=?").run(id,user)
 const expired=(await poll()).interruptions[0]
 assert.equal(expired.clipState,"expired")
 assert.equal(expired.capture,null)
 db.prepare("UPDATE records SET tenant=? WHERE kind='uploads' AND id=? AND tenant=?").run(other,id,user)
 assert.equal((await poll()).interruptions[0].clipState,"unavailable")
 await call("settings",{alerts:false},user)
 assert.deepEqual((await poll()).interruptions,[])
})
test("Interruption feed stays bounded and independent of other notification types",async()=>{
 const tenant="alert-window"
 const insert=db.prepare("INSERT INTO records(tenant,kind,id,body,created) VALUES(?,?,?,?,?)")
 const t=Date.now()-200
 for(let i=0;i<22;i++){
  const id=crypto.randomUUID()
  const body=JSON.stringify({interruption:true,title:"Signal "+i,status:"Review"})
  for(const kind of ["incidents","notifications"])insert.run(tenant,kind,id,body,t+i)
 }
 for(let i=0;i<101;i++)insert.run(tenant,"notifications",crypto.randomUUID(),'{"title":"Other"}',t+50+i)
 const latest=await call("watch",{dashboard:true},tenant)
 assert.equal(latest.interruptions.length,20)
 assert.equal(latest.interruptions[0].title,"Signal 21")
 assert.equal(latest.interruptions.at(-1).title,"Signal 2")
 assert.equal(latest.open,22)
 assert.equal((await call("watch",{},tenant)).length,100)
})
test("No chime on initial history, duplicated polls, decisions, restored older cases or backwards clocks",()=>{
 const past={id:"old",created:60,status:"Review"}
 const fresh={id:"fresh",created:100,status:"Review"}
 const prior={checked:100,interruptions:[past]}
 const next={checked:150,interruptions:[fresh,past]}
 assert.deepEqual(newInterruptions(undefined,next),[])
 assert.deepEqual(newInterruptions(prior,next),[fresh])
 assert.deepEqual(newInterruptions(next,next),[])
 assert.deepEqual(newInterruptions(next,prior),[])
 assert.deepEqual(newInterruptions(prior,{...next,interruptions:[{...fresh,status:"Rejected"},{...past,id:"older"}]}),[])
})
test("Signal recovery requires the same camera with a fresh heartbeat after the loss",()=>{
 const event={device:"camera",created:50000,lastSeen:10000}
 const cam={id:"camera",armed:true,lastSeen:60000}
 assert.equal(signalBack(cam,event,60900),true)
 for(const patch of [{id:"other"},{armed:false},{lastSeen:49999},{lastSeen:70000}]){
  assert.equal(signalBack({...cam,...patch},event,60900),false)
 }
 assert.equal(signalBack(cam,event,90001),false)
 assert.equal(signalBack(undefined,event,60900),false)
})
test("Clip time comparison exposes old footage and camera clock discrepancies",()=>{
 assert.equal(recordingGap(null,1),"")
 assert.match(recordingGap(50000,60000),/Less than a minute/)
 assert.match(recordingGap(5,5+61000),/^1m /)
 assert.match(recordingGap(5,5+2*3600000+60000),/^2h 1m /)
 assert.match(recordingGap(5,5+2*86400000),/^2d 0h /)
 assert.match(recordingGap(60000,50000),/^After/)
})

import {searchWindow,fitsCase} from "../trust/lib/interruption-clips.ts"
test("Signal window uses the first return, the search time for ongoing loss and the detection time for legacy cases",()=>{
 assert.deepEqual(searchWindow(5000,8000,15000,12000),{from:1000,end:12000,endReason:"return"})
 assert.deepEqual(searchWindow(5000,8000,15000,undefined,true),{from:1000,end:15000,endReason:"search"})
 assert.deepEqual(searchWindow(5000,8000,15000),{from:1000,end:8000,endReason:"alert"})
 assert.equal(searchWindow(5000,8000,15000,19000).end,8000)
 assert.equal(searchWindow(5000,2000,15000),null)
 assert.equal(searchWindow(undefined,2000,15000),null)
})
test("Recovery respects existing linked footage, byte and count limits",()=>{
 const result={linked:7,used:15000000}
 assert.ok(fitsCase(result,[{bytes:1000000}]))
 assert.ok(!fitsCase(result,[{bytes:1000001}]))
 assert.ok(!fitsCase(result,[{bytes:14},{bytes:15}]))
 assert.ok(!fitsCase({...result,mainUnavailable:true},[{bytes:14}]))
})
async function lossFixture(tenant){
 const d=(await call("devices",{label:"Camera one"},tenant)).id
 const root="devices/"+d+"/"
 const {key}=await call(root+"pair",{},tenant)
 await call(root+"heartbeat",{key},tenant)
 db.prepare("UPDATE records SET body=json_set(body,'$.lastSeen',?) WHERE tenant=? AND kind='devices' AND id=?")
   .run(Date.now()-42000,tenant,d)
 const event=(await call("watch",{dashboard:true},tenant)).interruptions[0]
 const path="incidents/"+event.id
 const lookup=()=>call(path+"/recovery",undefined,tenant)
 async function seed(delta,override={},owner=tenant){
   const id=crypto.randomUUID()
   const bytes=new TextEncoder().encode("test clip "+id).buffer
   const body={device:d,capture:event.lastSeen+delta,bytes:bytes.byteLength,status:"Verified",
     ticket:"private-access",key:"private-device",verified:Date.now(),sha256:await hash(bytes),until:Date.now()+86400000,...override}
   db.prepare("INSERT INTO records(tenant,kind,id,body,created) VALUES(?,'uploads',?,?,?)").run(owner,id,JSON.stringify(body),Date.now())
   await env.BUCKET.put("clips/"+id,bytes)
   return id
 }
 return {d,root,key,event,path,lookup,seed}
}
test("Recovery lists only this camera's verified unexpired matches, respects ownership and omits credentials",async()=>{
 const who="late-search"
 const {event,seed,path,lookup}=await lossFixture(who)
 const b=await seed(19000),a=await seed(-4000)
 await seed(-4001)
 await seed(1000,{device:crypto.randomUUID()})
 await seed(2000,{status:"Deleted"})
 await seed(3000,{status:"Quarantined"})
 await seed(4000,{status:"Pending"})
 await seed(4500,{until:Date.now()-1})
 await seed(5000,{verified:event.lastSeen})
 await seed(6000,{},"foreign-clips")
 await seed(100000)
 await call(path+"/recovery",undefined,"foreign-clips",404)
 const r=await lookup()
 assert.equal(r.endReason,"search")
 assert.equal(r.rev,0)
 assert.deepEqual(r.clips.map(c=>c.id),[a,b])
 assert.doesNotMatch(JSON.stringify(r),/ticket|private-|notes|key|playback/)
 const x=await call("incidents",{title:"Other incident"},who)
 await call("incidents/"+x.id+"/recovery",undefined,who,404)
 await call(path+"/recovery",{},who,405)
})
test("A first returning signal closes only that interruption, including after a new pairing",async()=>{
 const who="late-pair"
 const {root,path,lookup,seed,event}=await lossFixture(who)
 const {key}=await call(root+"pair",{},who)
 await call(root+"heartbeat",{key},who)
 const initial=await lookup()
 assert.equal(initial.endReason,"return")
 assert.ok(initial.end>=event.created)
 await new Promise(r=>setTimeout(r,5))
 await call(root+"heartbeat",{key},who)
 const late=await seed(15000)
 await seed(initial.end-event.lastSeen+1)
 const after=await lookup()
 assert.equal(after.end,initial.end)
 assert.deepEqual(after.clips.map(x=>x.id),[late])
 assert.equal((await call(path,undefined,who)).rev,0)
 await call(root+"interruption",{key},who)
 await call(root+"heartbeat",{key},who)
 assert.equal((await lookup()).end,initial.end)
})
test("Attaching a late main clip and supporting clips preserves retention, reopens review and resists stale changes",async()=>{
 const who="late-attach"
 const {seed,path,lookup}=await lossFixture(who)
 const main=await seed(1000),extra=await seed(3000),support=await seed(9000)
 const dates=(await lookup()).clips.map(c=>c.until)
 await call(path,{rev:0,status:"Confirmed",notes:"Keep this text"},who,200,"PATCH")
 await call(path+"/evidence",{rev:0,clip:main},who,409)
 const item=await call(path+"/evidence",{rev:1,clip:main},who)
 assert.equal(item.status,"Review")
 assert.deepEqual((await lookup()).clips.map(c=>c.id),[extra,support])
 await call(path+"/context",{rev:2,supporting:[support]},who)
 const found=await lookup()
 assert.equal(found.linked,2)
 assert.equal(found.clips[0].id,extra)
 const complete=await call(path+"/context",{rev:3,supporting:[support,extra]},who)
 assert.equal(complete.notes,"Keep this text")
 assert.deepEqual(complete.context.map(c=>c.id),[extra,support])
 assert.equal((await lookup()).clips.length,0)
 const receipt=await call(path+"/retention",{rev:4,action:"check"},who)
 assert.ok(receipt.complete)
 assert.deepEqual(receipt.rows.map(r=>r.until),dates)
 await call("evidence/"+main,undefined,who,200,"DELETE")
 assert.equal((await lookup()).mainUnavailable,true)
})
test("The search covers uploads outside the latest Vault page, limits results and excludes previously linked IDs",async()=>{
 const who="late-window"
 const {seed,path,lookup}=await lossFixture(who)
 const ids=[]
 for(let i=0;i<42;i++)ids.push(await seed(1000+i))
 for(let i=0;i<101;i++)await seed(-9000)
 const r=await lookup()
 assert.equal(r.more,true)
 assert.deepEqual(r.clips.map(c=>c.id),ids.slice(0,40))
 await call(path+"/evidence",{rev:0,clip:ids[0]},who)
 assert.deepEqual((await lookup()).clips.map(c=>c.id),ids.slice(1,41))
})

import {alertChange,warningPeriod} from "../trust/lib/evidence-alerts.ts"
test("Dashboard reports the earliest deadline for linked clips and removes it after verified retention",async()=>{
 const owner="case-deadlines"
 const {item,check,dates}=await retentionFixture(owner)
 const poll=()=>call("watch",{dashboard:true},owner)
 const first=await poll()
 assert.deepEqual(first.deadlines,[{id:item.id,created:item.created,total:3,missing:0,due:2,next:Math.min(...dates())}])
 assert.deepEqual((await call("watch",{dashboard:true},owner+"-other")).deadlines,[])
 assert.doesNotMatch(JSON.stringify(first.deadlines),/sha256|ticket|private-field|capture|device|title/)
 await check("keep")
 assert.deepEqual((await poll()).deadlines,[])
})
test("Dashboard catches missing supporting files when the main recording has more than 72 hours left",async()=>{
 const owner="support-deadlines"
 const {ids,item}=await retentionFixture(owner)
 db.prepare("UPDATE records SET body=json_set(body,'$.until',?) WHERE tenant=? AND kind='uploads' AND id=?").run(Date.now()+warningPeriod*2,owner,ids[0])
 db.prepare("DELETE FROM records WHERE tenant=? AND kind='uploads' AND id=?").run(owner,ids[1])
 const poll=()=>call("watch",{dashboard:true},owner)
 const [row]=(await poll()).deadlines
 assert.equal(row.missing,1)
 assert.equal(row.due,1)
 assert.equal(row.id,item.id)
 await call("settings",{alerts:false},owner)
 assert.deepEqual((await poll()).deadlines,[])
})
test("Private alerts only fire on new incidents or a change in evidence risk",()=>{
 const baseline={checked:100,notifications:[],deadlines:[]}
 const n={id:"new",created:101}
 const current={checked:110,notifications:[n]}
 assert.deepEqual(alertChange(baseline,current),{reason:"incident",id:"new"})
 assert.equal(alertChange(current,{...current,checked:120}),null)
 assert.equal(alertChange(current,baseline),null)
 assert.equal(alertChange(baseline,{...current,notifications:[{...n,created:99}]}),null)
 assert.equal(alertChange(baseline,{...current,notifications:[n,{id:"two",created:109}]}).id,null)
 const due={...baseline,checked:120,deadlines:[{id:"old",created:50,total:2,due:1,missing:0,next:110+warningPeriod}]}
 assert.deepEqual(alertChange(baseline,due),{reason:"evidence",id:"old"})
 assert.equal(alertChange(due,{...due,checked:125}),null)
 assert.deepEqual(alertChange(due,{...due,checked:130,deadlines:[{...due.deadlines[0],missing:1}]}),{reason:"evidence",id:"old"})
 assert.equal(alertChange(due,{...baseline,checked:130}),null)
})

test("Card imports keep distinct account, checksum, quota and lifecycle boundaries", async()=>{
 const user="import-owner", stranger="import-outsider"
 const source=readFileSync("tests/test.webm")
 const raw=Buffer.concat([source,Buffer.alloc(4000001-source.length)])
 const owner=await hash(user)
 const meta={owner,ext:"webm",source:"Memory card",capture:1234567,bytes:raw.length,sha256:await hash(raw),consent:true}
 const init=(data,status=200)=>call("imports/init",data,user,status)
 const put=(id,index,part,as=user,status=200)=>call("imports/"+id+"/bytes?part="+index,part,as,status,"PUT",
   {"content-type":"application/octet-stream","content-length":String(part.length)})
 await call("imports/init",meta,stranger,403)
 await init({...meta,consent:false},400)
 await init({...meta,ext:"html"},400)
 await init({...meta,bytes:16000001},400)
 await init({...meta,device:crypto.randomUUID()},400)
 const {id}=await init(meta)
 assert.equal((await call("account",undefined,user)).usage,raw.length)
 assert.deepEqual(await call("evidence",undefined,user),[])
 await call("uploads/"+id+"/complete",{},user,404)
 const one=raw.subarray(0,4000000),two=raw.subarray(4000000)
 await put(id,0,one,stranger,404)
 await put(id,1,two,user,400)
 await put(id,0,one)
 await call("imports/"+id+"/complete",{},user,409)
 const retry=await init(meta)
 assert.equal(retry.parts,1)
 assert.equal(retry.id,id)
 await put(id,1,two)
 await call("imports/"+id+"/complete",{},stranger,404)
 const verified=await call("imports/"+id+"/complete",{},user)
 assert.equal(verified.status,"Verified")
 assert.equal((await init({...meta,source:"Watched folder"})).id,id)
 assert.equal((await call("evidence",undefined,user)).length,1)
 assert.equal((await call("devices",undefined,user)).length,0)
 const label="evidence/"+id+"/view"
 await call(label,{view:"Front"},stranger,404)
 await call(label,{view:"Unknown view"},user,400)
 assert.equal((await call(label,{view:"Front"},user)).view,"Front")
 await call("incidents",{title:"Duplicate",clip:id,supporting:[id]},user,400)
 await call("incidents",{title:"Missing main",supporting:[id]},user,400)
 await call("evidence/"+id,undefined,stranger,404)
 await call("imports/"+id+"/complete",{},user)
 const grant=await call("evidence/"+id+"/playback",{},user)
 const media=grant.url.split("/api/v1/")[1]
 assert.deepEqual(Buffer.from(await call(media,undefined,user)),raw)
 const second="clips/"+id+"/1"
 objects.set(second,{size:1,arrayBuffer:()=>new Uint8Array([1]).buffer})
 await call(media,undefined,user,409)
 await init(meta,409)
 await call("evidence/"+id,undefined,user,200,"DELETE")
 assert.ok(!objects.has(second)&&!objects.has("clips/"+id))
 assert.equal((await call("account",undefined,user)).usage,0)
 const rejected=await init({...meta,ext:"avi",bytes:source.length})
 await put(rejected.id,0,source,user,400)
 const badHash=await init({...meta,bytes:source.length})
 await put(badHash.id,0,source)
 await call("imports/"+badHash.id+"/complete",{},user,409)
 assert.ok(!objects.has("clips/"+badHash.id))
 const pending=await init(meta)
 await put(pending.id,0,one)
 db.prepare("UPDATE records SET body=json_set(body,'$.expires',0) WHERE tenant=? AND kind='uploads' AND id=?").run(user,pending.id)
 await call("maintenance",{},user)
 assert.equal((await call("account",undefined,user)).usage,0)
 assert.ok(!objects.has("clips/"+pending.id))
})


test("KSEE plans are private, require explicit confirmation and replay one incident",async(t)=>{
 const actor="assistant-a",other="assistant-b",origin={origin:"https://pilot.test"}
 const title="Sample parking review"
 const request={token:crypto.randomUUID(),tool:"incident-create",title}
 const plan=async(input=request,user=actor,status=200)=>call("assistant/plan",input,user,status,"POST",origin)
 await call("assistant",undefined,"",401)
 await call("assistant/plan",request,actor,403)
 await plan({...request,owner:other},actor,400)
 await plan({...request,title:"password: example"},actor,400)
 const draft=await plan()
 assert.equal(draft.status,"pending")
 assert.equal(draft.incidentId,undefined)
 assert.equal((await call("assistant",undefined,actor)).review,0)
 assert.equal((await call("assistant",undefined,other)).tasks.length,0)
 const again=await plan()
 assert.equal(again.id,draft.id)
 const confirm=(id,user=actor,status=200,body={})=>call("assistant/"+id+"/confirm",body,user,status,"POST",origin)
 await confirm(draft.id,other,404)
 await confirm(draft.id,actor,400,{severity:"High"})
 const done=await confirm(draft.id)
 assert.equal(done.status,"completed")
 assert.ok(done.incidentId)
 assert.equal((await confirm(draft.id)).incidentId,done.incidentId)
 const cases=await call("incidents",undefined,actor)
 assert.equal(cases.length,1)
 assert.equal(cases[0].title,title)
 assert.equal(cases[0].status,"Review")
 assert.equal(cases[0].clip,undefined)
 const stats=await call("assistant",undefined,actor)
 assert.equal(stats.review,1)
 assert.equal(stats.tasks[0].incidentId,done.incidentId)
 assert.equal((await call("assistant",undefined,other)).review,0)
 assert.equal((await call("incidents",undefined,other)).length,0)
 assert.equal(db.prepare("SELECT count(*) AS n FROM records WHERE tenant=? AND kind='audit' AND json_extract(body,'$.action')='assistant.incident-create'").get(actor).n,1)
 const cancelActor="assistant-cancel"
 const next=await plan({...request,token:crypto.randomUUID()},cancelActor)
 const cancelled=await call("assistant/"+next.id+"/cancel",{},cancelActor,200,"POST",origin)
 assert.equal(cancelled.status,"cancelled")
 await confirm(next.id,cancelActor,409)
 const late=await plan({...request,token:crypto.randomUUID()},cancelActor)
 const instant=late.expires
 t.mock.method(Date,"now",()=>instant)
 assert.equal((await call("assistant",undefined,cancelActor)).tasks.find(x=>x.id===late.id).status,"expired")
 await confirm(late.id,cancelActor,409)
 assert.equal((await call("incidents",undefined,cancelActor)).length,0)
})

test("KSEE workspace saves explicit notes and reminders privately; invalid and foreign actions fail",async(t)=>{
 const actor="workspace-a",other="workspace-b",origin={origin:"https://pilot.test"}
 const path="assistant/workspace"
 const save=(body,user=actor,status=200,headers=origin)=>call(path+"/save",body,user,status,"POST",headers)
 const act=(verb,id,user=actor,status=200)=>call(path+"/"+verb,{id},user,status,"POST",origin)
 const note={token:crypto.randomUUID(),kind:"note",title:"Prefer brief summaries"}
 await call(path,undefined,"",401)
 await save(note,actor,403,{})
 await save({...note,owner:other},actor,400)
 await save({...note,title:"password: example"},actor,400)
 await save({...note,due:Date.now()+60000},actor,400)
 const created=await save(note)
 assert.equal(created.id,note.token)
 assert.deepEqual(created,await save(note))
 await save({...note,title:"Different text"},actor,409)
 assert.equal((await call(path,undefined,other)).items.length,0)
 await act("forget",created.id,other,404)
 await act("complete",created.id,actor,400)
 const reminder={token:crypto.randomUUID(),kind:"reminder",title:"Review sample plan",due:Date.now()+60000}
 await save({...reminder,due:Date.now()-60000},actor,400)
 const scheduled=await save(reminder)
 assert.equal(scheduled.status,"open")
 await act("complete",scheduled.id,other,404)
 const done=await act("complete",scheduled.id)
 assert.equal(done.status,"done")
 assert.deepEqual(done,await act("complete",scheduled.id))
 assert.equal((await call(path,undefined,actor)).items.length,2)
 const later=Date.now()+60000
 t.mock.method(Date,"now",()=>later)
 assert.deepEqual(await act("forget",created.id),{deleted:true})
 assert.equal((await call(path,undefined,actor)).items[0].id,scheduled.id)
 assert.equal(db.prepare("SELECT count(*) AS n FROM records WHERE tenant=? AND kind='assistant_workspace' AND id=?").get(actor,created.id).n,0)
 assert.equal(db.prepare("SELECT count(*) AS n FROM records WHERE tenant=? AND kind='audit' AND body LIKE ?").get(actor,"%Prefer brief summaries%").n,0)
})

test("Security warnings are observed, owner-scoped and idempotent",async()=>{
 const owner="security-alert-owner", stranger="security-alert-stranger"
 const device=(await call("devices",{label:"synthetic"},owner)).id
 const {key}=await call("devices/"+device+"/pair",{},owner)
 const bytes=readFileSync("tests/test.webm"), base={device,key,bytes:bytes.length,capture:Date.now(),motion:0}
 const start=async(sequence,sha256)=>call("uploads/init",{...base,sequence,sha256},owner)
 const upload=async(x)=>call("uploads/"+x.id+"/bytes",bytes,owner,200,"PUT",{"x-ticket":x.ticket,"x-device":key,"content-length":String(bytes.length),"content-type":"video/webm"})
 const events=[]
 env.push={event:(tenant,type)=>events.push({tenant,type}),watch:()=>{},action:()=>{}}
 try{
   const pending=await start(1,await hash(bytes))
   // Waiting for a file or explicit simulation is not evidence of an emergency.
   await call("uploads/"+pending.id+"/complete",{key},owner,409)
   await call("devices/"+device+"/simulate",{event:"Removal"},owner)
   assert.equal(events.length,0)
   const expired=JSON.stringify({...pending,expires:Date.now()-1})
   db.prepare("UPDATE records SET body=? WHERE tenant=? AND kind='uploads' AND id=?").run(expired,owner,pending.id)
   await call("maintenance",{},owner);await call("maintenance",{},owner)
   const bad=await start(2,"0".repeat(64));await upload(bad)
   assert.equal((await call("uploads/"+bad.id+"/complete",{key},owner)).status,"Quarantined")
   await call("uploads/"+bad.id+"/complete",{key},owner,409)
   const good=await start(3,await hash(bytes));await upload(good)
   assert.equal((await call("uploads/"+good.id+"/complete",{key},owner)).status,"Verified")
   const playback=(await call("evidence/"+good.id+"/playback",{},owner)).url.split("/api/v1/")[1]
   objects.set("clips/"+good.id,{size:3,arrayBuffer:()=>new Uint8Array([1,2,3]).buffer})
   await call(playback,undefined,owner,409)
   await call(playback,undefined,owner,409)
   await call(playback,undefined,stranger,404)
   const notices=(await call("notifications",undefined,owner)).filter(n=>n.security)
   assert.equal(notices.length,3)
   assert.deepEqual(new Set(notices.map(n=>n.signal)),new Set(["upload-expired","upload-mismatch","stored-mismatch"]))
   assert.ok(notices.every(n=>n.observed&&n.source&&n.confidence&&n.detail))
   assert.equal((await call("notifications",undefined,stranger)).length,0)
   assert.deepEqual(events,Array.from({length:3},()=>({tenant:owner,type:"security"})))
 }finally{delete env.push}
})

test("private life checklist has fixed optional tasks, no identity fields or referrals and independent account progress",async()=>{
 const owner="gateway-life-owner",other="gateway-life-other"
 await call("gateway/checklist",undefined,"",401)
 const empty=await call("gateway/checklist",undefined,owner)
 assert.equal(empty.length,8)
 assert.equal(empty.every(item=>item.done===false),true)
 await call("gateway/checklist",{task:"move-housing",done:true},owner,200,"PATCH")
 await call("gateway/checklist",{task:"resident-contacts",done:true},owner,200,"PATCH")
 await call("gateway/checklist",{task:"resident-contacts",done:true},owner,200,"PATCH")
 const saved=await call("gateway/checklist",undefined,owner)
 assert.deepEqual(saved.filter(item=>item.done).map(item=>item.task),["move-housing","resident-contacts"])
 assert.deepEqual(await call("gateway/checklist",undefined,other),empty)
 assert.deepEqual(await call("gateway/referrals",undefined,owner),[])
 assert.equal(await call("arrival-id/profile",undefined,owner),null)
 for(const body of [{task:"unknown",done:true},{task:"move-housing",done:"true"},
    {task:"move-housing",done:true,passport:"synthetic"}, {task:"move-housing",done:true,tenant:other}]){
   await call("gateway/checklist",body,owner,400,"PATCH")
 }
 await call("gateway/checklist",{task:"move-housing",done:false},owner,403,"PATCH",{origin:"https://elsewhere.invalid"})
 await call("gateway/checklist",{task:"move-housing",done:false},owner,200,"PATCH")
 assert.deepEqual((await call("gateway/checklist",undefined,owner)).filter(item=>item.done).map(item=>item.task),["resident-contacts"])
 await call("gateway/checklist",{},owner,405)
 await call("gateway/checklist/extra",undefined,owner,404)
 await call("gateway/checklist///extra",undefined,owner,404)
 assert.deepEqual(await call("gateway/tasks",undefined,owner),[])
})

test("fictional care rehearsal isolates members, revisions, deletion and retention", async t => {
 const path="care-operations",a="care-example-a",b="care-example-b"
 const checks=["ready","follow-up","not-reviewed","ready","not-reviewed","follow-up"]
 const input={accepted:true,shift:"evening",checks,baseRev:null}
 assert.equal(await call(path,undefined,a),null)
 assert.equal(await call(path,undefined,b),null)
 await call(path,input,"",401,"PUT")
 await call(path,{...input,organisationId:"another"},a,400,"PUT")
 await call(path,{...input,resident:"sensitive data"},a,400,"PUT")
 const first=await call(path,input,a,200,"PUT")
 assert.deepEqual(first.checks,checks)
 assert.equal(first.shift,"evening")
 assert.equal(first.expiresAt-first.savedAt,30*86400000)
 assert.equal(await call(path,undefined,b),null)
 await call(path,input,a,409,"PUT")
 await call(path+"?revision="+first.revision,undefined,b,409,"DELETE")
 const changed=await call(path,{...input,baseRev:first.revision,shift:"night"},a,200,"PUT")
 assert.equal(changed.shift,"night")
 assert.ok(changed.revision>first.revision)
 await call(path+"?revision="+first.revision,undefined,a,409,"DELETE")
 assert.deepEqual(await call(path+"?revision="+changed.revision,undefined,a,200,"DELETE"),{deleted:true})
 assert.equal(await call(path,undefined,a),null)
 const saved=await call(path,input,b,200,"PUT")
 t.mock.method(Date,"now",()=>saved.expiresAt+1)
 assert.equal(await call(path,undefined,b),null)
 assert.equal(db.prepare("SELECT count(*) AS n FROM records WHERE tenant=? AND kind='care_rehearsal'").get(b).n,0)
})

test("Home visit and residential fictional rehearsal records are independently retained, private and clearable",async()=>{
 const a="care-two-modes-a",b="care-two-modes-b",path="care-operations",home=path+"?mode=home-visit"
 const input={accepted:true,shift:"night",checks:["ready","follow-up","ready","ready","ready","follow-up"],baseRev:null}
 const residential=await call(path,input,a,200,"PUT")
 const domiciliary=await call(home,undefined,a)
 assert.equal(domiciliary,null)
 const saved=await call(home,{...input,shift:"day"},a,200,"PUT")
 assert.equal((await call(path,undefined,a)).shift,"night")
 assert.equal((await call(home,undefined,a)).shift,"day")
 assert.equal(await call(path,undefined,b),null)
 assert.equal(await call(home,undefined,b),null)
 await call(home+"&mode=residential",undefined,a,400)
 await call(home+"&location=private",undefined,a,400)
 await call(home,{...input,person:"not allowed"},a,400,"PUT")
 await call(home+"&revision="+saved.revision,undefined,b,409,"DELETE")
 assert.deepEqual(await call(home+"&revision="+saved.revision,undefined,a,200,"DELETE"),{deleted:true})
 assert.equal(await call(home,undefined,a),null)
 assert.equal((await call(path,undefined,a)).revision,residential.revision)
})
