"""Serves the browser trial. This server only fetches videos; the browser does the rest.

Run with:  uv run browser_trial.py   (after building it, see browser/README.md)
"""

from __future__ import annotations

import json
import mimetypes
import sys
import tempfile
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

from app import HERE, PORT, Handler
from video_notes import UserError, clean_url, download

SITE = HERE / "browser" / "dist"


class TrialHandler(Handler):
    def end_headers(self) -> None:
        # Browsers only let a page use all processor cores when it is isolated like this.
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()

    def do_GET(self) -> None:
        if not self.is_local():
            return self.reply_json(403, {"error": "Not allowed"})
        path = (SITE / (unquote(urlsplit(self.path).path).lstrip("/") or "index.html")).resolve()
        if not path.is_relative_to(SITE) or not path.is_file():
            return self.reply_json(404, {"error": "Not found"})
        kind = "text/javascript" if path.suffix == ".mjs" else mimetypes.guess_type(path.name)[0]
        self.reply(200, path.read_bytes(), kind or "application/octet-stream")

    def do_POST(self) -> None:
        if not self.is_local():
            return self.reply_json(403, {"error": "Not allowed"})
        if self.path != "/fetch":
            return self.reply_json(404, {"error": "Not found"})
        try:
            size = min(int(self.headers.get("Content-Length") or 0), 10_000)
            url, _ = clean_url(str(json.loads(self.rfile.read(size)).get("url", "")))
        except (UserError, json.JSONDecodeError) as error:
            return self.reply_json(400, {"error": str(error)})
        try:
            with tempfile.TemporaryDirectory() as folder:
                video, meta = download(url, Path(folder), None)
                data = video.read_bytes()
        except UserError:  # its advice is about the desktop page; yt-dlp has printed the details
            problem = "The site wouldn't share that video with our server. Add the video file instead."
            return self.reply_json(400, {"error": problem})
        meta = {**meta, "caption": meta["caption"][:3000], "url": url}
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(video.name)[0] or "video/mp4")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Video", quote(json.dumps(meta)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    if not (SITE / "index.html").is_file():
        sys.exit("Build the page first:  cd browser && npm install && npm run build")
    server = ThreadingHTTPServer(("127.0.0.1", PORT), TrialHandler)
    print(f"Browser trial is running at http://127.0.0.1:{PORT}\nPress Ctrl+C to stop.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
