"use client";
import Pending from "./Pending"
import MediaGuide from "../../app/MediaGuide"
import Trip from "./Trip";
import { useRef, useState, useEffect } from "react";
import {useEffectEvent} from "./event";
import { api } from "./site";
import { spool, type Segment } from "../lib/spool";
import { retry } from "../lib/retry";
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
  const [pairing,pair]=useState(false);
  const queue = useRef<Segment[]>([]),
    busy = useRef(false);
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
  async function upload({ capture, motion, data }: Segment) {
    const key = secret.current;
    if(data.size>4000000)throw Error("Clip exceeds 4 MB. Keep the local copy.")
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
    if (x.status !== "Verified") {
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
      if (!res.ok) throw Error(res.status===409?"Storage full. Export and clear unneeded clips or contact support.":"Clip upload failed");
      const out = await api("uploads/" + x.id + "/complete", { key });
      if (!out.verified) throw Error("Integrity check failed");
    }
    lastVerified(capture);
    await local.current?.remove(capture);
    void api("jobs", {}).catch(() => {});
  }
  async function flush() {
    if (
      busy.current ||
      !queue.current.length ||
      !navigator.onLine ||
      !secret.current
    )
      return;
    busy.current = true;
    try {
      while (queue.current.length && navigator.onLine) {
        show("Uploading and verifying…");
        await retry(() => upload(queue.current[0]));
        queue.current.shift();
        count(queue.current.length);
        show("Cloud verified • " + new Date().toLocaleTimeString());
      }
    } catch (e: any) {
      const blocked=e.message.includes("Storage full")||e.message.includes("exceeds 4 MB")
      show("Unconfirmed • " + e.message + (blocked?" Keep your local copy.":" • Retry when connected."));
      if (
        blocked ||
        e.message.includes("Pair device")
      )
        stop.current(true);
    } finally {
      busy.current = false;
    }
  }
  async function reconnect() {
    if(pairing||busy.current||!navigator.onLine)return;
    pair(true);
    try {
      if (!on)
        secret.current = (await api("devices/" + device + "/pair", {})).key;
      await flush();
    } catch (e: any) {
      show(e.message);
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
        queue.current = await db.all();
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
  useEffect(() => {
    function status() {
      off(!navigator.onLine);
      if (navigator.onLine) void resume();
    }
    function warn(e: BeforeUnloadEvent) {
      if (queue.current.length || video.current?.srcObject) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    status();
    window.addEventListener("online", status);
    window.addEventListener("offline", status);
    window.addEventListener("beforeunload", warn);
    return () => {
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
      const dir = await (window as any).showDirectoryPicker({ mode: "read" });
      const since = Date.now() - 10000;
      set(true);
      folderActive(true);
      warnUser("");
      const { key } = await api("devices/" + device + "/pair", {});
      secret.current = key;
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
            await local.current!.add(item);
            queue.current.push(item);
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
        } catch {
          stop.current(true);
        } finally {
          scanning = false;
        }
      }
      show("Watching for new KTC clips. Start the bridge within 24 seconds.");
      await tick();
    } catch (e: any) {
      set(false);
      folderActive(false);
      show(e.message);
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
        : await navigator.mediaDevices.getUserMedia({
            video: {
              ...(input ? { deviceId: { exact: input } } : {}),
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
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
            await local.current!.add(item);
          } catch {
            stop.current(true);
            warnUser(
              "Local storage full. Keep this page open until uploads finish.",
            );
          }
          queue.current.push(item);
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
    } catch (e: any) {
      stop.current();
      set(false);
      show(e.message);
    }
  }
  return (
    <section className="panel">
      <h3>SecureStream</h3><MediaGuide name="record"/>
      <Trip advanced={advanced}/>
      <p>
        Audio off • Four-second clips • Keep this page open and the device
        awake. Only verified uploads survive camera loss. The pilot stops when
        shared pilot storage is full. Export important clips before clearing space.
      </p>
      {!on && (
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
          <p>
            Use webcam mode on a compatible USB dashcam, an HDMI capture adapter
            or a virtual camera. Discovery briefly requests video permission. It
            does not upload footage.
          </p>
        </>
      )}
      {!on && (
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
          ready &&
          !pending && (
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
      {pending>0&&<Pending items={[...queue.current]}/>}
      <a className="link" href="/recording-check" target="_blank" rel="noreferrer">Check a saved ZIP (new tab)</a>
      <a className="link" href="/trust/app/evidence">
        Open Kinseso Cloud Vault
      </a>
    </section>
  );
}
