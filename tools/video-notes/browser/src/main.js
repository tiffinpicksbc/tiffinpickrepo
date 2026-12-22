import { bestShots, buildNotes, chooseShots, clock, limits } from "./core.js";
import { contactSheet, getFrames, getSound, openVideo } from "./video.js";

const MAX_MINUTES = 10;
const $ = (id) => document.getElementById(id);
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
const waiting = new Map();
let counter = 0;
let sheet;
let pictures = [];

function ask(task, input = {}) {
  const id = ++counter;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, task, ...input });
  });
}

worker.onmessage = ({ data }) => {
  if (data.type === "step") return say(`${data.text}…`);
  if (data.type === "download") {
    const mb = (bytes) => Math.round(bytes / 1e6);
    return say(`Getting ready, first time only: ${mb(data.loaded)} of ${mb(data.total)} MB…`);
  }
  const { resolve, reject } = waiting.get(data.id);
  waiting.delete(data.id);
  if (data.error) reject(new Error(data.error));
  else resolve(data.result);
};
worker.onerror = () => {
  for (const { reject } of waiting.values()) reject(new Error("This browser couldn't start the speech reader."));
  waiting.clear();
};

function say(text, bad = false) {
  $("status").textContent = text;
  $("status").classList.toggle("bad", bad);
}

async function fetchVideo(url) {
  let response;
  try {
    response = await fetch("/fetch", { method: "POST", body: JSON.stringify({ url }) });
  } catch {
    throw new Error("Couldn't reach the server that fetches videos. You can add a video file instead.");
  }
  if (!response.headers.get("X-Video")) {
    const problem = await response.json().catch(() => ({}));
    throw new Error(problem.error ?? "Links don't work on this copy of the page. Add a video file instead.");
  }
  const meta = JSON.parse(decodeURIComponent(response.headers.get("X-Video")));
  return { file: await response.blob(), meta };
}

async function run(getVideo) {
  $("go").disabled = $("file").disabled = true;
  $("result").hidden = true;
  const times = {};
  let started = performance.now();
  const lap = (name) => {
    times[name] = (performance.now() - started) / 1000;
    started = performance.now();
  };
  let video;
  try {
    say("Getting the video…");
    const { file, meta } = await getVideo();
    video = await openVideo(file);
    const seconds = video.duration;
    if (seconds > MAX_MINUTES * 60) throw new Error(`This trial takes videos up to ${MAX_MINUTES} minutes long.`);
    lap("Get the video");
    say("Getting ready…");
    const { threads } = await ask("load", { model: $("model").value, device: $("device").value });
    lap("Get ready");
    say("Listening…");
    const sound = await getSound(file);
    const heard = sound ? await ask("transcribe", { audio: sound }) : { lines: [], scores: [] };
    lap("Write down speech");
    const frames = await getFrames(video, (done) => say(`Taking screenshots (${Math.round(done * 100)}%)…`));
    lap("Take screenshots");
    const images = await Promise.all(frames.map((frame) => frame.blob.arrayBuffer()));
    const text = await ask("read", { images });
    lap("Read text on screen");
    const useful = chooseShots(frames.map((frame, i) => ({ ...frame, lines: text[i] })));
    const shots = bestShots(useful, limits(seconds)[1]);
    const notes = buildNotes({
      meta, seconds, hasSound: Boolean(sound), speech: heard.lines, shots,
      screen: useful.filter((frame) => frame.lines.length),
    });
    sheet = await contactSheet(shots, (shot, i) => `${String(i + 1).padStart(2, "0")}  at ${clock(shot.t)}`);
    show({ notes, shots, meta, seconds, times, threads, frames: frames.length });
    window.lastScores = heard.scores; // for checking the trial in the browser console
  } catch (error) {
    say(error.message, true);
  } finally {
    if (video) URL.revokeObjectURL(video.src);
    $("go").disabled = $("file").disabled = false;
  }
}

function show({ notes, shots, meta, seconds, times, threads, frames }) {
  say("Done.");
  $("title").textContent = [meta.title || meta.creator || "Your video", clock(seconds)].join(", ");
  $("notes").value = notes;
  const work = times["Write down speech"] + times["Take screenshots"] + times["Read text on screen"];
  $("speed").textContent = [
    `${work.toFixed(0)} seconds of work for a video of ${seconds.toFixed(0)} seconds`,
    ...Object.entries(times).map(([name, time]) => `${name}: ${time.toFixed(1)} s`),
    `Pictures read: ${frames}`,
    `Speech model: ${$("model").selectedOptions[0].text}`,
    `Running on: ${$("device").selectedOptions[0].text}, ${threads} at a time`,
    navigator.userAgent,
  ].join("\n");
  pictures.forEach(URL.revokeObjectURL);
  pictures = shots.map((shot) => URL.createObjectURL(shot.blob));
  $("shots").replaceChildren(...shots.map((shot, i) => {
    const item = document.createElement("li");
    const image = Object.assign(document.createElement("img"), { src: pictures[i], alt: `Screenshot at ${clock(shot.t)}` });
    const label = Object.assign(document.createElement("span"), { textContent: clock(shot.t) });
    item.append(image, label);
    return item;
  }));
  $("result").hidden = false;
}

async function copied(button, action) {
  const label = (button.dataset.label ||= button.textContent);
  try {
    await action();
    button.textContent = "Copied";
  } catch {
    button.textContent = "Copy failed";
  }
  setTimeout(() => (button.textContent = label), 1800);
}

$("form").onsubmit = (event) => {
  event.preventDefault();
  run(() => fetchVideo($("url").value));
};
$("url").onpaste = () => {
  if (!$("go").disabled) setTimeout(() => $("form").requestSubmit());
};
$("url").onfocus = () => $("url").select();
$("file").onchange = () => {
  const file = $("file").files[0];
  $("file").value = "";
  if (file) run(async () => ({ file, meta: { title: file.name } }));
};
$("copy").onclick = () => copied($("copy"), () => navigator.clipboard.writeText($("notes").value));
$("copyImage").onclick = () => copied($("copyImage"), () => navigator.clipboard.write([new ClipboardItem({ "image/png": sheet })]));
$("copySpeed").onclick = () => copied($("copySpeed"), () => navigator.clipboard.writeText($("speed").textContent));
if (!navigator.gpu) $("device").querySelector("[value=webgpu]").disabled = true;
