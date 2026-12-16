"""Convert an authorised real-time MPEG-TS pipe to silent KTC browser clips.

Use a trusted local camera gateway for RTSP authentication. Never pass secrets
to this utility. Select a new, private, empty folder in the recording tab first.
"""
import argparse
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path


def capture(folder, limit):
    folder = folder.resolve(strict=True)
    if not folder.is_dir() or any(folder.iterdir()):
        raise SystemExit("Choose an empty dedicated local directory.")
    if os.name == "posix":
        os.umask(0o077)
    if shutil.disk_usage(folder).free < (limit + 2) * 4_000_000:
        raise SystemExit("Insufficient local space for the requested pilot.")
    # Only publish names after segment close. Partial and rejected files stay
    # in the staging directory and are never visible to the browser watcher.
    stage = folder / ".pending"
    stage.mkdir(mode=0o700)
    command = [
        "ffmpeg", "-nostdin", "-v", "error", "-n", "-protocol_whitelist", "pipe",
        "-f", "mpegts", "-i", "pipe:0", "-map", "0:v:0", "-an", "-sn", "-dn",
        "-map_metadata", "-1", "-t", str(limit * 4), "-vf",
        "fps=15,scale=trunc(min(1280\\,iw)/2)*2:-2", "-pix_fmt", "yuv420p",
        "-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", "6",
        "-threads", "2", "-b:v", "900k", "-g", "60", "-force_key_frames",
        "expr:gte(t,n_forced*4)", "-f", "segment", "-segment_time", "4",
        "-reset_timestamps", "1", "-segment_list_type", "flat",
        "-segment_list", "pipe:1", "part-%06d.webm",
    ]
    count = 0
    previous = 0
    with subprocess.Popen(command, cwd=stage, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL) as process:
        try:
            for line in process.stdout:
                name = f"part-{count:06d}.webm"
                if line.strip() != name.encode() or count >= limit:
                    raise SystemExit("Unexpected segment boundary. Check local files.")
                part = stage / name
                if not 0 < part.stat().st_size <= 4_000_000:
                    raise SystemExit("Invalid size. Segment retained in .pending.")
                frames = subprocess.run([
                    "ffprobe", "-v", "error", "-count_frames", "-show_entries",
                    "stream=nb_read_frames", "-of", "csv=p=0", str(part),
                ], capture_output=True, timeout=10)
                if frames.returncode or frames.stderr or frames.stdout.strip() != b"60":
                    raise SystemExit("Incomplete clip. Retained in .pending for review.")
                stamp = time.time_ns() // 1_000_000
                if stamp <= previous:
                    raise SystemExit("Clock moved backwards. Check the local clock.")
                # Same-volume hard link gives atomic publication without overwrite.
                os.link(part, folder / f"KTC-{stamp}.webm")
                part.unlink()
                count += 1
                previous = stamp
                print(f"Published local segment {count}. Check Vault separately.", flush=True)
            if process.wait() or not count:
                raise SystemExit("No usable feed or encoding interrupted. Inspect .pending.")
            if count < limit:
                raise SystemExit("Feed ended early. Check for a gap before restarting.")
        finally:
            if process.poll() is None:
                process.kill()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--clips", type=int, default=15, metavar="1-900")
    args = parser.parse_args()
    if not 1 <= args.clips <= 900 or sys.stdin.isatty():
        parser.error("Pipe MPEG-TS video and request 1 to 900 segments.")
    capture(args.folder, args.clips)
