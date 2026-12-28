import {publicPage} from "@/app/lib/public-pages"
export const metadata=publicPage("/releases")
import {version,localStudioEnabled} from "../lib/release"
export const dynamic="force-dynamic"
export default function Releases(){
 return <main className="mx-auto max-w-3xl px-5 py-12 space-y-5">
  <p className="text-teal-200">KINSESO VISION · {version}</p>
  <h1 className="text-4xl font-bold">What’s new</h1>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Search inside Kinseso</h2>
   <p><a className="underline text-teal-200" href="/browser">Kinseso Browser</a> combines a small independent index with selected live sources. Switch to Private for the downloaded index only. KSEE highlights select quotes from results and link to their sources.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Search without signing in</h2>
   <p>In <a className="underline text-teal-200" href="/browser">Kinseso Browser</a>, enter a search and press Enter or tap Search for results. External search engines are optional. Choose Kinseso, Apps or Articles to keep your search on this site.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Compare two camera angles</h2>
   <p><a className="underline text-teal-200" href="/trust/demo#camera-check">Open local file review</a> and choose two compatible clips. Mark the same moment in each file, then compare overlapping footage side by side or picture in picture.</p>
   <p>Save a labelled PNG and separate notes with both SHA-256 fingerprints. Times are requested offsets. Review is silent and local. Keep the original videos.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Connect a device</h2>
   <p><a className="underline text-teal-200" href="/trust/connect">Choose a phone camera, video file or Wi-Fi setup</a>. Open setup from a QR code or a prepared NFC tag. Compatible browsers can write a blank tag or check its public link.</p>
   <p>Tag and QR links only open setup. Back up readable recordings through the Vault. Direct Wi-Fi controls for external dashcams remain under evaluation.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Use the Kinseso camera workspace</h2>
   <p><a className="underline text-teal-200" href="/trust/demo#camera">Open a phone or webcam input</a> with permission, save a still or make a short local recording. Sound is optional. Save the original and its SHA-256 fingerprint before clearing the workspace.</p>
   <p>Sign into the Vault to record and queue an original directly. Backup still requires your separate permission. You can compare a downloaded copy against the original in file review. Direct wireless controls for external dashcams remain under investigation.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Check dashcam clips before backup</h2>
   <p><a className="underline text-teal-200" href="/trust/demo#camera-fit">Check your camera requirements</a> for file backup, live video or control.</p>
   <p><a className="underline text-teal-200" href="/trust/demo#camera-check">Review camera files</a> on this device. Check up to four files, compare fingerprints, label views and mark times on playable clips. Save a silent excerpt from a compatible Motion JPEG AVI. Keep the original recordings. The review does not control a camera or upload footage.</p>
   <p>To back up selected files, sign in to the <a className="underline text-teal-200" href="/trust/app/evidence#import">Vault</a>. Confirm the source, grant permission and wait for verification. Use SecureStream to preview a system camera and save a still. Direct GPLUSPR control remains unavailable.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Find tools and search the web</h2>
   <p>Open <a className="underline text-teal-200" href="/browser">Browser</a> from the header. Search Kinseso, choose a web search provider or reopen your last closed search tab. Bookmarks stay in this browser profile.</p>
   <p><a className="underline text-teal-200" href="/#welcome">Watch the 48-second tour</a> or jump to any of six chapters. The camera incident is simulated. Only uploaded clips can be recovered from the cloud.</p>
   <p>Open All apps or press Ctrl+/ (Command+/ on Mac) and filter services by type. Check the description before using a pilot or simulation.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Back up several camera folders together</h2>
   <p>In <a href="/trust/app/evidence#import" className="underline text-teal-200">Back up recordings</a>, choose <strong>Include subfolders</strong> to watch front, left and right views from one sample folder. Videos can share a filename. Each saved copy is checked against the source bytes.</p>
   <p>Use desktop Chrome or Edge and keep the card connected and the tab awake. TrustCloud checks up to four levels and 1,000 entries, with a 16 MB limit per file. Review skipped items and keep the originals. The default covers the selected folder only.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Back up videos from cameras without Wi-Fi</h2>
   <p>Open <a href="/trust/app/evidence#import" className="underline text-teal-200">Back up recordings</a>. Connect a card reader or USB drive, or choose a sample video from your phone. Import files up to 16 MB each. TrustCloud checks the saved bytes before confirming a copy.</p>
   <p>On supported desktop browsers, choose a folder to back up existing and new videos automatically. Keep the folder connected and the tab open and awake. Only verified copies are protected if the camera is lost.</p>
   <p>Label camera views, filter by date and select related clips. Step through supported Motion JPEG AVI footage frame by frame in a silent preview. Compare two views or combine up to eight clips in an incident with a 16 MB total limit.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Get camera alerts when the dashboard is closed</h2>
   <p>On a private device, open <a href="/trust/app/dashboard#monitor-heading" className="underline text-teal-200">Camera alerts</a> and expand Background alerts. You can include incoming calls from friends and test delivery updates. Enable notifications and send a test. On iPhone, add the site to your Home Screen and open it there.</p>
   <p>Keep the recording device awake. Delivery depends on your connection and browser. Keep a separate alarm for emergencies.</p>
   <p>In <a href="/insurance" className="underline text-teal-200">Insurance</a>, use Renewal to save a calendar reminder or review a proposed vehicle change and download the quote. These are planning tools only.</p>
   <h2 className="text-2xl font-bold">Check a signed recording report</h2>
   <p>In <a href="/trust/app/incidents" className="underline text-teal-200">Incidents</a>, open a saved case, check recordings and download the report. Use <a href="/recording-check#report-signature" className="underline text-teal-200">Verify a signed case report</a> to check whether its contents have changed. Reports contain no footage. Keep a separate copy of the recordings.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Catch incident alerts and recording deadlines</h2>
   <p>Open the <a href="/trust/app/dashboard#monitor-heading" className="underline text-teal-200">TrustCloud dashboard</a> and choose Enable browser alerts. Allow notifications to try a private test. Keep this tab open and awake. Browser support varies, and reloading stops notifications.</p>
   <p>Recording deadlines lists cases with missing files or clips expiring within 72 hours, including supporting footage. Open a case and choose Check recordings to verify files, review dates and save a report. Keep a separate backup before expiry.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Find footage after a camera reconnects</h2>
   <p>Open a camera interruption in <a href="/trust/app/incidents" className="underline text-teal-200">Incidents</a> and choose Find related clips. Preview recordings from the same camera, compare recording and verification times, then choose what to link. If a case has no main recording, select one first.</p>
   <p>Only verified uploads appear. Reconnect the recording device and retry pending uploads if needed. Camera clocks can differ. Linking does not extend expiry dates. Choose Check recordings to review retention.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Hear when a camera loses its signal</h2>
   <p>Open the <a className="underline text-teal-200" href="/trust/app/dashboard#monitor-heading">TrustCloud dashboard</a> on a second device. Choose Turn on sound to hear a test chime. New camera interruptions can then sound while this dashboard stays open. Sleep, a muted device or a lost internet connection can delay or silence alerts.</p>
   <p>Filter recent interruptions by Needs review. See whether a signal returned and whether the case lists a recording. Open the case and choose Check recordings to verify the files. The time shown by a camera may differ from the server clock.</p>
  </article>
  <article className="rounded-2xl border border-teal-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Keep a case’s recordings together</h2>
   <p>Open a saved case in <a className="underline text-teal-200" href="/trust/app/incidents">Incidents</a> and choose Check recordings. TrustCloud compares each file to its saved fingerprint and lists its expiry date. Download a check report or extend all linked clips together if your plan allows.</p>
   <p>If a recording is unavailable or its fingerprint doesn’t match, expiry dates stay unchanged. Keep a separate encrypted backup of important clips.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 bg-slate-900 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Monitor a camera from another device</h2>
   <p>Keep your <a href="/trust/app/dashboard" className="underline text-teal-200">TrustCloud dashboard</a> open while recording. Check the last signal from each camera and open a connection alert to review its incident. Choose Check now to refresh. When the dashboard loses its own connection it marks camera status as unknown.</p>
   <p>Alerts appear in the dashboard only. Browser sleep can delay checks. Use staged recordings for testing.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Choose your welcome name</h2>
   <p>Sign in and tap the pencil on the <a className="underline text-teal-200" href="/">home page</a>. If an email address was saved as your name, choose Add your name. This leaves your sign-in and Social Hub profile unchanged.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Review an incident from several cameras</h2>
   <p>Use the <a className="underline text-teal-200" href="/trust/demo">staged camera films</a> to practise marking an incident. Link verified clips in the Vault, order them by capture time and protect a downloaded case with a passphrase. Keep the passphrase and original fingerprint somewhere safe.</p>
   <p><a className="underline text-teal-200" href="/recording-check#timeline">Try the three-clip example</a> to check playback and estimated gaps. A file check cannot prove what happened in a scene.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Follow a test order from quote to delivery</h2>
   <p>Save a basket estimate in the <a className="underline text-teal-200" href="/marketplace">Marketplace</a>. Search <a className="underline text-teal-200" href="/orders">My orders</a> by MKT reference. Choose Simulate Express delivery on an eligible sample order to get a KIN tracking number.</p>
   <p>Under <a className="underline text-teal-200" href="/logistics">Shopping Call</a>, check a KIN number or SHP quote reference, compare revised prices and download the delivery history. No money changes hands and no courier is dispatched.</p>
   <p><a className="underline text-teal-200" href="/insurance">Insurance</a> gives each complete quote an INS reference. Download a single quote or a comparison. These planning tools cannot issue cover.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Call a friend and share your work</h2>
   <p>In <a className="underline text-teal-200" href="/trust/creators?view=friends">Friends and messages</a>, find a friend by their creator name. Call an accepted friend, try a private broadcast and use the end control to close the session.</p>
   <p>Use the <a className="underline text-teal-200" href="/studio/local">local editor</a> to prepare a video with captions. Paid generation and live subscription checkout remain unavailable.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4"><h2 className="text-2xl font-bold">About Kinseso and your privacy</h2><p>Find service limitations, support options and privacy requests directly from the homepage. The public sitemap now includes our About page and pilot privacy notice.</p></article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4"><h2 className="text-2xl font-bold">Switch roles from your name</h2><p>Enrolled team members can select their name to move between assigned roles without signing out. Use a fresh authenticator code for higher access. Select Member to return to your personal account.</p></article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4"><h2 className="text-2xl font-bold">Account closure and creator activity</h2><p>Eligible members can close sign-in and request erasure from Privacy and access. Remaining records require review. Your private creator activity summary starts at zero with no follower threshold. Cash rewards remain unavailable.</p></article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4"><h2 className="text-2xl font-bold">Privacy settings</h2><p>Account deletion requests now ask for confirmation before submission for manual review. Private settings and staff sign-in cannot be embedded in other pages.</p></article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4"><h2 className="text-2xl font-bold">Choose how you sign in</h2><p>Enrolled team members can use their personal account or choose an assigned work role during verification. Use the account menu to sign out and switch roles.</p></article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4"><h2 className="text-2xl font-bold">Two-step sign-in</h2><p>Accounts requiring an authenticator now continue to a separate verification page after a correct password. Enter your credentials again there with a fresh code.</p></article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4"><h2 className="text-2xl font-bold">Video classes and simpler login</h2><p>Watch every foundation lesson with captions, then try SQL, AI cost decisions and A/B testing in the professional track. Download your browser’s attendance record. Personal sign-in now has just two fields.</p></article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">More privacy for calls and broadcasts</h2>
   <p>Choose “Require a relay for this device” before joining. If no relay is available, the call stops. During a call you can check how many connections are relayed, direct or unknown.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Safer local recording recovery</h2>
   <p>When two recordings share a timestamp, the existing queued clip is protected. If the browser cannot save a camera clip, keep the page open and download a private copy from Recover pending clips.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Recording recovery and video exports</h2>
   <p>Keep the recording page open to retry temporary upload failures. Each clip stays queued until its cloud receipt matches. If verification fails, save a local copy before troubleshooting.</p>
   <p>Creative Pilot warns you when another export is running in a browser that supports shared locks.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">More privacy for shared devices</h2>
   <p>Additional private pages now ask browsers to avoid storing copies. Staff can clear authenticator setup details immediately, and the display clears automatically after five minutes.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Invite a colleague to test TrustCloud</h2>
   <p>Copy a public pilot link without sharing your answers or recordings. Administrators can now review weekly and monthly response counts.</p>
   <a className="underline text-teal-200" href="/founder#review">Share the recovery test</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Help test recording recovery</h2>
   <p>Save a synthetic clip, reload and verify your export. Tell us privately where the process worked or failed. No camera or sign-in required.</p>
   <a className="underline text-teal-200" href="/founder#pilot">Review the TrustCloud pilot</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">More coverage of Kingsley Agbeso</h2>
   <p>Explore articles on lifelong learning, healthcare and leadership from Daily Trust, The Guardian Nigeria and New Telegraph.</p>
   <a className="underline text-teal-200" href="/trust/about#press">Browse media coverage</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Browse the founder archive</h2>
   <p><a className="underline" href="/academy">Kinseso Academy</a> now has 12 lessons in English and French. Try conversion rates, forecast errors and classifier performance in the new data labs. Finish all 12 challenges and quizzes to download a personalised self-study certificate.</p>
   <p>The archive now summarises four qualifications and training records alongside a descriptive index of award photographs.</p>
   <a className="underline text-teal-200" href="/founder-archive">Open the archive</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Meet the founder</h2>
   <p>Explore Kingsley Agbeso’s professional recognition and read five articles covering his work in AI, leadership and community service.</p>
   <a className="underline text-teal-200" href="/trust/about#press">Read the coverage</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Learn and test a forecast</h2>
   <p>Watch the narrated homepage tour and three Academy videos with English and French captions. Meet <a className="underline" href="/trust/about#founder">the founder</a>.</p>
   <p>Explore nine beginner lessons in English and French, train a tiny fruit classifier and check your understanding. Compare a linear trend with a simple baseline using a sample or your own aggregated figures.</p>
   <div className="flex flex-wrap gap-5 text-teal-200 underline"><a href="/academy">Kinseso Academy</a><a href="/business-analysis">Business Analysis</a></div>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Check your saved recording ZIP</h2>
   <p>Save the ZIP fingerprint separately when downloading pending clips. Check the file later on your device and download a report. A matching checksum cannot confirm origin or cloud upload.</p>
   <a href="/recording-check" className="underline text-teal-200">Check a backup</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Back up pending clips together</h2>
   <p>Open Recover pending clips to save multiple recordings in a ZIP with capture times and checksums. Downloads are unencrypted. Keep these unverified copies private until uploads are confirmed.</p>
   <a href="/trust/app/live" className="underline text-teal-200">Open recording</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">See how many authors you helped</h2>
   <p>Sign in to Social Hub to see how many different authors marked your replies helpful. Choose 7, 30 or 90 days and download a private summary without names or comment text. Recognition points have no monetary value.</p>
   <a href="/trust/creators?view=earnings" className="underline text-teal-200">View my helpful replies</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Help with unexpected token offers</h2>
   <p>Find next steps if someone sent you a contract address or you already connected a wallet. Kinseso has issued no cryptocurrency.</p>
   <a href="/kinseso-token#offer-help" className="underline text-teal-200">Check an offer</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Plan your camera storage</h2>
   <p>Compare event clips and continuous capture, adjust video quality and see how much space to allow for recordings and playback. Existing plans and evidence stay unchanged.</p>
   <a href="/pricing#recording" className="underline text-teal-200">Estimate recording storage</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Review captions before export</h2>
   <p>Check scene timings and missing text, jump to the scene you want to edit and download an approved transcript. The transcript uses your written captions or script.</p>
   <a href="/studio/local" className="underline text-teal-200">Review a storyboard</a>
   <p>Seen a token offer? <a href="/kinseso-token#token-status" className="underline text-teal-200">Check the demo status and safety guidance</a> before responding.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Storyboards, clip recovery and quote tools</h2>
   <p>Turn a script into timed scenes locally. Save a pending recording with its checksum, or check a care quote against your budget. Interrupted calls now show a recovery notice.</p>
   <p>Insurance comparisons export to CSV. ArrivalID examples contain fictional data only. Neither service sends anything to a partner.</p>
   <a className="text-teal-200 underline" href="/studio/local">Open the local editor</a> · <a className="text-teal-200 underline" href="/health">Compare care quotes</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Compare subscription limits</h2>
   <p>Check which plans meet your storage, camera, retention, team and image needs. Comparing plans does not start a trial.</p>
   <a className="text-teal-200 underline" href="/pricing">Compare plans</a> · <a className="text-teal-200 underline" href="/trust/pricing">Free pilot limits</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4"><h2 className="text-2xl font-bold">Kinseso Browser</h2><p>Keep searches in separate tabs, bookmark favourites on this device and open HTTPS websites in your browser.</p><a className="text-teal-200 underline" href="/browser">Open Kinseso Browser</a></article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Invite a guest on air</h2>
   <p>Broadcast privately to up to three friends. A viewer can ask to join on camera. The host approves one guest at a time, and that guest confirms before sharing with the group. Keep the host tab open and visible.</p>
   <a className="text-teal-200 underline" href="/trust/creators?view=live">Open calls and broadcasts</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Preview your matchmaking request</h2>
   <p>Fill out the form, review what others can see, and edit your preferences before signing in to submit. Use fictional details for this 18+ pilot.</p>
   <a className="text-teal-200 underline" href="/matchmaking">Open the request form</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Request an introduction</h2>
   <p>Adults can try administrator-reviewed introductions from Dating or Social Hub. Use fictional details, accept interested guests and confirm a group time before joining online.</p>
   <a className="text-teal-200 underline" href="/matchmaking">Try matchmaking · 18+</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">A new look for Dating</h2>
   <p>Discover opens with a collection of fictional, AI-generated portraits. They appear only in the welcome banner, separate from profile cards and private rooms.</p>
   <a className="text-teal-200 underline" href="/dating">Explore Dating · 18+</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Retry a video guide</h2>
   <p>If a guide fails to load, its written steps open automatically. Choose Retry video to try the same clip again without closing the guide or losing the instructions.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Watch a 12-second guide</h2>
   <p>Open a floating video card to browse twelve silent guides. Follow the on-screen steps or expand the text version. Videos load only when you open a guide.</p>
   <a className="text-teal-200 underline" href="/">Explore the video guides</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Choose a starting point</h2>
   <p>Preview an approximate location once or type your starting place. Check your itinerary before exporting it or opening Google Maps.</p>
   <a href="/map" className="text-teal-200 underline">Plan a route</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Clearer sign-in prompts</h2>
   <p>Private workspaces, activity, case reviews and Shopping Call now wait for sign-in before requesting account data. Sign in from Billing to return straight to that page.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Plan adult care and compare quotes</h2>
   <p>Tick the support needed, set dates and compare full-period prices. Save a password-protected copy or exchange encrypted files directly with agencies you choose. Automatic agency matching and booking are unavailable.</p>
   <a className="text-teal-200 underline" href="/health">Plan care</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">A little inspiration in Social Hub</h2>
   <p>When browsing the community feed, you may see a weekly invitation to try the free Creative Pilot editor. Dismiss it, or choose “Don’t show again” to turn off tips for this creator in this browser. You can resume them by the feed heading.</p>
   <a className="text-teal-200 underline" href="/trust/creators">Visit Social Hub</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Account and privacy protections</h2>
   <p>Ordinary sessions now require a fresh sign-in after 30 days, even with regular use. Existing sessions count from their last renewal before this update. Staff sessions keep their shorter limit. Private pages use stricter browser storage and sharing controls.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Review one service group at a time</h2>
   <p>Filter manual checks by service group and result, see what still needs attention and export the visible list. Saved changes appear in other open Test Centre tabs for the same account in this browser.</p>
   <a className="text-teal-200 underline" href="/test-centre">Open the Test Centre</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Keep favourite services close</h2>
   <p>Star up to six shortcuts in this tab, filter by category and search across apps. In the Test Centre, filter your manual checks by result and download the visible rows as a spreadsheet-friendly CSV.</p>
   <div className="flex flex-wrap gap-4 text-teal-200 underline"><a href="/">Explore services</a><a href="/test-centre">Review checks</a></div>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Take a shopping plan with you</h2>
   <p>Save your selections to a file and reopen it on another visit. Check current sample prices, compare fictional network fees against your budget or review BTC and ETH equivalents on submitted trial orders. No funds move.</p>
   <a className="text-teal-200 underline" href="/marketplace">Plan a basket</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Build a look and explore practice tools</h2>
   <p>Try jacket and tote combinations, download an illustrated style card and add the pair to your sample plan. Compare fictional investment scenarios or rehearse a BTC or ETH payment. No funds move and no tokens are issued.</p>
   <div className="flex flex-wrap gap-4 text-teal-200 underline"><a href="/fashion">Fashion studio</a><a href="/crypto">Paper trading</a><a href="/kinseso-token">Token concept</a><a href="/arrival-partners">ArrivalID partner preview</a></div>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Plan a trip, a project or a shopping budget</h2>
   <p>Reorder stops before opening directions, track milestones and edit sample wellbeing entries. Build a sample spending plan across the catalogue and download a cost breakdown without signing in.</p>
   <div className="flex flex-wrap gap-4 text-teal-200 underline"><a href="/map">Routes</a><a href="/roadmap">Roadmap</a><a href="/health">Journal</a><a href="/marketplace">Marketplace</a><a href="/browser">Search</a></div>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Reopen a project with its media</h2>
   <p>Download one encrypted project with your clips, pictures, soundtrack and narration. Turn on optional autosave to recover your latest work in this browser. Keep your passphrase safe. We cannot recover it.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Narrate each scene</h2>
   <p>Write a script, add your own recording and check the audio before rendering. Duplicate scenes, move them in either direction and export timed subtitles in SRT or WebVTT. These tools run on your device.</p>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">Business reports on your device</h2>
   <p>Open a sample or a CSV from your spreadsheet. Compare grouped amounts, check excluded rows and download the results. No account or cloud upload is required.</p>
   <a href="/analytics" className="inline-block text-teal-200 underline">Try Business analytics</a>
  </article>
  <article className="rounded-2xl border border-slate-700 p-6 space-y-4">
   <h2 className="text-2xl font-bold">A creative studio in your browser</h2>
   <p>Start with a launch, event or story template. Arrange scenes, add licensed photos, clips and a soundtrack, then check each scene before export.</p>
   <p>Download a PNG, timed captions or a WebM video in a supported browser. Save the storyboard to reuse the text, timing and design. Media stays in the tab and must be reattached later.</p>
   <p>The local editor uses templates and browser rendering. Paid AI generation and subscription checkout remain closed.</p>
   {localStudioEnabled()&&<a href="/studio/local" className="inline-block bg-teal-200 text-slate-950 rounded-lg px-5 py-3 font-semibold">Open AI Creative Pilot</a>}
  </article>
  <p>Find the editor and subscription information in All apps. Use the keyboard skip link to reach the page content.</p>
  <a className="underline text-teal-200" href="/">Explore Kinseso</a>
 </main>
}
