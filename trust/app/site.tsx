"use client";
import coverage from "./coverage.json";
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
import Connect from "./Connect";
import {Cameras,Stories} from "./CameraStories";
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
    "Review your private checklist for planning a move or settled life, and separately simulate partner referrals. No bank accounts are opened and no information is sent to partners.",
  ],
  [
    "about",
    "About Kinseso Groups",
    "Kinseso Groups develops Kinseso Vision, a public software beta founded by Kingsley Agbeso. Our TrustCloud pilot explores how to keep recordings accessible when a device is lost. SecureStream works independently of our optional arrival services.",
  ],
  [
    "privacy",
    "Privacy notice for the Kinseso pilot",
    "Kinseso Browser sends submitted web queries to Kinseso and the relevant GOV.UK or Wikimedia search services. Kinseso does not save searches to an account. External services may log requests. Private search uses the downloaded index. Opened sites have their own policies. Voice input can send audio to your browser’s speech provider. Bookmarks stay on your device. Use synthetic scenes and aliases only. Kinseso sign-in identifies your private workspace. Joining Social Hub makes your creator name, bio, storefront, posts and replies visible to other members. Likes and follows inform recommendations. Shop clicks count towards aggregate statistics. Never post private information. Clips are accessible for seven days, extended to 30 days when saved or linked by a connection alert. Pending live clips are cached on this browser until synced or cleared. Folder backup reads videos in the selected folder while the page is open. Video files may contain audio and location data. Stop watching before changing cards. Keep a copy until the Vault confirms verification. Other pilot records persist until reviewed for deletion. Dating test profiles are shared with invited room members. Room access expires after 24 hours. Reports are stored separately. Messages sent to human support are saved for the team. The automated assistant uses local answers and does not forward your chat history. Request removal in Settings. Never record bystanders or upload sensitive documents.",
  ],
  [
    "terms",
    "Terms • pilot draft",
    "Use only authorised test footage. You are responsible for permission to record. Keep an independent backup. Availability and recovery are experimental. Downloaded copies cannot be recalled.",
  ],
  [
    "cookies",
    "Cookies and browser storage",
    "Only essential platform sign-in cookies are needed. This pilot uses no optional advertising or analytics cookies. Sign out to end your session. Guest support uses a 30-day cookie after sending a message. This browser also stores motion preferences, test results and temporary basket details.",
  ],
  [
    "pricing",
    "Free pilot limits",
    "The standard recording pilot supports five paired devices, up to 96 MB of recordings per account within a shared 256 MB pilot limit with up to 4 MB per live clip or 16 MB per imported file and seven days of standard clip access (30 days for saved clips). No payment is required.",
  ],
  [
    "contact",
    "Contact us",
    "For two-way support, open Chat and choose Talk to a person. This form only stores a sample enquiry. No email is sent. Please leave out sensitive details.",
  ],
  ["faq", "Frequently asked questions", ""],
  [
    "register",
    "Start your pilot",
    "Use your Kinseso account to set up a private workspace. Only use authorised test scenes. Audio is off.",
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
export class AccessDenied extends Error {}

// Both JSON calls and binary uploads must distinguish lost access from an outage.
export async function checkAccess(response: Response) {
  if (response.status !== 401 && response.status !== 403) return;
  const details = await response.json().catch(() => null);
  throw new AccessDenied(details?.message || "Check your sign-in and account access.");
}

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
    ...(typeof AbortSignal.timeout==="function"&&/^(watch$|creators\/calls|uploads\/|devices\/[^/]+\/pair)/.test(path)?{signal:AbortSignal.timeout(20000)}:{}),
  });
  await checkAccess(r);
  const x: any = await r.json();
  if (!r.ok) throw Error(x.message);
  return x.data;
}
function Logo() {
  return (
    <a className="logo" href="/">
      <CloudCheck size={32} aria-hidden="true" />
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
    <main>
      <section className="hero">
        <div className="wrap stage">
          <div className="copy">
            <div className="eyebrow">
              <span /> SECURESTREAM
            </div>
            <h1>
              If the camera goes, <br />
              <em>what survives?</em>
            </h1>
            <p>
              See how a fleet manager can replay verified clips after a camera is lost.
              Watch a simulated break-in and try the recovery test yourself.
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
          <a href="/trust/demo" className="camera-cover">
            <div role="img" aria-label="Illustration of a dashcam on a rain-covered windscreen"/>
            <span><CirclePlay size={25}/> Watch the break-in simulation</span>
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
        <figure className="trust-concept">
          <figcaption>
            <span className="eyebrow">CONCEPT ILLUSTRATION</span>
            <p>AI-generated illustration of the intended TrustCloud workflow, not a screenshot of the live product or a tested hardware setup. Only successfully uploaded and verified clips may remain accessible during their retention period; footage that never uploads may be lost.</p>
          </figcaption>
          <img
            src="/trustcloud/concept-illustration.png"
            alt="Concept mockup of a laptop evidence vault and mobile screen beside a dashcam, with an arrow to a cloud indicating intended access to previously uploaded evidence after device loss."
            width={1536}
            height={1024}
            loading="lazy"
            decoding="async"
          />
        </figure>
        <Cameras/>
      </section>
    </main>
  );
}
function Info({ path }: { path: string }) {
  const {status}=useSession();
  const [msg, set] = useState("");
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
      {path==="about"&&<section>
        <h2>What you can try</h2>
        <p>Practise digital skills in <a href="/academy">Kinseso Academy</a>, explore sample sales figures in <a href="/business-analysis">Business Analysis</a> or plan a video in the <a href="/studio/local">local editor</a>. Creators can share work in <a href="/trust/creators">Social Hub</a>.</p>
        <p>Use sample data only. A recording that never uploaded cannot be recovered from the cloud. Marketplace orders and trading are simulations. The pilot does not issue insurance, open bank accounts or perform official identity checks.</p>
        <p><a href="/trust/privacy">Privacy notice</a> · <a href="/trust/terms">Pilot terms</a> · <a href="/trust/contact">Contact and support</a></p>
      </section>}
      {path==="privacy"&&<section>
        <h2>Optional browser notifications</h2>
        <p>With your permission, we store an encrypted browser subscription and your alert preferences to deliver incident notices, optional call invitations and test delivery updates. Your browser’s push provider handles delivery. A notification can appear on your lock screen even after sign-out. We omit names, locations, recording details and links to evidence.</p>
        <p>Registrations expire after 90 days. Expired records are removed during subsequent device management. Open Background alerts on the TrustCloud dashboard to disconnect one or all devices. Browser notification permission is controlled in your device settings.</p>
        <h2>Your choices and requests</h2>
        <p>Use account settings to request deletion. Closing sign-in is a separate step. Records may remain while the team reviews the request. Save any recordings you want to keep before closing your account or clearing browser data.</p>
        <p>For access, correction, privacy concerns or a security report, open Chat and choose Talk to a person. Authorised support staff can read your message. Describe the issue without including passwords, codes, identity documents or private recordings.</p>
        <p><a href="/trust/about">About Kinseso</a> · <a href="/trust/contact">Contact options</a></p>
      </section>}
      {path==="privacy"&&<p><a href="/trust/app/settings">Open account settings</a> · <a href="/trust/cookies">Browser storage</a></p>}
      {path==="terms"&&<p><a href="/trust/privacy">Review privacy information</a> · <a href="/trust/contact">Test enquiries</a></p>}
      {path==="cookies"&&<p>To remove local preferences, use the site data controls in your browser. Clearing site data can remove unsynced footage. Confirm uploads in the <a href="/trust/app/evidence">vault</a> first.</p>}
      {path==="pricing"&&<p><a href="/trust/app/billing">Try simulated billing</a> · <a href="/pricing">Compare subscription plans</a></p>}
      {path==="ksee"&&<p><a href="/ai">Review motion flags</a> · <a href="/report">Browse reports</a></p>}
      {["securestream","evidence-vault"].includes(path)&&<section className="panel">
        <h2>Camera without Wi-Fi?</h2>
        <p>Connect a memory card or USB drive to an online computer. In desktop Chrome or Edge, choose a folder to automatically save its videos while the tab stays open and awake. On a phone, pick the files to back up.</p>
        <p>Use sample videos up to 16 MB each. Verification confirms the saved copy matches the selected file. A disconnected camera cannot send new footage or live alerts.</p>
        <a className="btn" href="/trust/app/evidence#import">Back up recordings</a>
      </section>}
      {path==="evidence-vault"&&<p><a href="/trust/app/evidence">Open the vault</a> · <a href="/blog/recording-check">Recording checklist</a></p>}
      {path==="securestream"&&<p><a href="/trust/app/live">Open recording</a> · <a href="/trust/app/devices">Manage cameras</a></p>}
      {path==="securestream"&&<><a className="link" href="/trust/demo">Watch the dashcam simulation and vault replay ↗</a><Cameras/></>}
      {path==="faq"&&<>
      <details><summary>Can I pay or take out cover?</summary><p>Orders and billing are tests. The insurance tool compares existing quotes only. <a href="/insurance">Open comparison</a></p></details>
      <details><summary>How can I find an older menu?</summary><p>Open All apps and search for the previous name, such as Community chat, Creator tools or Reports.</p></details>
      <details><summary>Who can see my dating profile?</summary><p>Sample discovery is fictional. Only adult testers joining your invitation room can see its test profiles. <a href="/dating">Explore Dating</a></p></details></>}
      {path === "about" && (
        <section id="founder" style={{scrollMarginTop:100}}>
          <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:24}}>
            <figure style={{margin:0,width:216,maxWidth:"100%"}}>
              <img src="/learn/computer.webp" alt="Kingsley Agbeso in a dark suit" style={{display:"block",width:"100%",aspectRatio:"3/4",objectFit:"cover",objectPosition:"right center",borderRadius:18}}/>
              <figcaption style={{fontSize:13}}>AI-assisted portrait</figcaption>
            </figure>
            <div style={{flex:"1 1 270px",minWidth:0}}>
              <div className="eyebrow">ABOUT THE FOUNDER</div>
              <h2>Kingsley Agbeso</h2>
              <a href="/founder#pilot">Try the TrustCloud recovery test and share feedback</a>
              <p>Kingsley’s studies include an MSc in Applied Artificial Intelligence and Data Analytics at the University of Bradford and a PhD specialising in AI Data Analytics in Healthcare from Kennedy University in Saint Lucia.</p>
              <p><a href="/founder-archive">Founder archive and training summary</a> · <a href="#recognition">Awards and fellowships</a> · <a href="#press">Media coverage</a></p>
              <p>Kingsley founded Kinseso in Bradford after losing the footage he needed when his dashcam was stolen. That experience led to a practical question. How could a recording survive the loss of the camera?</p>
              <p>Today, his work at Kinseso also includes <a href="/academy">Kinseso Academy</a>, where young people can explore computers, train a small AI model and learn to question what the numbers tell them.</p>
              <p><a href="https://find-and-update.company-information.service.gov.uk/company/17325555/officers" rel="noreferrer">Companies House</a> records Kingsley Iziegbe Agbeso as a director of K&amp;B Groups Ltd, appointed on 7 July 2026.</p>
            </div>
          </div>
          <h3>Why we started in Bradford</h3>
          <p>
            The break-in shaped our first priority. People
            should be able to retrieve a confirmed recording even after their
            camera is gone.
          </p>
          <p>
            Starting life in the UK also showed how hard it can be to establish
            a financial history. ArrivalID and Gateway explore that separate
            challenge. We keep camera activity out of identity and financial
            assessments.
          </p>
          <div id="recognition" style={{scrollMarginTop:100,marginTop:30}}>
            <h3>Awards and professional recognition</h3>
            <p>Based on information supplied by Kingsley Agbeso.</p>
            <ul style={{padding:0,listStyle:"none",display:"grid",gap:18}}>
              <li><strong>2026 African Debt Recovery Icon</strong><br/>
                The Global Excellence Awards for Financial Consultants and Debt Recovery Business Leaders in Africa recognised Kingsley’s contributions to professional and ethical practice in debt recovery in Abuja, Nigeria, in November 2026.</li>
              <li><strong>Fellow of the Artificial Intelligence Management &amp; Finance Institute (F.AIMFIN)</strong><br/>
                On 4 June 2026, AIMFIN recognised his leadership in applying artificial intelligence to business, finance and management.</li>
              <li><strong>Peace and humanitarian service</strong><br/>
                The Global Council for Peace Ambassadors (GCPA), USA, recognised Kingsley for his commitment to peace, diplomacy and humanitarian service. The council’s membership certificate, dated 4 June 2026, describes the honour as “United Nations Ambassador of Peace” of the GCPA. The accompanying plaque uses the wording “United Nations Peace Ambassador”.</li>
              <li><strong>Fellow of the Institute of Debt Recovery Practitioners of Nigeria (FIDR)</strong><br/>
                The institute’s certificate records Kingsley’s election as a fellow on 28 March 2025.</li>
              <li><strong>Honorary Doctor of Technology (D. Tech.)</strong><br/>
                Crown University International conferred this honorary distinction on Kingsley on 15 October 2024.</li>
              <li><strong>LIAC 2024 · London School of Digital Business</strong><br/>
                Kingsley received the Award for Valuable Social Contribution to the Industry.</li>
            </ul>
          </div>
          <div id="press" style={{scrollMarginTop:100,marginTop:32}}>
            <h3>In the media</h3>
            <p>Read about Kingsley’s work in technology, education and community service on the publishers’ websites.</p>
            <ul style={{listStyle:"none",padding:0}}>
              {coverage.map(([publisher,date,title,url])=><li key={publisher} style={{borderTop:"1px solid currentColor",padding:"14px 0"}}>
                <strong>{publisher}</strong> · {date}
                <a style={{display:"block",padding:"10px 0",textDecoration:"underline"}} href={url} rel="noreferrer">{title}</a>
              </li>)}
            </ul>
          </div>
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
      {path==="pricing"&&<section>
        <h2>Using the pilot</h2>
        <p>Test billing choices do not start a subscription or increase your limits. Keep independent copies of important recordings.</p>
        <a href="/trust/app/evidence">Review your recordings</a> · <a href="/trust/app/devices">Check paired devices</a>
      </section>}
      {path === "faq" &&
        features.map((x) => (
          <details key={x.name}>
            <summary>How does {x.name} work?</summary>
            <p>{x.detail}</p>
          </details>
        ))}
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
const socialIntros=new Map([
  ["friends",["Friends & messages","Accept a friend request or find a friend to send a private message."]],
  ["live",["Calls & broadcasts","Call an accepted friend or invite friends to a private broadcast."]],
  ["design",["Creator design studio","Create a design for your next post. You can also try the local editor before signing in."]],
  ["profile",["My profile","Review your creator profile and edit how you appear to other members."]],
  ["saved",["Saved posts","Return to posts you saved in Social Hub and remove bookmarks you no longer need."]],
  ["earnings",["My earnings","Review your test activity and rewards. Pilot balances have no cash value."]],
  ["advertise",["Advertise","Prepare a sample campaign and review its test budget before you submit it."]]
])
function SocialEntry(){
  const {status,data}=useSession()
  const [view,select]=useState("")
  useEffect(()=>{select(new URLSearchParams(location.search).get("view")||"")},[])
  const intro=socialIntros.get(view)
  if(status==="loading")return <main className="wrap" role="status">Opening Social Hub…</main>
  if(status==="authenticated")return <Community key={data.user?.email||"member"}/>
  return <main className="community"><div className="wrap">
    <div className="chero"><div><div className="eyebrow">KINSESO SOCIAL HUB</div>
    <h1>{intro?intro[0]:<>Share your work.<br/><em>Grow your audience.</em></>}</h1>
    <p>{intro?intro[1]:"Sign in to manage your profile, follow creators and share your posts. You can try the local editor without an account."}</p>
    <div className="row"><a className="btn" href="/login">Sign in to join</a>
    <a className="btn" href="/studio/local">Open AI Creative Pilot</a><a className="btn" href="/matchmaking">Request matchmaking · 18+</a></div></div></div>
  </div></main>
}
export default function Site({ path }: { path: string }) {
  return (
    <>

      {path === "connect" ? <Connect/> : path === "demo" ? <Stories/> : path === "app" ? (
        <Hub />
      ) : path === "creators" ? (
        <SocialEntry />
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
