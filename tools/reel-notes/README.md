# Reel Notes

Paste an Instagram Reel link and get the caption, the spoken words, the text on screen and the
screenshots, ready to paste into Claude Code.

It runs on your own computer. It is a personal tool and is not part of the Tiffin Picks app.

## Set up (once)

Install [uv](https://docs.astral.sh/uv/getting-started/installation/), which fetches everything else.

- Mac: `curl -LsSf https://astral.sh/uv/install.sh | sh`
- Windows (PowerShell): `powershell -c "irm https://astral.sh/uv/install.ps1 | iex"`

## Use

```bash
cd tools/reel-notes
uv run app.py
```

Your browser opens the app. Paste a link and choose **Get notes**. Then:

- **Copy notes** copies all the text.
- **Copy screenshots as one image** copies every screenshot as a single picture.

The first run downloads the speech model (about 500 MB). Later runs start quickly.
Everything is also saved in `ReelNotes` in your home folder.

## If a Reel won't load

Instagram sometimes insists on a signed-in viewer. Under **Reel won't load?**, pick the browser where
you are signed in to Instagram. If that fails, add a saved video or screen recording instead.

Instagram changes often. The downloader is `yt-dlp`; to get its newest version, run
`uv run --refresh-package yt-dlp app.py`.

## Settings (optional environment variables)

| Name | Default | Meaning |
| --- | --- | --- |
| `REEL_NOTES_MODEL` | `small` | Speech model. `medium` is more accurate and slower; `base` is faster. |
| `REEL_NOTES_DIR` | `~/ReelNotes` | Where results are saved. |
| `REEL_NOTES_PORT` | `8765` | Port the app uses. |

## Test

```bash
uv run test_app.py
```
