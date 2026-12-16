"""End-to-end synthetic media only. No camera, network or database."""
import subprocess as sp
import sys
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as root:
    cmd = [sys.executable, "scripts/camera-bridge.py", root, "--clips", "3"]
    stream = sp.check_output(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
        "testsrc2=s=320x240:r=15", "-t", "12", "-c:v", "mpeg2video", "-f", "mpegts", "-"])
    sp.run(cmd, input=stream, check=True)
    files = sorted(Path(root).glob("KTC-?????????????.webm"))
    assert len(files) == 3 and not any((Path(root)/".pending").iterdir())
    for f in files:
        assert f.stem[4:].isdigit() and 0 < f.stat().st_size <= 4000000
        sp.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(f), "-f", "null", "-"], check=True)
        frames = sp.check_output(["ffprobe", "-v", "error", "-count_frames", "-show_entries",
            "stream=nb_read_frames", "-of", "csv=p=0", str(f)])
        assert frames.strip() == b"60", frames
    assert sp.run(cmd, input=stream, capture_output=True).returncode
    with tempfile.TemporaryDirectory() as bad:
        assert sp.run(cmd[:2]+[bad], input=b"invalid", capture_output=True).returncode
        assert not list(Path(bad).glob("KTC-*"))
    with tempfile.TemporaryDirectory() as short:
        short_feed = sp.check_output(["ffmpeg","-v","error","-f","lavfi","-i",
            "testsrc2=s=160x120:r=15","-t","2","-c:v","mpeg2video","-f","mpegts","-"])
        assert sp.run(cmd[:2]+[short], input=short_feed, capture_output=True).returncode
        assert not list(Path(short).glob("KTC-*"))
        assert list((Path(short)/".pending").glob("*.webm"))
    print("Three independent four-second clips decoded. Folder reuse and malformed feed refused.")
