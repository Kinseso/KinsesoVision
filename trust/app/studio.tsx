"use client";
import { useEffect, useRef, useState } from "react";
import {
  Coins,
  Megaphone,
  Wallet,
  LockKeyhole,
  MessagesSquare,
} from "lucide-react";
import { api } from "./site";
export type Ad = { id: string; brand: string; copy: string; sponsor: string };
type Kind = "share" | "engage" | "ad" | "unlock" | "tip" | "request" | "reserve" | "release";
export type StudioData = {
  enrolled: boolean;
  totals: { kind: Kind; net: number; gross: number; n: number }[];
  history: { kind: Kind; net: number; created: number }[];
  stripe:boolean;
  orders:{id:string;method:string;budget:number;brand:string;state:string;expires:number}[];
  campaigns: (Ad & { method?:string; state?:string; active: number; budget: number; spent: number })[];
  ad: Ad | null;
};
export const money = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(
    n / 100,
  );
type Run = (action: () => Promise<void>, notice?: string) => Promise<void>;
const labels = {
  share: "Wall sharing",
  engage: "Helpful replies",
  ad: "Original · sponsored reads",
  unlock: "Original · unlocks",
  tip: "Tips",
  request: "Test payout requests", reserve:"Reserved for adverts",release:"Unused ad funds returned",
};
type RecognitionSummary = {days:number; asOf:number; replies:number; posts:number; authors:number};

