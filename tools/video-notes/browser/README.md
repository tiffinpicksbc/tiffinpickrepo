# Video Notes, browser trial

A trial of Video Notes where the visitor's own device does the listening and reading. The server only
fetches the video, so it stays small and cheap. Video files added by hand never leave the device.

## Try it

Needs [Node.js](https://nodejs.org) 20 or newer, and uv (see `../README.md`).

```bash
cd tools/video-notes/browser
npm install
npm run build
cd ..
uv run browser_trial.py
```

Open http://127.0.0.1:8765 and paste a link or add a video file. The bottom of the page shows how long
each step took on that device.

## How it fits together

| File | Job |
| --- | --- |
| `src/core.js` | Decisions shared with `../video_notes.py`, with tests (`npm test`) |
| `src/worker.js` | Listening (Whisper) and reading (PaddleOCR), off the main thread |
| `src/video.js` | Gets sound and pictures out of the video with the browser's own player |
| `src/main.js` | The page |
| `../browser_trial.py` | Serves the page and fetches videos |

`npm run build` makes a plain static site in `dist`. On any host it must be served over HTTPS with the
headers `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`,
otherwise it uses one processor core and is much slower. Without `browser_trial.py` behind it, links
don't work but video files do.

## Known limits of the trial

- Videos up to 10 minutes.
- The models download from Hugging Face. A public site should host its own copies.
- "Graphics chip" is untested.
- The connector (`../mcp_server.py`) can't use this: it has no browser, so it does the work itself.
