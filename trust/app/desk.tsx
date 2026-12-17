"use client";
import {DemoLink} from "./CameraStories"
import CloseAccount from "./CloseAccount"
import {useSession} from "next-auth/react"
import {organisations} from "../lib/arrival-options"
import SocialLink from "./social-link";
import { useState, useEffect } from "react";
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
    <h2>{p==="evidence"?"Kinseso Cloud Vault":labels[pages.indexOf(p)]||"Private workspace"}</h2>
    <p>Sign in to open your private workspace.</p>
    <a className="btn" href="/login">Sign in</a>
    {["dashboard","live","devices","evidence"].includes(p)&&<DemoLink/>}
  </main></div></div>
  return <MemberView key={p+":"+(data.user?.email||"member")} page={p}/>
}
function MemberView({ page: p }: { page: string }) {
  const [d, set] = useState<any>(),
    [msg, say] = useState(""),
    [src, play] = useState(""),
    [filter, search] = useState(""),
    [device, choose] = useState(""),
    [url, share] = useState("");
  useEffect(()=>{
    if(p==="incidents"&&d&&location.hash.startsWith("#case-"))document.getElementById(location.hash.slice(1))?.scrollIntoView()
  },[p,!!d])
  async function load() {
    if (p === "dashboard") await api("maintenance", {});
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
          gateway: ["gateway/tasks", "gateway/referrals", "arrival-id/profile"],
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
  useEffect(() => {
    if (p !== "dashboard") return;
    const timer = setInterval(
      () =>
        api("watch", {})
          .then((notifications) =>
            set((old: any) => (old ? { ...old, notifications } : old)),
          )
          .catch(() => say("Monitor offline. Reconnect to check for alerts.")),
      10000,
    );
    return () => clearInterval(timer);
  }, [p]);
  const act = (path: string, b: any = {}, m = "POST", message = "Saved") =>
    run(() => api(path, b, m), message);
  const devices: any[] = d?.devices || [],
    clips: any[] = d?.evidence || [],
    cases: any[] = d?.incidents || [];
  const active = devices.filter((x) => !x.revoked),
    selected = device || active[0]?.id;
  const used = (d?.account?.usage || 0) / 1e6;
  const name = (x: any) =>
    devices.find((y) => y.id === x.device)?.label || x.device;
  const [queue,enqueue]=useState<string[]>([]);
  const watch = (id: string,rest:string[]=[]) =>
    run(
      async () => {play((await api("evidence/" + id + "/playback", {})).url);enqueue(rest)},
      "Playback link valid for five minutes",
    );
  const selector = (
    <label>
      Device
      <select value={selected || ""} onChange={(e) => choose(e.target.value)}>
        {active.map((x) => (
          <option value={x.id} key={x.id}>
            {x.label}
          </option>
        ))}
      </select>
    </label>
  );
  const capacity=(d?.account?.workspaceBytes||96000000)/1e6
  const storageWarning=d?.account?.sharedFull?"Shared storage may not fit a full clip. Keep local copies and contact support.":d?.account?.sharedLow?"Shared storage is running low. Keep local copies.":used>=capacity*0.8?"Account storage nearing capacity. Export important clips before deleting.":""
  const stats = (
    <div className="grid">
      {[
        ["Active devices", active.length + " / 5"],
        ["Recent verified clips", clips.length],
        ["Storage", used.toFixed(2) + " / "+capacity+" MB reserved"],
      ].map(([label, value]) => (
        <div className="panel" key={label}>
          <small>{label}</small>
          <h3>{value}</h3>
          {label==="Storage"&&<>
            <progress aria-label="Account storage used" max={capacity} value={Math.min(capacity,used)} style={{width:"100%"}}/>
            <small>Includes pending clips · 4 MB per clip · 256 MB shared across accounts</small>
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
          <h2>
            {p === "evidence"
              ? "Kinseso Cloud Vault"
              : labels[pages.indexOf(p)] || "Unavailable"}
          </h2>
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
          {src && (
            <video onEnded={()=>{if(queue.length)void watch(queue[0],queue.slice(1))}} key={src} src={src} muted controls autoPlay playsInline />
          )}
          {d && (
            <>
              {p === "dashboard" && (
                <>
                  <SocialLink />
                  {stats}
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
                  <h3>Camera alerts</h3>
                  <p>
                    Keep this dashboard open on a second device. Connection
                    checks run every ten seconds here. A lost signal may mean a
                    power cut, network loss or camera removal.
                  </p>
                  {d.settings.alerts &&
                    d.notifications
                      .filter((n: any) => n.interruption)
                      .slice(0, 5)
                      .map((n: any) => (
                        <a
                          className="notice row"
                          key={n.id}
                          href="/trust/app/incidents"
                        >
                          {n.title} · {time(n.created)} ·{" "}
                          {n.clip
                            ? "Last verified clip protected for 30 days"
                            : "No confirmed clip found"}
                        </a>
                      ))}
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
                          href="/trust/app/incidents"
                        >
                          {x.title} · {time(x.created)}
                        </a>
                      ))}
                </>
              )}
              {p === "devices" && (
                <>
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
                    <Capture
                      key={selected}
                      device={selected}
                      owner={d.account.tenant}
                    />
                  </>
                ) : (
                  <a className="btn" href="/trust/app/devices">
                    Register device
                  </a>
                ))}
              {p === "evidence" && (
                <>
                  <label>
                    Search verified clips
                    <input
                      type="search"
                      placeholder="Device, date or checksum"
                      value={filter}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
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
                  {clips.length>1 && <button type="button" onClick={()=>{
                    const ids=clips.filter(x=>(name(x)+time(x.capture)+x.sha256).toLowerCase().includes(filter.toLowerCase())).sort((a,b)=>a.capture-b.capture).map(x=>x.id)
                    if(ids.length)void watch(ids[0],ids.slice(1))
                  }}>Play matching clips oldest first</button>}
                  {clips
                    .filter((x) =>
                      (name(x) + time(x.capture) + x.sha256)
                        .toLowerCase()
                        .includes(filter.toLowerCase()),
                    )
                    .map((x) => (
                      <section key={x.id} className="panel">
                        <strong>
                          {x.saved ? "Saved • " : "Verified • "}
                          {name(x)}
                        </strong>
                        <h3>{time(x.capture)}</h3>
                        <small>
                          {(x.bytes / 1e6).toFixed(2)} MB · Available until{" "}
                          {time(x.until)}
                          <br />
                          SHA-256 {x.sha256}
                        </small>
                        <div className="row">
                          <button
                            type="button"
                            onClick={() =>
                              act(
                                "evidence/" + x.id + "/save",
                                {},
                                "POST",
                                "Saved for at least 30 days",
                              )
                            }
                          >
                            Keep for 30 days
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
                                    ["original.webm", new Uint8Array(buf)],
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
                                save(b, x.id + ".webm");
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
                              if (confirm("Permanently delete this clip?"))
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
              {p === "incidents" && (
                <>
                  <form
                    className="panel"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const b = Object.fromEntries(
                        new FormData(e.currentTarget),
                      );
                      if (!b.clip) delete b.clip;
                      act("incidents", b);
                    }}
                  >
                    <label>
                      Incident title
                      <input required name="title" />
                    </label>
                    <label>
                      Attach evidence
                      <select name="clip">
                        <option value="">No clip</option>
                        {clips.map((x) => (
                          <option key={x.id} value={x.id}>
                            {name(x)} · {time(x.capture)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="submit">Create incident</button>
                  </form>
                  <div className="row"><a className="btn" href="/report">Search reports</a><a className="btn" href="/ai">Motion review</a></div>
                  {cases.map((x) => (
                    <section className="panel" style={{scrollMarginTop:140}} id={"case-"+x.id} key={x.id}>
                      <small>
                        {time(x.capture || x.created)} · {x.status}
                      </small>
                      <h3>{x.title}</h3>
                      {x.model && (
                        <p>
                          {x.model} · {Math.round(x.score * 100)}% of sampled
                          pixels changed. {["Confirmed","Rejected"].includes(x.status)?"Review recorded.":"Human review required."}
                        </p>
                      )}
                      <label>
                        Review notes
                        <textarea
                          key={x.notes}
                          defaultValue={x.notes}
                          name={"notes-" + x.id}
                        />
                      </label>
                      <div className="row">
                        <button
                          type="button"
                          onClick={() =>
                            act(
                              "incidents/" + x.id,
                              {
                                notes: (
                                  document.getElementsByName(
                                    "notes-" + x.id,
                                  )[0] as HTMLTextAreaElement
                                ).value,
                              },
                              "PATCH",
                            )
                          }
                        >
                          Save notes
                        </button>
                        {x.clip && (
                          <button type="button" onClick={() => watch(x.clip)}>
                            Review clip
                          </button>
                        )}
                        {["Confirmed", "Rejected"].map((status) => (
                          <button
                            type="button"
                            key={status}
                            onClick={() =>
                              act("incidents/" + x.id, { status }, "PATCH")
                            }
                          >
                            {status === "Confirmed" ? "Confirm" : "Reject"}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={()=>{
                            const w=window.open("","_blank")
                            if(!w)return
                            w.opener=null
                            w.document.title="Kinseso incident report"
                            const item=clips.find(c=>c.id===x.clip)
                            for(const line of ["Kinseso TrustCloud · Incident report",x.title,"Case "+x.id,new Date(x.capture||x.created).toISOString(),x.status,x.notes||"No saved notes","Clip "+(x.clip||"None"),"SHA-256 "+(item?.sha256||"Unavailable"),"Generated "+new Date().toISOString()]){
                              const el=w.document.createElement("p");el.style.overflowWrap="anywhere";el.textContent=line;w.document.body.appendChild(el)
                            }
                            w.print()
                          }}>Print or save PDF</button>
                        <button type="button" onClick={() => save(x, "incident.json")}
                        >
                          Export case
                        </button>
                      </div>
                    </section>
                  ))}
                </>
              )}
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
                            <option value="168">Seven days</option>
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
                <section className="panel">
                  <h3>Pre-Arrival Gateway</h3>
                  <a className="link" href="/arrival-partners">View partner availability and simulated fields</a>
                  <p>
                    Plan your UK arrival. These steps are a rehearsal. There is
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
                  <h3>Arrival checklist</h3>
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
              )}
              {p === "billing" && (
                <>
                  {stats}
                  {storageWarning&&<p role="status">{storageWarning}</p>}
                  <section className="panel">
                    <div className="row"><a href="/payments">Card payment availability</a><a href="/crypto">Crypto terminal</a><a href="/trust/creators?view=advertise">Campaign payments</a><a href="/trust/creators?view=earnings">Earnings</a></div>
                    <h3>
                      Test billing • {d.plans.selection?.plan || "Free pilot"}
                    </h3>
                    <p>
                      These plans simulate a selection. No live charges or quota
                      changes.
                    </p>
                    <div className="row">
                      {d.plans.plans.map((plan: string) => (
                        <button
                          type="button"
                          key={plan}
                          onClick={() =>
                            run(async () => {
                              const x = await api("billing/checkout", { plan });
                              if (x.url) location.assign(x.url);
                            })
                          }
                        >
                          {plan}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => act("billing/checkout", { cancel: true })}
                    >
                      Cancel simulation
                    </button>
                    <p>
                      Test payment confirmations · {d.plans.invoices.length}
                    </p>
                    {d.plans.invoices.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          run(async () =>
                            location.assign(
                              (await api("billing/portal", {})).url,
                            ),
                          )
                        }
                      >
                        Manage test subscription
                      </button>
                    )}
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
