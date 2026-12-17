"use client";
import { useEffect, useState } from "react";
import { pendingCount, spool, type Segment } from "../lib/spool";
import Pending from "./Pending";

type Device = { id: string; label: string; revoked?: boolean };

// A revoked camera must never be paired again to retrieve a local backup.
function Backup({owner, device}: {owner: string; device: string}) {
  const [items, setItems] = useState<Segment[]>([]);
  const [status, say] = useState("");
  async function read() {
    say("Checking local storage…");
    try {
      const db = await spool(owner, device);
      try {
        const clips = await db.all();
        setItems(clips);
        say(clips.length ? "" : "No clips left in this queue.");
      } finally {
        db.close();
      }
    } catch {
      say("Cannot read the local queue. Keep your site data and try again.");
    }
  }
  return items.length ? <Pending items={items}/> : <>
    <button type="button" onClick={read}>Prepare local backup</button>
    <output>{status}</output>
  </>;
}

export default function PendingUploads({owner, devices}: {owner: string; devices: Device[]}) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!owner || !devices.length) return;
    let active = true, busy = false;
    async function check() {
      if (busy || document.hidden) return;
      busy = true;
      const next: Record<string, number> = {};
      await Promise.all(devices.map(async ({id}) => {
        try { next[id] = await pendingCount(owner, id); }
        catch { next[id] = -1; }
      }));
      if (active) setCounts(next);
      busy = false;
    }
    void check();
    const timer = window.setInterval(check, 15000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [owner, devices]);
  const pending = devices.filter(({id}) => counts[id] > 0);
  const failed = devices.some(({id}) => counts[id] === -1);
  if (!pending.length && !failed) return null;
  return <section className="panel" aria-label="Local recording recovery">
    {pending.length > 0 && <>
      <h2>Clips waiting on this browser</h2>
      <p>These clips have no confirmed cloud copy here. Keep this browser’s site data until you verify each upload or save a private backup.</p>
      {pending.map(({id, label, revoked}) =>
        <div key={id} className="row">
          <strong>{label} · {counts[id]} {counts[id] === 1 ? "clip" : "clips"}</strong>
          {revoked ? <>
            <span>Revoked camera · local backup only</span>
            <Backup owner={owner} device={id}/>
          </> : <a className="btn" href={"/trust/app/live?device="+encodeURIComponent(id)}>
            Recover clips from {label}
          </a>}
        </div>
      )}
    </>}
    {failed && <p role="status">Could not check all local recordings. Allow site storage and reopen this page in the browser used to record.</p>}
  </section>;
}
