"use client";
import CameraPreview from "./CameraPreview"
import {cameraRequest,resolutions} from "../lib/camera-adapters"
import Pending from "./Pending"
import MediaGuide from "../../app/MediaGuide"
import Trip from "./Trip";
import { useRef, useState, useEffect } from "react";
import {useEffectEvent} from "./event";
import { AccessDenied, api, checkAccess } from "./site";
import { spool, type Segment } from "../lib/spool";
import { RecordingHold, verifyReceipt, retryDelay } from "../lib/receipt";
export async function digest(buf: ArrayBuffer) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", buf)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export default function Capture({
  advanced,
  device,
  owner,
}: {
  advanced:boolean;
  device: string;
  owner: string;
}) {
  const [preview,previewing]=useState(false), [height,prefer]=useState(720)
  const [folderMode, folderActive] = useState(false);
  const video = useRef<HTMLVideoElement>(null),
    stop = useRef<(lost?: boolean) => void>(() => {}),
    [inputs, devices] = useState<MediaDeviceInfo[]>([]),
    [input, pick] = useState(""),
    [ready, enable] = useState(false),
    [warning, warnUser] = useState(""),
    [confirmed, lastVerified] = useState(0),
    local = useRef<Awaited<ReturnType<typeof spool>> | null>(null),
    secret = useRef(""),
    [on, set] = useState(false),
    [state, show] = useState("Ready"),
    [offline, off] = useState(false),
    [pending, count] = useState(0);
  const [unsaved, rescue] = useState<Segment[]>([]);
  const [pairing,pair]=useState(false);
  const queue = useRef<Segment[]>([]),
    busy = useRef(false);
  const mounted=useRef(false),timerRef=useRef<number|undefined>(undefined),attempt=useRef(0),held=useRef(false);
  function cancelRetry(){
    window.clearTimeout(timerRef.current);
    timerRef.current=undefined;
  }
  function pauseForAccess(error: AccessDenied) {
    held.current = true;
    cancelRetry();
    stop.current(true);
    warnUser("Recording stopped. " + error.message);
    show("Keep pending clips. Retry uploads after access is restored.");
  }
  async function discover() {
    try {
      const test = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      for (const t of test.getTracks()) t.stop();
      const sources = (await navigator.mediaDevices.enumerateDevices()).filter(
        (x) => x.kind === "videoinput",
      );
      devices(sources);
      pick(sources[0]?.deviceId || "");
      show(
        sources.length
          ? "Choose the camera to connect."
          : "No camera detected.",
      );
    } catch {
      show(
        "Camera unavailable. Check browser permission, cable and webcam mode.",
      );
    }
  }
  async function upload(item: Segment) {
    const {capture, motion, data} = item;
    const key = secret.current;
    if(data.size>4000000)throw new RecordingHold("Clip exceeds 4 MB.")
    const sha256 = await digest(await data.arrayBuffer());
    const x = await api("uploads/init", {
      device,
      key,
      sequence: capture,
      capture,
      sha256,
      bytes: data.size,
      motion,
    });
    const identity={device,capture,bytes:data.size,sha256};
    let receipt=x;
    if (x.status !== "Verified") {
      if(x.status!=="Pending"||!x.ticket)throw new RecordingHold("Upload closed or quarantined.");
      const res = await fetch("/api/v1/uploads/" + x.id + "/bytes", {
        method: "PUT",
        body: data,
        signal: AbortSignal.timeout?.(45000),
        headers: {
          "Content-Type": "video/webm",
          "x-ticket": x.ticket,
          "x-device": key,
        },
      });
      await checkAccess(res);
      if (!res.ok) throw Error(res.status===409?"Storage full. Export and clear unneeded clips or contact support.":"Clip upload failed");
      receipt=await api("uploads/" + x.id + "/complete", { key });
    }
    verifyReceipt(receipt,identity,x.id);
    lastVerified(capture);
    if (!await local.current?.remove(item))
      throw new RecordingHold("A different clip now uses this time. Back up pending clips and reload.");
    void api("jobs", {}).catch(() => {});
  }
  async function flush() {
    if (
      !mounted.current || held.current || timerRef.current!==undefined || busy.current ||
      !queue.current.length ||
      !navigator.onLine ||
      !secret.current
    )
      return;
    busy.current = true;
    try {
      while (mounted.current && !held.current && queue.current.length && navigator.onLine) {
        show("Uploading and verifying…");
        await upload(queue.current[0]);
        attempt.current=0;
        queue.current.shift();
        count(queue.current.length);
        if (!held.current) show("Cloud verified • " + new Date().toLocaleTimeString());
      }
    } catch (error) {
      if(!mounted.current || held.current)return;
      if (error instanceof AccessDenied) {
        pauseForAccess(error);
        return;
      }
      const message=error instanceof Error?error.message:"Upload interrupted";
      if(error instanceof RecordingHold||/storage full|pair device|sequence conflict|revoked|sign in|forbidden|upload mismatch|WebM required/i.test(message)){
        held.current=true;
        stop.current(true);
        show("Unconfirmed • "+message+" Keep your local copy and check before retrying.");
      }else{
        const delay=retryDelay(attempt.current++);
        show("Upload unconfirmed. Retrying in "+delay/1000+" seconds while this page stays open.");
        timerRef.current=window.setTimeout(()=>{
          timerRef.current=undefined;
          void flush();
        },delay);
      }
    } finally {
      busy.current = false;
    }
  }
  async function reconnect() {
    if(pairing||busy.current||!navigator.onLine)return;
    cancelRetry();
    attempt.current=0;
    pair(true);
    try {
      if (!on) {
        secret.current = (await api("devices/" + device + "/pair", {})).key;
        warnUser("");
      }
      held.current=false;
      await flush();
    } catch (e) {
      show(e instanceof Error ? e.message : "Check your device and connection.");
    } finally {pair(false)}
  }
  useEffect(() => {
    let alive = true;
    spool(owner, device)
      .then(async (db) => {
        if (!alive) {
          db.close();
          return;
        }
        local.current = db;
        const recovered = await db.all();
        if (!alive) { db.close(); return; }
        queue.current = recovered;
        count(queue.current.length);
        enable(true);
        if (queue.current.length)
          show(
            "Pending clips recovered. Retry uploads to pair this browser and sync.",
          );
      })
      .catch(() =>
        warnUser("Local storage unavailable. Enable site storage to record."),
      );
    return () => {
      alive = false;
    };
  }, [owner, device]);
  const resume = useEffectEvent(flush);
  const atRisk = useEffectEvent(() => unsaved.length > 0);
  useEffect(() => {
    function status() {
      off(!navigator.onLine);
      if(navigator.onLine){
        cancelRetry();
        void resume();
      }
    }
    function warn(e: BeforeUnloadEvent) {
      if (atRisk() || queue.current.length || video.current?.srcObject) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    mounted.current=true;
    status();
    window.addEventListener("online", status);
    window.addEventListener("offline", status);
    window.addEventListener("beforeunload", warn);
    return () => {
      mounted.current=false;
      cancelRetry();
      stop.current(true);
      window.removeEventListener("offline", status);
      window.removeEventListener("online", status);
      window.removeEventListener("beforeunload", warn);
    };
  }, []);
  async function watchFolder() {
    try {
      if (!("showDirectoryPicker" in window))
        throw Error("Use desktop Chrome or Edge to select a folder.");
      const picker=window as Window & {showDirectoryPicker:(options:{mode:"read"})=>Promise<{values():AsyncIterable<FileSystemDirectoryHandle|FileSystemFileHandle>}>};
      const dir = await picker.showDirectoryPicker({ mode: "read" });
      const since = Date.now() - 10000;
      set(true);
      folderActive(true);
      warnUser("");
      const { key } = await api("devices/" + device + "/pair", {});
      secret.current = key;
      held.current = false;
      let active = true,
        scanning = false,
        latest = Date.now(),
        last = since,
        beat = 0;
      const timer = window.setInterval(tick, 1200);
      stop.current = (lost = false) => {
        if (!active) return;
        active = false;
        clearInterval(timer);
        set(false);
        folderActive(false);
        void api("devices/" + device + (lost ? "/interruption" : "/stop"), {
          key,
        }).catch(() => {});
        if (lost)
          warnUser("Bridge stopped. Check camera, folder access and network.");
      };
      async function tick() {
        if (scanning || !active) return;
        scanning = true;
        try {
          const files: FileSystemFileHandle[] = [];
          for await (const entry of dir.values())
            if (
              entry.kind === "file" &&
              /^KTC-[0-9]{13}\.webm$/.test(entry.name) &&
              Number(entry.name.slice(4, 17)) > last
            )
              files.push(entry);
          for (const f of files.sort((a, b) => a.name.localeCompare(b.name))) {
            if (!active) return;
            const file = await f.getFile(),
              capture = Number(f.name.slice(4, 17));
            if (
              file.size > 4000000 ||
              file.size === 0 ||
              capture > Date.now() + 5000
            )
              throw Error("Invalid bridge segment. Use WebM clips up to 4 MB.");
            const item = {
              data: new Blob([await file.arrayBuffer()], {
                type: "video/webm",
              }),
              capture,
              motion: 0,
            };
            queue.current.push(await local.current!.add(item));
            count(queue.current.length);
            last = capture;
            latest = Date.now();
            void flush();
            if (queue.current.length >= 40) {
              stop.current(true);
              return;
            }
          }
          if (Date.now() - latest > 24000) {
            stop.current(true);
            return;
          }
          if (navigator.onLine && Date.now() - beat > 8000) {
            beat = Date.now();
            await api("devices/" + device + "/heartbeat", { key });
          }
        } catch (error) {
          if (!active) return;
          if (error instanceof AccessDenied) pauseForAccess(error);
          else stop.current(true);
        } finally {
          scanning = false;
        }
      }
      show("Watching for new KTC clips. Start the bridge within 24 seconds.");
      await tick();
    } catch (e) {
      set(false);
      folderActive(false);
      show(e instanceof Error ? e.message : "Check your device and connection.");
    }
  }
  async function start(demo: boolean) {
    set(true);
    try {
      if (!MediaRecorder.isTypeSupported("video/webm"))
        throw Error("Use a WebM-compatible browser");
      warnUser("");
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext("2d")!;
      const stream = demo
        ? canvas.captureStream(15)
        : await navigator.mediaDevices.getUserMedia(cameraRequest(input,height));
      const v = video.current;
      if (!v) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      stop.current = () => {
        for (const track of stream.getTracks()) track.stop();
        set(false);
      };
      const { key } = await api("devices/" + device + "/pair", {});
      secret.current = key;
      await api("devices/" + device + "/heartbeat", { key });
      held.current = false;
      if (!video.current) {
        stop.current();
        return;
      }
      v.srcObject = stream;
      let running = true,
        rec: MediaRecorder,
        timer: number,
        frame = 0;
      const paint = demo
        ? window.setInterval(() => {
            ctx.fillStyle = "#08213b";
            ctx.fillRect(0, 0, 640, 360);
            ctx.fillStyle = "#42dfc6";
            ctx.fillRect(((frame++ * 14) % 840) - 200, 80, 200, 240);
            ctx.fillStyle = "white";
            ctx.font = "22px Arial";
            ctx.fillText(
              "KINSESO  /  TEST SCENE     " + new Date().toLocaleTimeString(),
              22,
              44,
            );
          }, 66)
        : 0;
      const sample = document.createElement("canvas");
      sample.width = 32;
      sample.height = 18;
      const c = sample.getContext("2d", { willReadFrequently: true })!;
      let score = 0,
        last: Uint8ClampedArray | undefined;
      const scan = window.setInterval(() => {
        if (v.readyState < 2) return;
        c.drawImage(v, 0, 0, 32, 18);
        const pixels = c.getImageData(0, 0, 32, 18).data;
        let changes = 0;
        if (last)
          for (let i = 1; i < pixels.length; i += 4)
            if (Math.abs(last[i] - pixels[i]) > 35) changes++;
        score = Math.max(score, changes / 576);
        last = pixels;
      }, 500);
      let lostTimer = 0;
      const beat = window.setInterval(() => {
        if (navigator.onLine)
          api("devices/" + device + "/heartbeat", { key }).catch((e) => {
            if (!running) return;
            if (e instanceof AccessDenied) {
              pauseForAccess(e);
              return;
            }
            if (e.message.includes("Pair") || e.message.includes("revoked"))
              stop.current(true);
            warnUser("Check-in failed. " + e.message);
          });
      }, 8000);
      stop.current = (lost = false) => {
        if (!running) return;
        clearInterval(beat);
        clearTimeout(lostTimer);
        if (lost)
          warnUser(
            "Feed interrupted. Check the last confirmed clip in the vault.",
          );
        void api("devices/" + device + (lost ? "/interruption" : "/stop"), {
          key,
        }).catch(() =>
          warnUser("Connection lost. Check the vault when online."),
        );
        running = false;
        clearTimeout(timer);
        clearInterval(scan);
        clearInterval(paint);
        if (rec?.state === "recording") rec.stop();
        for (const track of stream.getTracks()) track.stop();
        v.srcObject = null;
        set(false);
      };
      const track = stream.getVideoTracks()[0];
      track.onmute = () => {
        lostTimer = window.setTimeout(() => {
          if (track.muted) stop.current(true);
        }, 5000);
      };
      track.onunmute = () => clearTimeout(lostTimer);
      track.onended = () => {
        stop.current(true);
        show("Camera interrupted. Check the vault for confirmed clips.");
      };
      function segment() {
        const capture = Date.now();
        score = 0;
        rec = new MediaRecorder(stream, {
          mimeType: "video/webm",
          videoBitsPerSecond: 650000,
        });
        rec.onerror = () => stop.current(true);
        rec.ondataavailable = async ({ data }) => {
          if (!data.size || Date.now() - capture < 500) return;
          const item = { data, capture, motion: score };
          try {
            queue.current.push(await local.current!.add(item));
          } catch {
            rescue(items => [...items, item]);
            stop.current(true);
            warnUser("Could not save to the local queue. Check storage and other recording tabs.");
            return;
          }
          count(queue.current.length);
          void flush();
          if (queue.current.length >= 40) {
            stop.current(true);
            warnUser(
              "Recording stopped at 40 pending clips. Reconnect and retry.",
            );
          }
        };
        rec.onstop = () => {
          if (running) segment();
        };
        rec.start();
        timer = window.setTimeout(() => {
          if (rec.state === "recording") rec.stop();
        }, 4000);
      }
      segment();
      show("Recording • Four-second segments");
    } catch (e) {
      stop.current();
      set(false);
      show(e instanceof Error ? e.message : "Check your device and connection.");
    }
  }
  return (
    <section className="panel">
      <h3>SecureStream</h3><MediaGuide name="record"/>
      <a className="link" href="/trust/demo#camera-fit" target="_blank" rel="noreferrer">Will my camera work? (new tab)</a>
      <Trip advanced={advanced}/>
      <p>
        Audio off • Four-second clips • Keep this page open and the device
        awake. Only verified uploads survive camera loss. The pilot stops when
        shared pilot storage is full. Temporary upload failures retry automatically while
        this page stays open. After reloading, choose Retry uploads to pair again.
        Export important clips before clearing space.
      </p>
      {preview&&<CameraPreview height={height} input={input} close={()=>previewing(false)}/>}
      {!on && !preview && (
        <>
          <button type="button" onClick={discover}>
            Find connected cameras
          </button>
          {inputs.length > 0 && (
            <label>
              Video input
              <select value={input} onChange={(e) => pick(e.target.value)}>
                {inputs.map((x, i) => (
                  <option key={x.deviceId} value={x.deviceId}>
                    {x.label || "Camera " + (i + 1)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>Preferred video height
            <select value={height} onChange={e=>prefer(Number(e.target.value))}>
              {resolutions.map(h=><option value={h} key={h}>{h}p</option>)}
            </select>
          </label>
          <p>Use only with permission. The camera may choose a different resolution. Microphone off.</p>
          <button type="button" onClick={()=>previewing(true)}>Preview without recording</button>
          <p>
            Use webcam mode on a compatible USB dashcam, an HDMI capture adapter
            or a virtual camera. Discovery briefly requests video permission. It
            does not upload footage.
          </p>
        </>
      )}
      {!on && !preview && (
        <details>
          <summary>Connect a network dashcam</summary>
          <p>
            For an authorised RTSP feed, run the local FFmpeg bridge included in
            the source ZIP. Choose a dedicated empty folder here, then start the
            bridge within 24 seconds. Only newly generated KTC clips are queued.
            Local files remain on disk. Keep this tab open. Motion scoring is
            unavailable in folder mode.
          </p>
        </details>
      )}
      {warning && <p role="alert">{warning}</p>}
      {confirmed > 0 && (
        <p>Last confirmed capture · {new Date(confirmed).toLocaleString()}</p>
      )}
      <video
        ref={video}
        muted
        autoPlay
        playsInline
        hidden={!on || folderMode}
      />
      <output className="notice">
        {offline ? "Offline • Unprotected until reconnection" : state} ·{" "}
        {pending} queued
      </output>
      <div className="row">
        {on ? (
          <button
            type="button"
            className="danger"
            onClick={() => stop.current()}
          >
            Stop and disconnect
          </button>
        ) : (
          !preview && ready &&
          !pending && !unsaved.length && (
            <>
              <button type="button" onClick={() => start(true)}>
                Record test scene
              </button>
              <button type="button" onClick={() => start(false)}>
                Record continuously
              </button>
              <button type="button" onClick={watchFolder}>
                Watch RTSP bridge folder
              </button>
            </>
          )
        )}
        {pending > 0 && (
          <button type="button" disabled={offline||pairing} onClick={reconnect}>
            Retry uploads
          </button>
        )}
      </div>
      {unsaved.length > 0 && <div role="alert">
        This clip is only in memory. Save a private copy before leaving this page.
        <Pending items={unsaved}/>
      </div>}
      {pending>0&&<Pending items={[...queue.current]}/>}
      <a className="link" href="/recording-check" target="_blank" rel="noreferrer">Check a saved ZIP (new tab)</a>
      <a className="link" href="/trust/app/evidence" target="_blank" rel="noreferrer">
        Open Kinseso Cloud Vault (new tab)
      </a>
    </section>
  );
}