function Recognition(){
  const [days,choose]=useState(30);
  const [request,refresh]=useState(0);
  const [result,show]=useState<RecognitionSummary>();
  const [failed,report]=useState(false);
  useEffect(()=>{
    let current=true;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    async function read(){
      try{
        const response=await fetch("/api/v1/creators/recognition?days="+days,{
          cache:"no-store",signal:controller.signal
        });
        if(!response.ok)throw Error();
        const {data}=await response.json();
        if(data?.days!==days||![data.asOf,data.authors,data.posts,data.replies].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error();
        if(current)show(data);
      }catch{if(current)report(true)}
      finally{clearTimeout(timer)}
    }
    void read();
    return ()=>{current=false;clearTimeout(timer);controller.abort()};
  },[days,request]);
  function reload(n:number){
    show(undefined);report(false);choose(n);refresh(v=>v+1);
  }
  function save(data:RecognitionSummary){
    const text=[
      "Social Hub · My helpful replies",
      "Snapshot ending "+new Date(data.asOf).toISOString(),
      "Last "+data.days+" days",
      "Recognition points (distinct authors): "+data.authors,
      "Posts: "+data.posts,
      "Helpful replies: "+data.replies,
      "Activity summary only. No cash, token or redemption value."
    ].join("\n");
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
    link.download="my-recognition-"+data.days+"-days.txt";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  return <section className="panel" aria-labelledby="recognition-title">
    <h3 id="recognition-title">My helpful replies</h3>
    <p>One recognition point per distinct author who marked a reply helpful in the selected period. Removing a mark or deleting the post can reduce your score.</p>
    <p>Only you can see this summary. Points have no cash or token value and do not change test earnings.</p>
    <label>Recognition period
      <select value={days} onChange={e=>reload(Number(e.target.value))}>
        {[7,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}
      </select>
    </label>
    <div role="status" aria-live="polite">
      {failed?<p>Could not load your summary. Check your connection and try again.</p>:!result?<p>Loading recognition…</p>:<>
        <div className="metric"><span>Recognition points</span><strong>{result.authors}</strong></div>
        <div className="metric"><span>Posts recognised</span><strong>{result.posts}</strong></div>
        <div className="metric"><span>Replies marked helpful</span><strong>{result.replies}</strong></div>
        {!result.replies&&<p>No current marks for this period. Try a longer period or join a discussion.</p>}
        <small>Snapshot taken {new Date(result.asOf).toLocaleString()}</small>
      </>}
    </div>
    <div className="row">
      <button type="button" disabled={!result&&!failed} onClick={()=>reload(days)}>Refresh recognition</button>
      {result&&<button type="button" onClick={()=>save(result)}>Download summary</button>}
    </div>
  </section>;
}

export function Activity(){
 const [data,show]=useState<{published:number;shares:number;helpful:number;engaged:number}>()
 const [failed,set]=useState(false),[refresh,reload]=useState(0)
 useEffect(()=>{
  let active=true
  set(false)
  api("creators/activity").then(result=>{if(active)show(result.counts)}).catch(()=>{if(active)set(true)})
  return ()=>{active=false}
 },[refresh])
 return <section className="panel">
  <h3>Creator activity from day one</h3>
  <p>No follower minimum. Choose a profile name to start posting. Your activity summary is private. Cash earnings and payouts are unavailable.</p>
  {failed?<p role="alert">Could not refresh your activity.</p>:data?<dl>
    <dt>Your published posts</dt><dd>{data.published}</dd>
    <dt>Other people’s posts on your wall</dt><dd>{data.shares}</dd>
    <dt>Authors who marked your replies helpful</dt><dd>{data.helpful}</dd>
    <dt>People who commented on or shared your posts</dt><dd>{data.engaged}</dd>
  </dl>:<p>Loading activity…</p>}
  <p>Each other account counts once in the audience total. Self-engagement and likes alone do not count. Removed activity can reduce the totals.</p>
  <button type="button" onClick={()=>reload(v=>v+1)}>Refresh activity</button>
 </section>
}

export function Studio({
  s,
  run,
  busy,
}: {
  s: StudioData;
  run: Run;
  busy: boolean;
}) {
  const [view, select] = useState("Feed"),
    [amount, budget] = useState(100),
    [brand, name] = useState(""),
    [copy, body] = useState(""),
    [example, estimate] = useState(100),
    [sharers, split] = useState(1),
    [helpers, discuss] = useState(1);
  const gross = Math.round(example * 100),
    author = Math.round(gross * 0.15),
    fee = Math.round(gross * 0.1),
    pool = gross - author - fee;
  const sharing = !sharers ? 0 : helpers ? Math.floor(gross / 2) : pool;
  const engaged = helpers ? pool - sharing : 0;
  const balance = s.totals.reduce((sum, x) => sum + x.net, 0);
  const [masked, mask] = useState(false);
  const studio = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(new URLSearchParams(location.search).get("view")==="earnings"){
      select("Earnings");
      requestAnimationFrame(()=>studio.current?.scrollIntoView({block:"start"}));
    }
  },[]);
  const [method,pay]=useState("demo");
  const [quote,review]=useState<{id:string;expires:number;units:number;budget:number;method:string;brand:string;copy:string}>();
  const [status,report]=useState("");
  const submitting=useRef(false);
  function confirmOrder(id:string,units?:number){
    if(submitting.current)return;
    submitting.current=true;
    void run(async()=>{
      const result=await api("creators/studio/confirm",{id,units,simulate:"paid"});
      if(result.url){window.location.assign(result.url);return;}
      report("Test receipt "+id.slice(0,8)+" · "+result.state);
      if(result.state==="active"){name("");body("");}
      if(result.state!=="pending")review(undefined);
    }).finally(()=>{submitting.current=false;});
  }
  useEffect(()=>{
    const params=new URLSearchParams(location.search);
    if(params.get("view")==="advertise"){
      select("Advertise");
      requestAnimationFrame(()=>studio.current?.scrollIntoView());
      const id=params.get("receipt");
      if(id && s.orders.some(x=>x.id===id && x.method==="stripe" && x.state==="pending")){
        history.replaceState(null,"","?view=advertise");
        confirmOrder(id);
      }
    }
  },[]);
  const latest = s.history.find(entry => entry.net > 0);
  const action = (path: string, args: object, msg: string) =>
    run(async () => {
      await api("creators/studio/" + path, args);
    }, msg);
  return (
    <div className="studio" ref={studio} style={{scrollMarginTop: "min(170px, 32vh)"}}>
      {view === "Feed" && (
        <aside aria-label="My simulated earnings" style={{
          position: "fixed", bottom: "max(12px, env(safe-area-inset-bottom))",
          left: 12, zIndex: 30, display: "flex", alignItems: "center",
          background: "#10344a", color: "white", borderRadius: 16,
          boxShadow: "0 4px 18px #06233438", maxWidth: "calc(100vw - 24px)"
        }}>
          <button type="button" style={{background:"transparent",color:"white",padding:"10px 12px",textAlign:"left"}}
            onClick={() => {
              select("Earnings");
              requestAnimationFrame(() => studio.current?.scrollIntoView({block:"start"}));
            }}>
            <Wallet size={20} aria-hidden="true" />
            <span aria-live="polite" aria-atomic="true">
              {!s.enrolled ? "Explore test earnings" : masked ? "Test earnings" : (
                <>
                  My test balance · {money(balance)}
                  <span style={{display:"block",fontSize:12,color:"#92f2df"}}>
                    {latest ? "Last credit · " + labels[latest.kind] + " +" + money(latest.net) : "No recent credits"}
                  </span>
                </>
              )}
            </span>
          </button>
          {s.enrolled && (
            <button type="button" style={{padding:"10px",marginRight:6,fontSize:13,background:"#21506a",color:"white"}}
              aria-label={masked ? "Show feed balance" : "Hide feed balance"}
              onClick={() => mask(!masked)}>{masked ? "Show" : "Hide"}</button>
          )}
        </aside>
      )}
      <div className="row">
        {[
          ["Feed", MessagesSquare],
          ["Earnings", Wallet],
          ["Advertise", Megaphone],
        ].map(([title, Icon]) => (
          <button
            key={String(title)}
            className="pill"
            aria-pressed={view === title}
            type="button"
            onClick={() => select(String(title))}
          >
            <Icon size={18} />
            {String(title)}
          </button>
        ))}
        <small>Test mode · No real payments</small>
      </div>
      {view === "Feed" && !s.enrolled && (
        <div className="paybanner">
          <div>
            <h3>Earn by sharing and helping</h3>
            <small>
              Members share 75% of eligible test revenue. You can join without
              publishing your own post.
            </small>
          </div>
          <button type="button" onClick={() => select("Earnings")}>
            Explore earnings
          </button>
        </div>
      )}
      {view === "Earnings" && (
        <div className="economy">
          <Activity />
          <Recognition />
          <section className="panel">
            <h3>
              <Wallet />
              Community earnings
            </h3>
            <p>
              Your balance refreshes every 30 seconds while this tab is visible. Likes alone earn nothing.
              Share another member’s monetised post to your wall or write a
              reply the author marks helpful. Future eligible sponsored reads
              and premium unlocks fund the simulated rewards. No cash is
              available.
            </p>
            {!s.enrolled ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  action(
                    "join",
                    {},
                    "Test rewards enabled. Share a post or contribute a helpful reply.",
                  )
                }
              >
                Enable test monetisation
              </button>
            ) : (
              <strong>Test monetisation enabled</strong>
            )}
            <div className="balance">
              <small>Available test balance</small>
              <h2>{money(balance)}</h2>
              <button
                type="button"
                disabled={!balance || busy}
                onClick={() =>
                  action(
                    "payout",
                    {},
                    "Test request recorded. No money was transferred.",
                  )
                }
              >
                Request test payout
              </button>
            </div>
            {(
              ["share", "engage", "ad", "unlock", "tip", "request","reserve","release"] as Kind[]
            ).map((k) => (
              <div className="metric" key={k}>
                {labels[k]}
                <b>
                  {money(
                    Math.abs(s.totals.find((x) => x.kind === k)?.net || 0),
                  )}
                </b>
              </div>
            ))}
          </section>
          <section className="panel">
            <h3>
              <Coins />
              Try the revenue split
            </h3>
            <p>Example only. Changes here do not affect your balance.</p>
            <label>
              Eligible test revenue (£)
              <input
                type="number"
                min="0"
                max="100000"
                step=".01"
                value={example || ""}
                onChange={(e) =>
                  estimate(Math.max(0, Math.min(100000, +e.target.value)))
                }
              />
            </label>
            <div className="splitnumbers">
              <label>
                Sharers
                <input
                  type="number"
                  min="0"
                  max="10000"
                  value={sharers}
                  onChange={(e) =>
                    split(
                      Math.min(10000, Math.max(0, Math.floor(+e.target.value))),
                    )
                  }
                />
              </label>
              <label>
                Helpful members
                <input
                  type="number"
                  min="0"
                  max="10000"
                  value={helpers}
                  onChange={(e) =>
                    discuss(
                      Math.min(10000, Math.max(0, Math.floor(+e.target.value))),
                    )
                  }
                />
              </label>
            </div>
            <div className="sharescale" aria-hidden="true">
              {[sharing, engaged, author, fee, pool - sharing - engaged].map(
                (v, i) => (
                  <span
                    key={
                      ["shares", "replies", "author", "platform", "reserve"][i]
                    }
                    style={{ flex: v }}
                  />
                ),
              )}
            </div>
            <div className="metric">
              <div>
                Wall sharers
                <small>
                  {sharers
                    ? "About " + money(sharing / sharers) + " each"
                    : "No eligible sharers"}
                </small>
              </div>
              <b>{money(sharing)}</b>
            </div>
            <div className="metric">
              <div>
                Helpful members
                <small>
                  {helpers
                    ? "About " + money(engaged / helpers) + " each"
                    : "No eligible replies"}
                </small>
              </div>
              <b>{money(engaged)}</b>
            </div>
            <div className="metric">
              Original creator<b>{money(author)}</b>
            </div>
            <div className="metric">
              Kinseso<b>{money(fee)}</b>
            </div>
            {!sharers && !helpers && (
              <div className="metric">
                Unallocated<b>{money(pool)}</b>
              </div>
            )}
            <p>
              50% for sharing, 25% for helpful discussion, 15% for authors and
              10% for Kinseso. If only one member group qualifies, it shares all
              75%. If neither qualifies, that portion stays unallocated.
            </p>
            <details>
              <summary>Eligibility and rounding</summary>
              <p>
                Enable test monetisation first. An active wall share or an
                author-recognised reply qualifies once per member per group.
                Removing it stops future eligibility. Likes, repeated comments
                and ad clicks do not pay. The creator, paying member, viewer and
                relevant advertiser cannot earn member credits on their own
                event.
              </p>
              <p>
                One sponsored read costs 5p of test budget. It requires eight
                seconds of visibility and counts once per viewer, campaign and
                author. Pennies rotate across four reads. Within a group,
                leftover pennies go to randomly selected eligible members.
                Direct tips keep the existing split of 80% for the recipient and
                20% for Kinseso.
              </p>
            </details>
            <h4>Recent test activity</h4>
            {s.history.length === 0 && <small>No earnings recorded yet.</small>}
            {s.history.map((x) => (
              <div key={x.created + x.kind} className="metric">
                <div>
                  {labels[x.kind]}
                  <small>{new Date(x.created).toLocaleString("en-GB")}</small>
                </div>
                <b>{money(x.net)}</b>
              </div>
            ))}
          </section>
        </div>
      )}
      {view === "Advertise" && (
        <div className="economy">
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              if(submitting.current || quote)return;
              submitting.current=true;
              void run(async()=>{
                review(await api("creators/studio/quote",{method,brand,copy,budget:Math.round(amount*100),token:crypto.randomUUID()}));
                report("");
              }).finally(()=>{submitting.current=false;});
            }}
          >
            <h3>
              <Megaphone />
              Sponsor a post
            </h3>
            <p>
              Create a text placement for other members’ ad-enabled posts. Only
              use your own brand. This pilot uses test budgets.
            </p>
            <fieldset disabled={!!quote || busy}>\n            <label>
              Brand
              <input
                required
                maxLength={50}
                value={brand}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <label>
              Advert text
              <textarea
                required
                maxLength={180}
                value={copy}
                onChange={(e) => body(e.target.value)}
              />
            </label>
            <label>
              New campaign test budget (£)
              <input
                type="number"
                required
                min="0.50"
                max="100"
                step=".05"
                value={amount || ""}
                onChange={(e) => budget(+e.target.value)}
              />
            </label>
            <label>Funding method
              <select value={method} onChange={e=>pay(e.target.value)}>
                <option value="demo">Test budget</option>
                <option value="earnings">Use my earnings</option>
                <option value="crypto">Pay with crypto · simulated USDC</option>
                <option disabled={!s.stripe} value="stripe">Stripe test card {s.stripe?"":"· setup needed"}</option>
              </select>
            </label>
            {method==="earnings" && <p>Available {money(balance)} · After reservation {money(balance-Math.round(amount*100))}. Closing the campaign returns unused funds.</p>}
            {method!=="earnings" && <p>Test credits only. Unspent credits expire when you close the campaign.</p>}
            <button disabled={busy || (method==="earnings" && (!s.enrolled || balance<Math.round(amount*100)))} type="submit">Review test budget</button>
            </fieldset>
            {quote && <div className="sponsor">
              <b>{quote.brand} · {money(quote.budget)} · {quote.method}</b>
              {quote.method==="crypto" && <p>{(quote.units/1000000).toFixed(6)} simulated USDC · Base · £0 fee. Fictional rate of £0.80 per token. No wallet transfer.</p>}
              <small>Confirm before {new Date(quote.expires).toLocaleTimeString()}</small>
              <button type="button" disabled={busy} onClick={()=>confirmOrder(quote.id,quote.units)}>Confirm {money(quote.budget)} test budget</button>
              <button type="button" disabled={busy} onClick={()=>review(undefined)}>Back to editing</button>
            </div>}
            <output role="status">{status}</output>
          </form>
          <section className="panel">
            <h3>Placement preview</h3>
            <div className="sponsor">
              <small>ADVERTISEMENT · TEST</small>
              <b>{brand || "Your brand"}</b>
              <p>{copy || "Your message will appear here."}</p>
            </div>
            <small>
              Up to {Math.floor(Math.round(amount * 100) / 5)} eligible reads.
              Ads appear only to other members.
            </small>
            <details><summary>Test receipts and pending quotes</summary>
              {s.orders.map(o=><p key={o.id}>{o.brand} · {o.id.slice(0,8)} · {money(o.budget)} · {o.method} · {o.state}
              {o.method==="stripe" && o.state==="pending" && <button disabled={busy} type="button" onClick={()=>confirmOrder(o.id)}>Check or resume test payment</button>}</p>)}
            </details>
            <h4>My campaigns</h4>
            {!s.campaigns.length && <p>No campaigns yet.</p>}
            {s.campaigns.map((c) => (
              <div key={c.id} className="sponsor">
                <b>{c.brand}</b>
                <p>{c.copy}</p>
                <small>
                  {money(c.spent)} spent of {money(c.budget)} · {money(c.budget-c.spent)} remaining · {c.spent / 5} eligible {c.spent===5?"read":"reads"}
                </small>
                {c.state==="closed"?<strong>Closed · {c.method}</strong>:c.budget - c.spent < 5 ? (
                  <strong>Budget used</strong>
                ) : (
                  <button
                    className="pill"
                    disabled={busy}
                    type="button"
                    onClick={() =>
                      action(
                        "toggle",
                        { id: c.id, active: !c.active },
                        "Campaign updated",
                      )
                    }
                  >
                    {c.active ? "Pause" : "Resume"}
                  </button>
                )}
                {c.state==="active" && <button type="button" disabled={busy} onClick={()=>{if(confirm("Close this campaign? "+(c.method==="earnings"?money(c.budget-c.spent)+" will be returned.":"Unused test credits expire.")))void action("close",{id:c.id},"Campaign closed.");}}>Close campaign</button>}
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
export function Placement({ ad, path }: { ad: Ad; path: string }) {
  const [status, report] = useState("Keep this advert in view for 8 seconds.");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let mounted = true;
    let timer = 0,
      visible = false,
      version = 0,
      done = false;
    function sync() {
      clearTimeout(timer);
      const v = ++version;
      if (done || !mounted) return;
      if (!visible || document.hidden) {
        report("Keep this advert in view for 8 seconds.");
        return;
      }
      report("Checking this test advert…");
      const args = { campaign: ad.id };
      void api(path + "/start", args)
        .then(() => {
          if (v !== version) return;
          report("Keep this advert visible for 8 seconds to check eligibility.");
          timer = window.setTimeout(() => {
            if (v === version && !document.hidden && visible) {
              done = true;
              void api(path + "/read", args).then(result=>{
                if (mounted) report(result.credited ? "Eligible test read recorded." : "No new read counted. This view may already have been recorded or may be ineligible.");
              }).catch(()=>{if(mounted) {done=false; report("Could not confirm this read. Scroll away and back to retry.");}});
            }
          }, 8200);
        })
        .catch(() => {if(mounted && v===version) report("Unable to start the test read. Scroll away and back to retry.");});
    }
    const watch = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.75;
        sync();
      },
      { threshold: [0.75] },
    );
    watch.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      mounted=false;
      version++;
      clearTimeout(timer);
      watch.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [path, ad.id]);
  return (
    <div ref={ref} className="sponsor">
      <small>ADVERTISEMENT · TEST</small>
      <b>{ad.brand}</b>
      <p>{ad.copy}</p>
      <small role="status">{status}</small>
    </div>
  );
}
export function Support({
  price,
  premium,
  path,
  mine,
  run,
  busy,
}: {
  price: number;
  premium: string | null;
  path: string;
  mine: boolean;
  run: Run;
  busy: boolean;
}) {
  const [tip, set] = useState(200);
  const [phase, change] = useState<"ready"|"confirm"|"retry"|"sent"|"duplicate">("ready");
  const sending = useRef(false);
  const token = useRef("");
  function send(){
    if(sending.current || busy) return;
    sending.current=true;
    void run(async()=>{
      try {
        const result=await api(path+"/tip",{amount:tip,token:token.current});
        change(result.credited?"sent":"duplicate");
      } catch(error) {
        change("retry");
        throw error;
      }
    }).finally(()=>{sending.current=false;});
  }
  return (
    <div className="support">
      {price > 0 && (
        <div className="sponsor">
          <strong>
            <LockKeyhole size={16} /> Premium extra · {money(price)}
          </strong>
          {premium ? (
            <p className="posttext">{premium}</p>
          ) : (
            <button
              disabled={busy}
              type="button"
              onClick={() =>
                run(async () => {
                  await api(path + "/unlock", {});
                }, "Test unlock complete. No charge.")
              }
            >
              Unlock for {money(price)} · Test
            </button>
          )}
        </div>
      )}
      {!mine && (
        <div className="row">
          <select
            aria-label="Test tip" disabled={busy || phase!=="ready"}
            value={tip}
            onChange={(e) => set(+e.target.value)}
          >
            {[100, 200, 500, 1000].map((n) => (
              <option key={n} value={n}>
                {money(n)}
              </option>
            ))}
          </select>
          {phase==="ready" ? <button type="button" className="pill" disabled={busy}
            onClick={()=>{token.current=crypto.randomUUID();change("confirm");}}>Send test tip</button> :
            phase==="confirm" || phase==="retry" ? <>
              <span>{phase==="retry"?"Status unknown. Retry the same tip.":"No real payment."}</span>
              <button type="button" disabled={busy} onClick={send}>{phase==="retry"?"Retry":"Confirm"} {money(tip)} test tip</button>
              {phase==="confirm" && <button type="button" disabled={busy} onClick={()=>change("ready")}>Cancel</button>}
            </> : <>
              <span role="status">{phase==="sent"?money(tip)+" test tip sent.":"No additional tip recorded."}</span>
              <button type="button" disabled={busy} onClick={()=>change("ready")}>Tip again</button>
            </>}
        </div>
      )}
    </div>
  );
}
