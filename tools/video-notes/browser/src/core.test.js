import assert from "node:assert/strict";
import { test } from "node:test";
import { bestShots, chooseShots, isGuess, repetition, speechWindows } from "./core.js";

test("guesses are spotted, clear speech is kept", () => {
  assert.equal(isGuess(0.02, -0.2, 1.3), false);
  assert.equal(isGuess(0.55, -0.87, 1.27), true);
  assert.equal(isGuess(0.7, -0.31, 0.87), true);
  assert.equal(isGuess(0.1, -0.7, 4.26), true);
});

test("repeated words score high", async () => {
  assert.ok((await repetition("C'est bon, ".repeat(12))) > 2.4);
  assert.ok((await repetition("First, install the server so it can see your website.")) < 1.5);
});

test("speech windows skip silence and never pass the model's limit", () => {
  const talk = [...Array(100).fill(0), ...Array(700).fill(0.9), ...Array(200).fill(0)];
  talk[340] = 0.51; // a short breath to cut at
  const windows = speechWindows(talk, 0.1, 100);
  assert.ok(windows.every((w) => w.end - w.start <= 29.01));
  assert.ok(windows[0].start > 9 && windows.at(-1).end < 81);
  windows.slice(1).forEach((w, i) => assert.ok(Math.abs(w.start - windows[i].end) < 1e-6));
  assert.deepEqual(speechWindows(Array(100).fill(0), 0.1, 10), []);
});

test("text already on screen is not repeated", () => {
  const sig = Array(576).fill(10);
  const shots = chooseShots([
    { t: 0, sig, lines: ["Three tools"] },
    { t: 2, sig, lines: ["Threetools"] },
    { t: 4, sig, lines: ["Three tools", "Planmodefirst"] },
  ]);
  assert.deepEqual(shots.map((s) => [s.t, s.lines]), [[0, ["Three tools"]], [4, ["Planmodefirst"]]]);
  assert.deepEqual(bestShots(shots, 1).map((s) => s.t), [0]);
});
