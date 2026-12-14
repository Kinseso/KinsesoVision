"use client";
import { useSession } from "next-auth/react";
import SocialLink from "./social-link";
import { Hub } from "./hub";
import Community from "./community";
import { useState, useEffect } from "react";
import {
  CloudCheck,
  CloudUpload,
  Menu,
  ChevronDown,
  FolderLock,
  Video,
  Car,
  House,
  Building2,
  Truck,
  Warehouse,
  X,
  CirclePlay,
  BrainCircuit,
} from "lucide-react";
import Desk from "./desk";
export const features = [
  {
    name: "SecureStream",
    path: "securestream",
    Icon: CloudUpload,
    summary:
      "Record short clips and check that each one has reached the cloud.",
    detail:
      "Pair a browser camera and start recording with permission. Keep this tab open. A network interruption can delay uploads. Only clips marked Verified are available after device loss. Choose a webcam-compatible USB dashcam or an authorised video source exposed as a virtual camera. Hardware trials are pending.",
  },
  {
    name: "KSEE AI",
    path: "ksee",
    Icon: BrainCircuit,
    summary:
      "Find possible motion in your clips and decide what needs attention.",
    detail:
      "The pilot compares changes in brightness across frames. Camera movement and changes in light can trigger suggestions. Review every flag yourself. This pilot cannot identify people, accidents or crime.",
  },
  {
    name: "Evidence Vault",
    path: "evidence-vault",
    Icon: FolderLock,
    summary:
      "Replay verified originals, share access and export a record of integrity.",
    detail:
      "Verified pilot clips are available for seven days by default. Keep a clip for 30 days or download a separate backup. Clips may be deleted earlier. SHA-256 lets you check that a copy matches the original bytes. It cannot establish authenticity or guarantee court acceptance.",
  },
];
const other = [
  [
    "arrival-id",
    "ArrivalID",
    "Create an optional alias and practise granting consent using a synthetic identity document. No real identity checks take place.",
  ],
  [
    "gateway",
    "Gateway",
    "Organise your arrival checklist and simulate partner referrals. No bank accounts are opened and no information is sent to partners.",
  ],
  [
    "about",
    "About Kinseso Groups",
    "We build tools that help people preserve video evidence and control who can access it. SecureStream works independently of our optional arrival services.",
  ],
  [
    "privacy",
    "Privacy • pilot draft",
    "Use synthetic scenes and aliases only. Kinseso sign-in identifies your private workspace. Joining Social Hub makes your creator name, bio, storefront, posts and replies visible to other members. Likes and follows inform recommendations. Shop clicks count towards aggregate statistics. Never post private information. Clips are accessible for seven days, extended to 30 days when saved or linked by a connection alert. Pending footage is cached on this browser until synced or cleared. Other pilot records persist until reviewed for deletion. Request removal in Settings. Never record bystanders or upload sensitive documents.",
  ],
  [
    "terms",
    "Terms • pilot draft",
    "Use only authorised test footage. You are responsible for permission to record. Keep an independent backup. Availability and recovery are experimental. Downloaded copies cannot be recalled.",
  ],
  [
    "cookies",
    "Cookie settings",
    "Only essential platform sign-in cookies are needed. This pilot uses no optional advertising or analytics cookies. Sign out to end your session.",
  ],
  [
    "pricing",
    "Pilot plans",
    "Prices are pending approval. Each pilot workspace supports five paired devices, a shared pilot limit of 32 MB with up to 4 MB per clip and seven days of standard clip access (30 days for saved clips). No payment is required.",
  ],
  [
    "contact",
    "Contact us",
    "Send a private enquiry to Kinseso Groups. Please leave out sensitive details.",
  ],
  ["faq", "Frequently asked questions", ""],
  [
    "register",
    "Start your pilot",
    "Use your signed-in Sites account to set up a private workspace. Only use authorised test scenes. Audio is off.",
  ],
  [
    "demo",
    "SecureStream demo",
    "See what happens when a recording reaches the cloud. This walkthrough uses an illustrated example.",
  ],
];
const segments = ["Personal", "Home", "Business", "Estate", "Fleet"];
const segmentText = [
  "Save a short journey clip for your own records.",
  "Review a test scene from a home camera.",
  "Organise incident clips and export case notes.",
  "Keep property incidents together by device label.",
  "Track the most recent connection for each test vehicle.",
];
export async function api(
  path: string,
  data?: any,
  method = data ? "POST" : "GET",
) {
  const r = await fetch("/api/v1/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: method !== "DELETE" && data ? JSON.stringify(data) : undefined,
    cache: "no-store",
  });
  const x: any = await r.json();
  if (!r.ok) throw Error(x.message);
  return x.data;
}
function Logo() {
  return (
    <a className="logo" href="/">
      <img src="/favicon.svg" width="36" alt="" />
      <span>
        Kinseso <b>TrustCloud</b>
      </span>
    </a>
  );
}
function PilotLink({className}:{className:string}){
  const {status}=useSession();
  if(status==="loading") return null;
  return status==="authenticated" ? <a className={className} href="/trust/app/dashboard">Open dashboard</a> :
    <a className={className} href="/register">Start pilot</a>;
}
function Home() {
  return (
    <>
      <section className="hero">
        <div className="wrap stage">
          <div className="copy">
            <div className="eyebrow">
              <span /> SECURESTREAM
            </div>
            <h1>
              Protect what matters.
              <br />
              <em>Make trust travel.</em>
            </h1>
            <p>
              Keep important footage safe in the cloud, review potential
              incidents and share verified evidence when it matters.
            </p>
            <div className="actions">
              <PilotLink className="btn bright" />
              <a href="/trust/demo" className="btn glass">
                <CirclePlay size={21} />
                View demo
              </a>
            </div>
            <SocialLink />
          </div>
          <a href="/trust/demo" className="hud" aria-label="Open example recording">
            <i />
            <i />
            <i />
            <i />
            <div className="hudtop">
              <span>
                <b /> REC
              </span>{" "}
              DEMO FEED
            </div>
            <div className="hudbottom">
              <Video size={18} /> Front camera <time>00:00:18</time>
            </div>
            <div className="confirm">
              <CloudCheck size={28} />
              Cloud verified
            </div>
          </a>
        </div>
      </section>
      <section className="strip">
        <div className="wrap">
          {[Car, House, Building2, Warehouse, Truck].map((Icon, i) => (
            <a href={"/trust/securestream#" + segments[i]} key={segments[i]}>
              <Icon />
              {segments[i]}
            </a>
          ))}
        </div>
      </section>
      <section className="wrap tools">
        <div className="eyebrow">THE PLATFORM</div>
        <h2>From capture to evidence</h2>
        <div className="grid">
          {features.map(({ Icon, name, summary, path }) => (
            <a href={"/trust/" + path} key={path} className="card">
              <span className="icon">
                <Icon size={29} />
              </span>
              <h3>{name}</h3>
              <p>{summary}</p>
              <strong>Learn more</strong>
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
function Info({ path }: { path: string }) {
  const {status}=useSession();
  const [msg, set] = useState(""),
    [step, next] = useState(0);
  const f = features.find((x) => x.path === path),
    [, title, body] = other.find((x) => x[0] === path) || [
      "",
      "Page unavailable",
      "Return home to browse products.",
    ];
  return (
    <main className="wrap info">
      <div className="eyebrow">KINSESO TRUSTCLOUD</div>
      <h1>{f?.name || title}</h1>
      <p>{f?.detail || body}</p>
      {path === "about" && (
        <section>
          <h3>Why we started in Bradford</h3>
          <p>
            When our founder’s car was broken into, the dashcam disappeared with
            the footage. That experience shaped our first priority. People
            should be able to retrieve a confirmed recording even after their
            camera is gone.
          </p>
          <p>
            Starting life in the UK also showed how hard it can be to establish
            a financial history. ArrivalID and Gateway explore that separate
            challenge. We keep camera activity out of identity and financial
            assessments.
          </p>
        </section>
      )}
      {path === "securestream" &&
        segments.map((s, i) => (
          <section id={s} key={s}>
            <h3>{s}</h3>
            <p>{segmentText[i]}</p>
            <PilotLink className="link" />
          </section>
        ))}
      {path === "pricing" &&
        segments.map((s, i) => (
          <section key={s}>
            <h3>{s}</h3>
            {segmentText[i]}
          </section>
        ))}
      {path === "faq" &&
        features.map((x) => (
          <details key={x.name}>
            <summary>How does {x.name} work?</summary>
            <p>{x.detail}</p>
          </details>
        ))}
      {path === "demo" && (
        <section>
          <img
            src="/highlands.jpg"
            alt="Illustrative mountain road"
            style={{ width: "100%", maxHeight: 290, objectFit: "cover" }}
          />
          <h3>
            {
              [
                "Recording • demo",
                "Uploading • demo",
                "Verified • demo",
                "Camera disconnected • demo",
              ][step]
            }
          </h3>
          <p>
            {
              [
                "The camera captures a silent four-second segment.",
                "The browser sends the bytes and their checksum. Disconnecting now may lose this clip.",
                "The server reads the stored file and confirms the checksum.",
                "The verified copy remains available in Evidence Vault. Try this with your own test scene in the pilot.",
              ][step]
            }
          </p>
          <button type="button" onClick={() => next((step + 1) % 4)}>
            {
              [
                "Simulate upload",
                "Verify example",
                "Disconnect camera",
                "Replay",
              ][step]
            }
          </button>
        </section>
      )}
      {path==="contact" && status!=="authenticated" ? (status==="loading"?<p>Checking account…</p>:<a className="btn" href="/login">Sign in to submit a test enquiry</a>) : path === "contact" ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(
                "contact",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              set("Test enquiry saved in the pilot. No email has been sent.");
            } catch (e: any) {
              set(e.message);
            }
          }}
        >
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Message
            <textarea name="message" required maxLength={300} />
          </label>
          <button type="submit">Save test enquiry</button>
        </form>
      ) : path === "register" ? (
        <button
          type="button"
          onClick={async () => {
            try {
              await api("account", {});
              location.assign("/trust/app");
            } catch {
              location.assign("/login");
            }
          }}
        >
          Create pilot workspace
        </button>
      ) : (
        <PilotLink className="btn" />
      )}
      <output>{msg}</output>
    </main>
  );
}
export default function Site({ path }: { path: string }) {
  return (
    <>

      {path === "app" ? (
        <Hub />
      ) : path === "creators" ? (
        <Community />
      ) : !path ? (
        <Home />
      ) : path.startsWith("app/") || path === "admin" ? (
        <Desk page={path.split("/").pop()!} />
      ) : (
        <Info path={path} />
      )}
      <footer>
        <div className="wrap">
          <Logo />
          {other.slice(0, 9).map(([p, n]) => (
            <a href={"/trust/" + p} key={p}>
              {n.split(" •")[0]}
            </a>
          ))}
          <small>© Kinseso Groups</small>
        </div>
      </footer>
    </>
  );
}
