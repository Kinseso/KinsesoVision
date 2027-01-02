"use client";
import {includesClip} from "../lib/case-timeline";
import {LibraryTools,LibraryRow,matchClip,emptyFilter} from "./RecordingLibrary";
import MjpegPlayer from "./MjpegPlayer"
import FileBackup from "./FileBackup";
import RecoveryRehearsal from "./RecoveryRehearsal";
import CaseBoard from "./CaseBoard";
import CameraMonitor from "./CameraMonitor";
import PendingUploads from "./PendingUploads";
import {DemoLink} from "./CameraStories"
import CloseAccount from "./CloseAccount"
import {useSession} from "next-auth/react"
import PlanPanel from "./PlanPanel"
import {organisations} from "../lib/arrival-options"
import GatewayChecklist from "./GatewayChecklist"
import SocialLink from "./social-link";
import { useState, useEffect, useRef } from "react";
import {useEffectEvent} from "./event";
import {
  LayoutDashboard,
  Camera,
  Video,
  FolderLock,
  ScanLine,
  IdCard,
  ListChecks,
  CreditCard,
  Settings,
} from "lucide-react";
import { api } from "./site";
import { archive } from "../lib/archive";
import Capture, { digest } from "./capture";
const pages = [
  "dashboard",
  "devices",
  "live",
  "evidence",
  "incidents",
  "arrival-id",
  "gateway",
  "billing",
  "settings",
  "admin",
];
const labels = [
  "Dashboard",
  "Devices",
  "Live capture",
  "Evidence Vault",
  "Incidents",
  "ArrivalID",
  "Gateway",
  "Billing",
  "Settings",
  "Administration",
];
const purpose:Record<string,string>={
  dashboard:"Check the status of your test cameras and review recent activity.",
  devices:"Register a test camera and manage which devices can send recordings.",
  live:"Record a sample clip and optionally log a trip. Set up the camera while parked.",
  evidence:"Back up videos from a memory card, phone or USB drive and check saved clips.",
  incidents:"Review flagged moments against the original footage and add notes to a case.",
  "arrival-id":"Practise a travel checklist with fictional details and control consent for each preview.",
  gateway:"Review moving and settled-resident tasks, and separately explore sample partner availability. No personal details are sent to partners.",
  settings:"Manage sharing, privacy and alert preferences for your account."
}
const icons = [
  LayoutDashboard,
  Camera,
  Video,
  FolderLock,
  ScanLine,
  IdCard,
  ListChecks,
  CreditCard,
  Settings,
];
const time = (x: number) => (x ? new Date(x).toLocaleString("en-GB") : "Never");
function save(x: any, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    x instanceof Blob
      ? x
      : new Blob([JSON.stringify(x, null, 2)], { type: "application/json" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export default function Desk({ page: p }: { page: string }) {
  const {status,data}=useSession()
  if(status==="loading")return <main role="status">Checking account…</main>
  if(status!=="authenticated")return <div className="desk"><div className="wrap workspace" style={{display:"block"}}><main>
    <div className="eyebrow">PRIVATE PILOT</div>
    <h1>{p==="evidence"?"Kinseso Cloud Vault":labels[pages.indexOf(p)]||"Private workspace"}</h1>
    {purpose[p]&&<p>{purpose[p]}</p>}
    <p>Sign in to open your private workspace.</p>
    <a className="btn" href="/login">Sign in</a>
    {["dashboard","live","devices","evidence","incidents"].includes(p)&&<DemoLink/>}
  </main></div></div>
  return <MemberView key={p+":"+(data.user?.email||"member")} page={p}/>
}
function MemberView({ page: p }: { page: string }) {
  const [d, set] = useState<any>(),
    [msg, say] = useState(""),
    [src, play] = useState(""),
    [avi, setAvi] = useState(false),
    [filter, search] = useState(emptyFilter),
    [picks,selectClips]=useState<string[]>([]),
    [device, choose] = useState(""),
    [url, share] = useState("");
  useEffect(()=>{
    if(p==="dashboard" && d && location.hash==="#monitor-heading") document.getElementById("monitor-heading")?.scrollIntoView()
    if(p==="evidence" && d && ["#expiring","#import"].includes(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView()
  },[p,!!d])
  async function load() {
    if (p === "dashboard" || p==="evidence") await api("maintenance", {});
    const account = await api("account");
    if (p === "live" && !device)
      choose(new URLSearchParams(location.search).get("device") || "");
    if (p === "admin") {
      set({ admin: await api("admin") });
      return;
    }
    if (p === "incidents" || p === "dashboard") await api("jobs", {});
    const paths = [
      "devices",
      "evidence",
      "incidents",
      "settings",
      ...((
        {
          evidence: ["shares"],
          dashboard: ["notifications"],
          billing: ["billing/plans"],
          "arrival-id": ["arrival-id/profile"],
          gateway: ["gateway/checklist", "gateway/tasks", "gateway/referrals", "arrival-id/profile"],
        } as any
      )[p] || []),
    ];
    const out: any = { account };
    await Promise.all(
      paths.map(async (path) => {
        out[path.split("/").pop()] = await api(path);
      }),
    );
    if (out.profile) out.consents = await api("arrival-id/consents");
    else if (p === "gateway") out.consents = [];
    set(out);
  }
  async function run(fn: () => Promise<any>, message = "Saved") {
    say("Working…");
    try {
      await fn();
      await load();
      say(message);
    } catch (e: any) {
      say(e.message);
    }
  }
  const initialLoad = useEffectEvent(load);
  useEffect(() => {
    initialLoad().catch((e) => say(e.message));
  }, []);
  const [checking,checkingNow]=useState(false)
  const [offline,monitorOffline]=useState(false)
  const inFlight=useRef(false)
  const refreshMonitor=useEffectEvent(async()=>{
    if(inFlight.current||!d||p!=="dashboard")return
    if(!navigator.onLine){monitorOffline(true);return}
    inFlight.current=true
    checkingNow(true)
    try{
      const info=await api("watch",{dashboard:true})
      if(!Array.isArray(info?.cameras)||!Array.isArray(info.notifications)||!Array.isArray(info.interruptions))throw Error("Invalid response")
      set((old:any)=>old&&({...old,devices:info.cameras,notifications:info.notifications,
        monitor:info,settings:{...old.settings,alerts:info.alerts}}))
      monitorOffline(!navigator.onLine)
    }catch{monitorOffline(true)}
    finally{inFlight.current=false;checkingNow(false)}
  })
  const monitoring=p==="dashboard"&&!!d
  useEffect(()=>{
    if(!monitoring)return
    const refresh=()=>void refreshMonitor()
    const disconnect=()=>monitorOffline(true)
    const visible=()=>{if(!document.hidden)refresh()}
    refresh()
    const timer=setInterval(refresh,10000)
    window.addEventListener("online",refresh)
    window.addEventListener("offline",disconnect)
    document.addEventListener("visibilitychange",visible)
    return ()=>{
      clearInterval(timer)
      window.removeEventListener("online",refresh)
      window.removeEventListener("offline",disconnect)
      document.removeEventListener("visibilitychange",visible)
    }
  },[monitoring,refreshMonitor])
  const act = (path: string, b: any = {}, m = "POST", message = "Saved") =>
    run(() => api(path, b, m), message);
  const devices: any[] = d?.devices || [],
    clips: any[] = d?.evidence || [],
    cases: any[] = d?.incidents || [];
  const active = devices.filter((x) => !x.revoked),
    selected = device ? active.find(x => x.id === device)?.id : active[0]?.id;
  const now = Date.now();
  const expiring = clips.filter(x => x.until > now && x.until <= now + 86400000)
    .sort((a, b) => a.until - b.until);
  const used = (d?.account?.usage || 0) / 1e6;
  const name = (x: any) =>
    (x.view&&x.view!=="Unlabelled"?x.view+" · ":"")+(x.ext ? x.source+" · "+x.ext.toUpperCase()+" · "+x.id.slice(-6) : devices.find((y) => y.id === x.device)?.label || x.device)
  const matching=clips.filter(x=>matchClip(x,name(x),filter))
  const picked=picks.map(id=>clips.find(c=>c.id===id)).filter(Boolean).map(c=>({...c,label:name(c)}))
  const removePick=(id?:string)=>selectClips(old=>id?old.filter(x=>x!==id):[])
  const [queue,enqueue]=useState<string[]>([]);
  const watch = (id: string,rest:string[]=[]) =>
    run(
      async () => {
        const grant=await api("evidence/" + id + "/playback", {})
        setAvi(clips.find(c=>c.id===id)?.ext==="avi")
        play(grant.url);enqueue(rest)
        requestAnimationFrame(()=>document.getElementById("vault-player")?.scrollIntoView({block:"center"}))
      },
      "Playback link valid for five minutes",
    );
  const selector = (
    <label>
      Device
      <select value={selected || ""} onChange={(e) => choose(e.target.value)}>
        {!selected && <option value="" disabled>Choose an active camera</option>}
        {active.map((x) => (
          <option value={x.id} key={x.id}>
            {x.label}
          </option>
        ))}
      </select>
    </label>
  );
  const capacity=(d?.account?.workspaceBytes??0)/1e6
  const storageWarning=d?.account?.sharedFull?"Shared storage may not fit a full clip. Keep local copies and contact support.":d?.account?.sharedLow?"Shared storage is running low. Keep local copies.":capacity===0?"A subscription is required for new recordings. Existing evidence remains available.":used>=capacity*(d?.account?.storageAlert??80)/100?"Account storage nearing capacity. Export important clips before deleting.":""
  const stats = (
    <div className="grid">
      {[
        ["Active devices", (d?.monitor?.cameras.length??d?.account?.cameras??0) + " / "+(d?.account?.limits?.cameras??0)],
        ["Recent verified clips", clips.length],
        ["Storage", used.toFixed(2) + " / "+capacity+" MB reserved"],
      ].map(([label, value]) => (
        <div className="panel" key={label}>
          <small>{label}</small>
          <h3>{value}</h3>
          {label==="Storage"&&<>
            <progress aria-label="Account storage used" max={capacity||1} value={Math.min(capacity,used)} style={{width:"100%"}}/>
            <small>Includes pending clips · 4 MB per live clip · 16 MB per imported file · 256 MB shared across accounts</small>
          </>}
        </div>
      ))}
    </div>
  );
  return (
    <div className="desk">
      <div className="wrap workspace" style={{display:"block"}}>
        <main>
          <div className="eyebrow">PRIVATE PILOT</div>
          <h1>
            {p === "evidence"
              ? "Kinseso Cloud Vault"
              : labels[pages.indexOf(p)] || "Unavailable"}
          </h1>
          {d?.account&&<p>{d.account.limits.name} · <a href="/pricing">View plans and manage access</a></p>}
          <output className="notice">{msg || (!d ? "Loading…" : "")}</output>
          {msg === "Sign in required" && (
            <a
              className="btn"
              href="/login"
              target="_top"
            >
              Sign in
            </a>
          )}
          {src && <section id="vault-player">
            {avi?<MjpegPlayer key={src} label="Vault recording" src={src} autoPlay onEnded={()=>{if(queue.length)void watch(queue[0],queue.slice(1))}}/>:
              <video onError={()=>say("Preview unavailable. Download the original to use a compatible player.")} onEnded={()=>{if(queue.length)void watch(queue[0],queue.slice(1))}} key={src} src={src} muted controls autoPlay playsInline />}
            <button type="button" onClick={()=>{play("");enqueue([])}}>Close playback</button>
          </section>}
          {d && (
            <>
              {["dashboard", "devices", "evidence"].includes(p) &&
                <PendingUploads key={d.account.tenant} owner={d.account.tenant} devices={devices}/>}
              {["dashboard","devices","live"].includes(p)&&<p><a className="link" href="/trust/app/evidence#import">Back up a memory card, USB drive or phone video</a></p>}
              {p === "dashboard" && (
                <>
                  <SocialLink />
                  <CameraMonitor monitor={d.monitor} cameras={active} checking={checking}
                    offline={offline} check={()=>void refreshMonitor()}/>
                  {stats}
                  <a href="/trust/app/incidents" className="btn">Review incidents · {d.monitor?.open??cases.filter(x=>x.status==="Review").length} open</a>
                  {expiring.length > 0 && <section className="panel">
                    <h3>Expiring within 24 hours · {expiring.length}</h3>
                    <p>The first clip expires at {time(expiring[0].until)}. Download a copy or extend retention if your plan allows it.</p>
                    <a className="btn" href="/trust/app/evidence#expiring">Review expiring clips</a>
                  </section>}
                  <DemoLink/>
                  {storageWarning&&<p role="status">{storageWarning}</p>}
                  <section className="panel">
                    <h3>
                      {active.length
                        ? "Capture another clip"
                        : "Connect your first device"}
                    </h3>
                    <p>
                      Register a browser, record a test scene and wait for cloud
                      verification before disconnecting.
                    </p>
                    <a
                      className="btn"
                      href={active.length ? "/trust/app/live" : "/trust/app/devices"}
                    >
                      {active.length ? "Live capture" : "Register device"}
                    </a>
                  </section>
                  <h3>Recent activity</h3>
                  {!clips.length && <p>No verified clips yet.</p>}
                  {clips.slice(0, 4).map((x) => (
                    <div className="panel" key={x.id}>
                      <strong>Verified</strong> · {name(x)} · {time(x.verified)}
                    </div>
                  ))}
                  {d.settings.alerts &&
                    d.notifications
                      .filter((n: any) => !n.interruption)
                      .slice(0, 4)
                      .map((x: any) => (
                        <a
                          className="notice row"
                          key={x.id}
                          href={x.security?"/trust/app/evidence":"/trust/app/incidents#case-"+x.id}
                        >
                          {x.title} · {time(x.created)}{x.detail&&<small>{x.source} · {x.confidence}. {x.detail}</small>}
                        </a>
                      ))}
                </>
              )}
              {p === "devices" && (
                <>
                  <a className="link" href="/trust/connect" target="_blank" rel="noreferrer">Connect a device · phone, Wi-Fi, card or NFC (new tab)</a>
                  <form
                    className="panel"
                    onSubmit={(e) => {
                      e.preventDefault();
                      act("devices", {
                        label: new FormData(e.currentTarget).get("label"),
                      });
                    }}
                  >
                    <label>
                      Camera label
                      <input
                        name="label"
                        placeholder="Test camera"
                        required
                        maxLength={80}
                      />
                    </label>
                    <button type="submit">Register device</button>
                  </form>
                  {devices.map((x) => (
                    <section className="panel" key={x.id}>
                      <h3>{x.label}</h3>
                      <p>
                        {x.model} ·{" "}
                        {x.revoked
                          ? "Revoked"
                          : Date.now() - x.lastSeen < 25000
                            ? "Recent connection"
                            : x.lastSeen
                              ? "Offline"
                              : "Registered"}{" "}
                        · Last heartbeat {time(x.lastSeen)}
                      </p>
                      {!x.revoked && (
                        <div className="row">
                          <a href={"/trust/app/live?device=" + x.id} className="btn">
                            Pair and record
                          </a>
                          <details>
                            <summary>Simulate tamper alert</summary>
                            <p>
                              Test only. Adds an alert to your dashboard and
                              incidents. No hardware signal or external
                              notification.
                            </p>
                            <div className="row">
                              {["Removal", "Power cut", "Impact"].map(
                                (event) => (
                                  <button
                                    type="button"
                                    key={event}
                                    onClick={() =>
                                      act(
                                        "devices/" + x.id + "/simulate",
                                        { event },
                                        "POST",
                                        "Test alert saved in Dashboard and Incidents",
                                      )
                                    }
                                  >
                                    {event}
                                  </button>
                                ),
                              )}
                            </div>
                          </details>
                          <button
                            type="button"
                            className="danger"
                            onClick={() => act("devices/" + x.id + "/revoke")}
                          >
                            Revoke
                          </button>
                        </div>
                      )}
                    </section>
                  ))}
                </>
              )}
              {p === "live" &&
                (active.length ? (
                  <>
                    {selector}
                    {storageWarning&&<p role="status">{storageWarning}</p>}
                    <p>
                      Pair a USB camera, compatible dashcam or virtual camera.
                      Remote live viewing is unavailable.
                    </p>
                    {selected ? <Capture
                      key={selected}
                      device={selected}
                      advanced={d.account.limits.advanced}
                      owner={d.account.tenant}
                    /> : <p role="alert">This camera is unavailable. Choose an active camera to continue.</p>}
                  </>
                ) : (
                  <a className="btn" href="/trust/app/devices">
                    Register device
                  </a>
                ))}
              {p === "evidence" && (
                <>
                  <FileBackup key={"import-"+d.account.tenant} owner={d.account.tenant}
                    capacity={d.account.workspaceBytes} used={d.account.usage} refresh={load}/>
                  <RecoveryRehearsal/>
                  {!!expiring.length && <section className="panel" id="expiring">
                    <h3>Expiring within 24 hours</h3>
                    <p>Choose a clip to save a copy or check retention.</p>
                    {expiring.map(x => <div key={x.id}>
                      <a className="link" href={"#clip-"+x.id} onClick={() => search(emptyFilter)}>
                        {name(x)} · expires {time(x.until)}
                      </a>
                    </div>)}
                  </section>}
                  <LibraryTools filter={filter} change={search} count={matching.length} rows={picked} remove={removePick} refresh={load}/>
                  {!clips.length && (
                    <a href="/trust/app/live" className="link">
                      Record a clip to get started
                    </a>
                  )}
                  {url && (
                    <label>
                      Recipient link • Expires in one hour
                      <input
                        readOnly
                        value={url}
                        onFocus={(e) => e.target.select()}
                      />
                    </label>
                  )}
                  {matching.length>1 && <button type="button" onClick={()=>{
                    const ids=matching.slice().sort((a,b)=>a.capture-b.capture).map(x=>x.id)
                    if(ids.length)void watch(ids[0],ids.slice(1))
                  }}>Play matching clips oldest first</button>}
                  {matching
                    .map((x) => (
                      <section id={"clip-"+x.id} key={x.id} className="panel">
                        <strong>
                          {x.saved ? "Saved • " : "Verified • "}
                          {name(x)}
                        </strong>
                        <LibraryRow clip={x} selected={picks.includes(x.id)} refresh={load}
                          toggle={()=>selectClips(old=>old.includes(x.id)?old.filter(id=>id!==x.id):[...old,x.id])}/>
                        <h3>{x.ext?"File modified · ":""}{time(x.capture)}</h3>
                        {x.ext&&<p>Imported {time(x.verified)} · The file date may differ from the recording time. If preview fails, download the original.</p>}
                        <small>
                          {(x.bytes / 1e6).toFixed(2)} MB · Available until{" "}
                          {time(x.until)}
                          <br />
                          SHA-256 {x.sha256}
                        </small>
                        <div className="row">
                          <a className="btn" href={"/trust/app/incidents?clip="+encodeURIComponent(x.id)}>Create case from clip</a>
                          {cases.filter(c=>includesClip(c,x.id)).map(c=>
                            <a key={c.id} className="link" href={"/trust/app/incidents#case-"+c.id}>Open case · {c.title}</a>)}

                          <button
                            type="button" disabled={!d.account.limits.days}
                            onClick={() =>
                              act(
                                "evidence/" + x.id + "/save",
                                {},
                                "POST",
                                "Retention updated",
                              )
                            }
                          >
                            Keep for {d.account.limits.days} days
                          </button>
                          <button type="button" onClick={() => watch(x.id)}>
                            Play
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              run(async () => {
                                const base = "evidence/" + x.id;
                                const manifest = await api(
                                  base + "/export",
                                  {},
                                );
                                const buf = await (
                                  await fetch(
                                    (await api(base + "/playback", {})).url,
                                  )
                                ).arrayBuffer();
                                if ((await digest(buf)) !== manifest.sha256)
                                  throw Error("Integrity mismatch");
                                save(
                                  archive([
                                    ["original."+(x.ext??"webm"), new Uint8Array(buf)],
                                    [
                                      "manifest.json",
                                      new TextEncoder().encode(
                                        JSON.stringify(manifest, null, 2),
                                      ),
                                    ],
                                  ]),
                                  x.id + ".zip",
                                );
                              }, "Export hash verified")
                            }
                          >
                            Export evidence ZIP
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              run(async () => {
                                const r = await fetch(
                                  (
                                    await api(
                                      "evidence/" + x.id + "/playback",
                                      {},
                                    )
                                  ).url,
                                );
                                const b = await r.blob();
                                if (
                                  (await digest(await b.arrayBuffer())) !==
                                  x.sha256
                                )
                                  throw Error("Integrity mismatch");
                                save(b, x.id + "."+(x.ext??"webm"));
                              }, "Download hash verified")
                            }
                          >
                            Download original
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              run(
                                async () =>
                                  save(
                                    await api(
                                      "evidence/" + x.id + "/export",
                                      {},
                                    ),
                                    x.id + ".json",
                                  ),
                                "Manifest exported",
                              )
                            }
                          >
                            Export manifest
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const recipient = prompt(
                                "Recipient ID from Settings. Downloads cannot be recalled.",
                              );
                              if (recipient)
                                run(
                                  async () =>
                                    share(
                                      location.origin +
                                        (
                                          await api(
                                            "evidence/" + x.id + "/share",
                                            { recipient },
                                          )
                                        ).url,
                                    ),
                                  "Link created",
                                );
                            }}
                          >
                            Share
                          </button>
                          <button
                            type="button"
                            className="danger"
                            onClick={() => {
                              if (confirm(cases.some(c=>includesClip(c,x.id)) ? "This clip is linked to a case. Deleting it prevents playback and case ZIP downloads. Permanently delete it?" : "Permanently delete this clip?"))
                                act("evidence/" + x.id, undefined, "DELETE");
                            }}
                          >
                            Delete
                          </button>
                        </div>
                        {d.shares
                          .filter(
                            (g: any) =>
                              g.clip === x.id &&
                              !g.revoked &&
                              g.expires > Date.now(),
                          )
                          .map((g: any) => (
                            <button
                              type="button"
                              key={g.id}
                              onClick={() => {
                                share("");
                                act("shares/" + g.id, undefined, "DELETE");
                              }}
                            >
                              Revoke share · {g.recipient.slice(0, 8)}
                            </button>
                          ))}
                      </section>
                    ))}
                  {clips.length >= 100 && clips.length % 100 === 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const more = await api(
                            "evidence?before=" + clips.at(-1).created,
                          );
                          if (!more.length) say("No older clips");
                          set({ ...d, evidence: [...clips, ...more] });
                        } catch {
                          say("Unable to load older clips");
                        }
                      }}
                    >
                      Load older clips
                    </button>
                  )}
                </>
              )}
              {p === "incidents" && <CaseBoard initial={cases} clips={clips} name={name}/>}
              {p === "arrival-id" && (
                <section className="panel">
                  <a className="link" href="/arrival-partners">Airline, airport and seaport partner preview</a>
                  <p>Do not enter financial, passport or banking information. This cannot grant entry or check you in.</p>
                  <h3>Identity sandbox • {d.profile?.status || "Optional"}</h3>
                  <p>
                    Use an invented alias only. No external verification or real
                    documents.
                  </p>
                  {!d.profile ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        act(
                          "arrival-id/profile",
                          { name: new FormData(e.currentTarget).get("name") },
                          "PUT",
                        );
                      }}
                    >
                      <label>
                        Test alias
                        <input required name="name" />
                      </label>
                      <button type="submit">Opt in and save</button>
                    </form>
                  ) : (
                    <>
                      <h3>{d.profile.name}</h3>
                      <div className="row">
                        {!d.profile.document ? (
                          <button
                            type="button"
                            onClick={() => act("arrival-id/documents")}
                          >
                            Add synthetic document
                          </button>
                        ) : d.profile.status !== "Pending" ? (
                          <button
                            type="button"
                            onClick={() => act("arrival-id/verification")}
                          >
                            Request sandbox check
                          </button>
                        ) : (
                          "Synthetic document on file"
                        )}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const form = new FormData(e.currentTarget);
                          act("arrival-id/consents", {
                            hours: Number(form.get("hours")),
                            attributes: form.getAll("attributes"),
                            recipient: new FormData(e.currentTarget).get(
                              "recipient",
                            ),
                          });
                        }}
                      >
                        <label>
                          Demo partner name
                          <select name="recipient" required defaultValue="">
                            <option value="" disabled>Choose a simulated partner</option>
                            {organisations.map(org=><option key={org}>{org}</option>)}
                          </select>
                        </label>
                        <fieldset>
                          <legend>Fields for the simulated referral</legend>
                          {[
                            "alias",
                            "check status",
                            "synthetic document present",
                          ].map((field) => (
                            <label key={field}>
                              <input
                                type="checkbox"
                                style={{
                                  display: "inline",
                                  width: "auto",
                                  marginRight: 10,
                                }}
                                disabled={!d.account.limits.advanced&&field!=="alias"}
                                name="attributes"
                                value={field}
                                defaultChecked={field === "alias"}
                              />
                              {field}
                            </label>
                          ))}
                        </fieldset>
                        <label>
                          Access duration
                          <select name="hours" defaultValue="24">
                            <option value="1">One hour</option>
                            <option value="24">One day</option>
                            <option disabled={!d.account.limits.advanced} value="168">Seven days</option>
                          </select>
                        </label>
                        <button type="submit">
                          Grant Gateway referral consent
                        </button>
                      </form>
                      {d.consents.map((x: any) => (
                        <div key={x.id} className="row">
                          {x.recipient} · {x.attributes.join(", ")} ·{" "}
                          {x.withdrawn
                            ? "Withdrawn"
                            : x.expires <= Date.now()
                              ? "Expired"
                              : time(x.expires)}
                          {!x.withdrawn && (
                            <button
                              type="button"
                              onClick={() =>
                                act(
                                  "arrival-id/consents/" + x.id,
                                  undefined,
                                  "DELETE",
                                )
                              }
                            >
                              Withdraw
                            </button>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </section>
              )}
              {p === "gateway" && (
                <>
                <GatewayChecklist items={d.checklist} busy={msg==="Working…"} onToggle={(task,done)=>act("gateway/checklist",{task,done},"PATCH")}/>
                <section className="panel">
                  <h3>Travel and partner sandbox</h3>
                  <a className="link" href="/arrival-partners">View partner availability and simulated fields</a>
                  <p>
                    Practise planning a move. These steps are a rehearsal. There is
                    no booking, bank connection or wallet.
                  </p>
                  <ol>
                    <li>
                      <b>Book</b> · Check flight, visa and eSIM arrangements
                      independently.
                    </li>
                    <li>
                      <b>Verify</b> · Try a synthetic document in{" "}
                      <a className="link" href="/trust/app/arrival-id">
                        ArrivalID
                      </a>
                      .
                    </li>
                    <li>
                      <b>Prepare funds</b> · Check access with your own
                      provider. Partner preloading is unavailable.
                    </li>
                    <li>
                      <b>Land</b> ·{" "}
                      <a className="link" href="/trust/app/devices">
                        Set up SecureStream
                      </a>{" "}
                      when ready.
                    </li>
                  </ol>
                  <h3>Legacy arrival checklist (rehearsal)</h3>
                  {[
                    "Check travel documents",
                    "Arrange accommodation",
                    "Prepare proof of address",
                    "Review local services",
                  ].map((task) => {
                    const done = d.tasks.find((x: any) => x.id === task)?.done;
                    return (
                      <div key={task} className="row">
                        <button
                          type="button"
                          onClick={() =>
                            act("gateway/tasks", { task, done: !done }, "PATCH")
                          }
                        >
                          {done ? "Undo" : "Complete"}
                        </button>
                        {task} {done ? "✓" : ""}
                      </div>
                    );
                  })}
                  <h3>Referral sandbox</h3>
                  <p>
                    No details are sent. Grant consent in{" "}
                    <a className="link" href="/trust/app/arrival-id">
                      ArrivalID
                    </a>{" "}
                    to simulate a referral.
                  </p>
                  {d.consents
                    .filter((x: any) => !x.withdrawn && x.expires > Date.now())
                    .map((x: any) => (
                      <div className="row" key={x.id}>
                        <button type="button" onClick={()=>act("gateway/referrals",{consent:x.id})}>Simulate referral to {x.recipient}</button>
                        {organisations.includes(x.recipient)&&<button type="button" onClick={async()=>{
                          try{
                           const result=await api("gateway/partner-preview",{consent:x.id,recipient:x.recipient})
                           say("Sandbox only · "+result.recipient+" · "+result.fields.join(", ")+" · No transmission or travel approval.")
                          }catch(error){say(error instanceof Error?error.message:"Preview unavailable")}
                        }}>Check consent for {x.recipient}</button>}
                      </div>
                    ))}
                  {d.referrals.map((x: any) => (
                    <p key={x.id}>
                      {x.recipient} · {x.status}
                    </p>
                  ))}
                </section>
                </>
              )}
              {p === "billing" && (
                <>
                  {stats}
                  <a href="/trust/app/incidents" className="btn">Review incidents · {cases.filter(x=>x.status==="Review").length} open</a>
                  <DemoLink/>
                  {storageWarning&&<p role="status">{storageWarning}</p>}
                  <section className="panel">
                    <div className="row"><a href="/payments">Card payment availability</a><a href="/crypto">Crypto terminal</a><a href="/trust/creators?view=advertise">Campaign payments</a><a href="/trust/creators?view=earnings">Earnings</a></div>
                    <PlanPanel limits={d.account.limits}/>
                  </section>
                </>
              )}
              {p === "settings" && (
                <section className="panel">
                  <h3>Privacy and access</h3>
                  <label>
                    Recipient ID
                    <input
                      readOnly
                      value={d.account.tenant}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <p>
                    Only signed-in recipients with site access can use a share.
                  </p>
                  <div className="row">
                    <button
                      type="button"
                      onClick={() =>
                        act("settings", { alerts: !d.settings.alerts })
                      }
                    >
                      {d.settings.alerts ? "Hide" : "Show"} dashboard alerts
                    </button>
                    <button
                      type="button"
                      onClick={() => save(d, "workspace-summary.json")}
                    >
                      Download summary
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        if (window.confirm("Send an account deletion request for manual review? No files will be deleted now.")) {
                          void act("settings", { delete: true }, "POST", "Deletion request logged for manual review")
                        }
                      }}
                    >
                      Request account deletion
                    </button>
                    <a href="/api/auth/signout" target="_top">
                      Sign out
                    </a>
                  </div>
                  <CloseAccount/>
                </section>
              )}
              {p === "admin" &&
                d.admin.map((x: any) => (
                  <div key={x.kind} className="panel">
                    {x.kind} · {x.total}
                  </div>
                ))}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
