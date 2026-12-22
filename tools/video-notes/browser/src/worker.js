// The heavy work: listening and reading. Runs beside the page so the page never freezes.
import {
  AutoModel, AutoProcessor, AutoTokenizer, Tensor, WhisperForConditionalGeneration, env, log_softmax,
} from "@huggingface/transformers";
import * as ort from "onnxruntime-web";
import { PaddleOcrService } from "ppu-paddle-ocr/web";
import { RATE, UNCLEAR, isGuess, repetition, speechWindows } from "./core.js";

const threads = self.crossOriginIsolated ? Math.min(8, navigator.hardwareConcurrency || 1) : 1;
const runtime = new URL("/ort/", self.location.origin).href;
for (const wasm of [env.backends.onnx.wasm, ort.env.wasm]) {
  wasm.wasmPaths = runtime;
  wasm.numThreads = threads;
}

const FRAME = 512; // samples per step of the speech detector
const speech = {};
let reader;

async function loadSpeech(model, device) {
  const wanted = `${model} ${device}`;
  if (speech.loaded === wanted) return;
  speech.loaded = null;
  await speech.model?.dispose(); // phones have little memory to spare
  speech.model = null;
  const sizes = {};
  const progress_callback = (event) => {
    if (event.status !== "progress") return;
    sizes[event.name + event.file] = event;
    const all = Object.values(sizes);
    const sum = (key) => all.reduce((total, e) => total + (e[key] || 0), 0);
    postMessage({ type: "download", loaded: sum("loaded"), total: sum("total") });
  };
  const dtype = device === "webgpu"
    ? { encoder_model: "fp32", decoder_model_merged: "q4" }
    : { encoder_model: "q8", decoder_model_merged: "q8" };
  speech.detector ??= await AutoModel.from_pretrained("onnx-community/silero-vad", {
    config: { model_type: "custom" }, dtype: "fp32", device: "wasm", progress_callback,
  });
  speech.processor = await AutoProcessor.from_pretrained(model, { progress_callback });
  speech.tokenizer = await AutoTokenizer.from_pretrained(model, { progress_callback });
  speech.model = await WhisperForConditionalGeneration.from_pretrained(model, { device, dtype, progress_callback });
  speech.loaded = wanted;
}

async function detectSpeech(audio) {
  const chances = [];
  let state = new Tensor("float32", new Float32Array(2 * 128), [2, 1, 128]);
  const sr = new Tensor("int64", [BigInt(RATE)], []);
  for (let at = 0; at + FRAME <= audio.length; at += FRAME) {
    const input = new Tensor("float32", audio.slice(at, at + FRAME), [1, FRAME]);
    const { stateN, output } = await speech.detector({ input, sr, state });
    state = stateN;
    chances.push(output.data[0]);
  }
  return chances;
}

const ids = (list) => new Tensor("int64", BigInt64Array.from(list, BigInt), [1, list.length]);

/** Scores for every token at one position. */
async function logChances(logits, position) {
  const size = logits.dims.at(-1);
  return log_softmax(logits.data.subarray(position * size, (position + 1) * size));
}

async function hear(audio) {
  const { model, processor, tokenizer } = speech;
  const { input_features } = await processor(audio);
  const special = (token) => tokenizer.convert_tokens_to_ids(token);
  const start = special("<|startoftranscript|>");

  // One step first: which language is it, and is anyone speaking at all?
  const first = await model({ input_features, decoder_input_ids: ids([start]) });
  const chances = await logChances(first.logits, 0);
  const silent = Math.exp(chances[special("<|nospeech|>") ?? special("<|nocaptions|>")]);
  const [language] = Object.entries(model.generation_config.lang_to_id)
    .sort((a, b) => chances[b[1]] - chances[a[1]])[0];

  const output = await model.generate({
    input_features, language: language.slice(2, -2), task: "transcribe", return_timestamps: true, max_new_tokens: 440,
  });
  const tokens = Array.from(output.tolist()[0], Number);

  // Then ask how sure the model is of the words it chose.
  const checked = await model({ input_features, decoder_input_ids: ids(tokens.slice(0, -1)) });
  let confidence = 0;
  const prompt = 3; // start, language, task
  for (let i = prompt; i < tokens.length; i++) {
    confidence += (await logChances(checked.logits, i - 1))[tokens[i]];
  }
  confidence /= Math.max(1, tokens.length - prompt);

  // Split into sentences at the time marks.
  const firstMark = special("<|0.00|>") ?? special("<|notimestamps|>") + 1;
  const end = special("<|endoftext|>");
  const parts = [];
  let words = [];
  let since = 0;
  const flush = () => {
    if (!words.length) return;
    const text = tokenizer.decode(words, { skip_special_tokens: true }).trim();
    if (text) parts.push({ t: since, text });
    words = [];
  };
  for (const token of tokens.slice(prompt)) {
    if (token >= firstMark) {
      flush();
      since = (token - firstMark) * 0.02;
    } else if (token < end) words.push(token);
  }
  flush();
  const repeated = await repetition(parts.map((p) => p.text).join(" "));
  return { parts, scores: { silent, confidence, repeated }, language };
}

async function transcribe(audio) {
  const seconds = audio.length / RATE;
  const windows = speechWindows(await detectSpeech(audio), FRAME / RATE, seconds);
  const lines = [];
  const scores = [];
  for (const { start, end } of windows) {
    postMessage({ type: "step", text: `Writing down what is said (${Math.round((100 * start) / seconds)}%)` });
    const heard = await hear(audio.slice(Math.round(start * RATE), Math.round(end * RATE)));
    scores.push({ start, language: heard.language, ...heard.scores });
    const { silent, confidence, repeated } = heard.scores;
    if (isGuess(silent, confidence, repeated)) {
      if (lines.at(-1)?.text !== UNCLEAR) lines.push({ t: start, text: UNCLEAR });
      continue;
    }
    for (const part of heard.parts) {
      if (start + part.t < seconds) lines.push({ t: start + part.t, text: part.text });
    }
  }
  return { lines, scores };
}

async function read(images) {
  const found = [];
  for (const [index, image] of images.entries()) {
    postMessage({ type: "step", text: `Reading text on screen (${index + 1} of ${images.length})` });
    const { lines } = await reader.recognize(image);
    found.push(
      lines
        .map((line) => line.filter((box) => box.confidence > 0.6).map((box) => box.text).join(" ").trim())
        .filter(Boolean),
    );
  }
  return found;
}

const tasks = {
  async load({ model, device }) {
    await loadSpeech(model, device);
    if (!reader) {
      reader = new PaddleOcrService({ session: { executionProviders: ["wasm"] } });
      await reader.initialize();
    }
    return { threads };
  },
  transcribe: ({ audio }) => transcribe(audio),
  read: ({ images }) => read(images),
};

self.onmessage = async ({ data: { id, task, ...input } }) => {
  try {
    postMessage({ id, result: await tasks[task](input) });
  } catch (error) {
    console.error(error);
    postMessage({ id, error: String(error?.message ?? error) });
  }
};
