# Video Notes

Paste a link to any video and get what it says, the text on screen, the caption and screenshots,
ready to paste into Claude Code or any AI assistant.

Works with links from Instagram, YouTube, TikTok and the many other sites `yt-dlp` supports, with
direct video file links, and with video files you add yourself. Videos can be up to an hour long.

It runs on your own computer. It is not part of the Tiffin Picks app.

## Set up (once)

Install [uv](https://docs.astral.sh/uv/getting-started/installation/), which fetches everything else.

- Mac: `curl -LsSf https://astral.sh/uv/install.sh | sh`
- Windows (PowerShell): `powershell -c "irm https://astral.sh/uv/install.ps1 | iex"`

## Use the web page

```bash
cd tools/video-notes
uv run app.py
```

Paste a link and it starts by itself. Then use **Copy notes** and **Copy screenshots as one image**.
The first run downloads the speech model (about 500 MB). Everything is also saved in `VideoNotes` in
your home folder.

## Use it inside Claude Code

Run this once, from this folder:

```bash
uv sync
claude mcp add --scope user video-notes -- uv run --directory "$PWD" mcp_server.py
```

Then ask Claude Code: "Get the notes from this video: (link)". Run the web page once first, so the
speech model is already downloaded.

## If a video won't load

Some sites insist on a signed-in viewer. Under **Video won't load?**, pick the browser where you are
signed in. If that fails, add a saved video or screen recording instead.

Sites change often. To update the downloader: `uv lock --upgrade-package yt-dlp`.

## How far to trust the words

Clear speech comes out close to word for word. Where the sound is too unclear, the notes say
`(unclear speech)` instead of guessing. Names of tools can still be misheard, so check them.

## Settings (optional environment variables)

| Name | Default | Meaning |
| --- | --- | --- |
| `VIDEO_NOTES_MODEL` | `small` | Speech model. `medium` is more accurate and slower; `base` is faster. |
| `VIDEO_NOTES_DIR` | `~/VideoNotes` | Where results are saved. |
| `VIDEO_NOTES_PORT` | `8765` | Port the web page uses. |
| `VIDEO_NOTES_BROWSER` | none | Browser sign-in the connector uses, such as `firefox`. |

## Test

```bash
uv run pytest
```

## Browser trial

`browser/` holds a trial where the visitor's own device does the work. See `browser/README.md`.

## Moving to its own site later

This folder needs nothing from the rest of the repository.

| File | Job | On a public site |
| --- | --- | --- |
| `video_notes.py` | The engine: `make_notes()` turns a video into notes | Keep |
| `mcp_server.py` | Connector on this computer | Keep the tool; serve it over HTTP |
| `app.py`, `index.html` | Web page for one person on this computer | Replace with the site's own pages |

To copy the folder, with its history, into a new empty repository, run this from the repository root:

```bash
git subtree split --prefix=tools/video-notes -b video-notes-only
git push <new-repository-url> video-notes-only:main
```

Needed before strangers can use it, and deliberately not built yet:

- A waiting line and a simple limit per visitor, so one person can't block everyone else. The browser
  trial needs much less of this.
- Automatic deletion of videos and results.
- No browser sign-ins: `browser` must stay unset on a server.
- Network rules that stop the server reaching private addresses. `is_public()` checks only the first
  address, not redirects.
- A decision on downloading from sites whose terms forbid it. Letting visitors add their own video
  file avoids the question.
- Terms, privacy and copyright-complaint pages, reviewed by a lawyer.
