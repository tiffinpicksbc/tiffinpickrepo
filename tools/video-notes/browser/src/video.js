// Getting sound and pictures out of a video file, using the browser's own player.
import { RATE, limits, thinOut, worthReading } from "./core.js";

/** The whole soundtrack as one channel at the rate the speech model expects, or null if silent. */
export async function getSound(file) {
  const context = new OfflineAudioContext(1, 1, RATE);
  let sound;
  try {
    sound = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    return null; // no soundtrack, or one this browser can't open
  }
  const mono = new Float32Array(sound.length);
  for (let channel = 0; channel < sound.numberOfChannels; channel++) {
    sound.getChannelData(channel).forEach((x, i) => (mono[i] += x / sound.numberOfChannels));
  }
  return mono.some((x) => Math.abs(x) > 0.001) ? mono : null;
}

function once(target, good, wait, problem) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(problem)), wait);
    target.addEventListener(good, () => (clearTimeout(timer), resolve()), { once: true });
    target.addEventListener("error", () => (clearTimeout(timer), reject(new Error(problem))), { once: true });
  });
}

export async function openVideo(file) {
  const problem = "This browser can't open that video. Try another browser, or save the video as MP4.";
  const video = document.createElement("video");
  Object.assign(video, { muted: true, playsInline: true, preload: "auto" });
  const ready = once(video, "loadeddata", 20000, problem);
  video.src = URL.createObjectURL(file);
  video.load();
  await ready;
  if (!video.videoWidth) throw new Error("That file has no video in it.");
  return video;
}

/** Step through the video and keep the frames where the picture changed. */
export async function getFrames(video, onProgress) {
  const seconds = video.duration;
  const step = Math.max(0.5, seconds / 300);
  const scale = Math.min(1, 1080 / video.videoWidth);
  const full = new OffscreenCanvas(Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale));
  const small = new OffscreenCanvas(24, 24);
  const fullPen = full.getContext("2d");
  const smallPen = small.getContext("2d", { willReadFrequently: true });
  const frames = [];
  for (let t = 0; t < seconds; t += step) {
    const arrived = once(video, "seeked", 10000, "The video stopped responding while taking screenshots.");
    video.currentTime = t;
    await arrived;
    smallPen.drawImage(video, 0, 0, 24, 24);
    const { data } = smallPen.getImageData(0, 0, 24, 24);
    const sig = Array.from({ length: 576 }, (_, i) => 0.3 * data[4 * i] + 0.59 * data[4 * i + 1] + 0.11 * data[4 * i + 2]);
    const frame = { t, sig };
    if (worthReading(frame, frames.at(-1))) {
      fullPen.drawImage(video, 0, 0, full.width, full.height);
      frame.blob = await full.convertToBlob({ type: "image/jpeg", quality: 0.88 });
      frames.push(frame);
    }
    onProgress(t / seconds);
  }
  return thinOut(frames, limits(seconds)[0]);
}

/** One picture holding every screenshot, so a single paste is enough. */
export async function contactSheet(shots, label) {
  const images = await Promise.all(shots.map((shot) => createImageBitmap(shot.blob)));
  const [width, gap, top] = [300, 10, 30];
  const columns = Math.min(5, images.length);
  const height = Math.max(...images.map((image) => (image.height * width) / image.width));
  const rows = Math.ceil(images.length / columns);
  const sheet = new OffscreenCanvas(columns * (width + gap) + gap, rows * (height + top + gap) + gap);
  const pen = sheet.getContext("2d");
  pen.fillStyle = "white";
  pen.fillRect(0, 0, sheet.width, sheet.height);
  pen.fillStyle = "black";
  pen.font = "20px sans-serif";
  images.forEach((image, i) => {
    const x = gap + (i % columns) * (width + gap);
    const y = gap + Math.floor(i / columns) * (height + top + gap);
    pen.fillText(label(shots[i], i), x, y + 20);
    pen.drawImage(image, x, y + top, width, (image.height * width) / image.width);
  });
  return sheet.convertToBlob({ type: "image/png" });
}
