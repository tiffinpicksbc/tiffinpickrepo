"""Video Notes web page, for this computer only.

Run with:  uv run app.py
"""

from __future__ import annotations

import json
import os
import sys
import threading
import traceback
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

from video_notes import BROWSERS, MAX_UPLOAD, OUTPUT, UserError, clean_url, make_notes, new_folder

HERE = Path(__file__).resolve().parent
PORT = int(os.environ.get("VIDEO_NOTES_PORT", "8765"))

jobs: dict[str, dict] = {}


def new_job(label: str) -> tuple[str, dict]:
    job_id = uuid.uuid4().hex
    job = jobs[job_id] = {
        "status": "working",
        "step": "Waiting to start",
        "folder": str(new_folder(label)),
    }
    return job_id, job


def run_job(job: dict, source: dict) -> None:
    folder = Path(job["folder"])
    try:
        notes = make_notes(folder, **source, on_step=lambda text: job.update(step=text))
        job.update(
            status="done",
            shots=notes.shots,
            creator=notes.creator,
            length=notes.length,
            notes=f"{notes.text}\nScreenshot folder on my computer: {folder / 'screenshots'}\n",
        )
    except UserError as error:
        job.update(status="error", error=str(error))
    except Exception as error:
        traceback.print_exc()
        job.update(status="error", error=f"Something went wrong: {error}")


# ---------- web server (this computer only) ----------


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args) -> None:
        pass

    def reply(self, status: int, body: bytes, kind: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def reply_json(self, status: int, data: dict) -> None:
        self.reply(status, json.dumps(data).encode(), "application/json")

    def is_local(self) -> bool:
        """Refuse other websites that try to reach this app through the browser."""
        allowed = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in allowed and (
            origin is None or origin in {f"http://{host}" for host in allowed}
        )

    def do_GET(self) -> None:
        if not self.is_local():
            return self.reply_json(403, {"error": "Not allowed"})
        parts = [unquote(p) for p in urlsplit(self.path).path.strip("/").split("/")]
        if parts == [""]:
            return self.reply(200, (HERE / "index.html").read_bytes(), "text/html; charset=utf-8")
        job = jobs.get(parts[1]) if len(parts) > 1 else None
        if job and parts[0] == "jobs" and len(parts) == 2:
            return self.reply_json(200, job)
        if job and parts[0] == "files" and len(parts) == 3:
            folder = Path(job["folder"])
            if parts[2] == "all-screenshots.png" and job["status"] == "done":
                return self.reply(200, (folder / parts[2]).read_bytes(), "image/png")
            if parts[2] in {s["file"] for s in job.get("shots", [])}:
                return self.reply(200, (folder / "screenshots" / parts[2]).read_bytes(), "image/jpeg")
        self.reply_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        if not self.is_local():
            return self.reply_json(403, {"error": "Not allowed"})
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if self.path == "/link":
                if size > 10_000:
                    raise UserError("That link is too long.")
                data = json.loads(self.rfile.read(size))
                url, code = clean_url(str(data.get("url", "")))
                browser = data.get("browser") or None
                if browser and browser not in BROWSERS:
                    raise UserError("That browser isn't supported.")
                job_id, job = new_job(code)
                source = {"url": url, "browser": browser}
            elif self.path == "/upload":
                if not 0 < size <= MAX_UPLOAD:
                    self.close_connection = True
                    raise UserError("The video must be smaller than 500 MB.")
                job_id, job = new_job("upload")
                video = Path(job["folder"]) / "video.mp4"
                with video.open("wb") as out:
                    while size > 0 and (chunk := self.rfile.read(min(size, 1 << 20))):
                        out.write(chunk)
                        size -= len(chunk)
                source = {"video": video}
            else:
                return self.reply_json(404, {"error": "Not found"})
        except (UserError, json.JSONDecodeError) as error:
            return self.reply_json(400, {"error": str(error)})
        threading.Thread(target=run_job, args=(job, source), daemon=True).start()
        self.reply_json(200, {"id": job_id})


def main() -> None:
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        sys.exit(f"Port {PORT} is busy. Video Notes may already be open at http://127.0.0.1:{PORT}")
    address = f"http://127.0.0.1:{PORT}"
    print(
        f"Video Notes is running at {address}\nResults are saved in {OUTPUT}\nPress Ctrl+C to stop.",
        flush=True,
    )
    if not os.environ.get("VIDEO_NOTES_NO_BROWSER"):
        webbrowser.open(address)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
