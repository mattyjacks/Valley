import test from "node:test";
import assert from "node:assert/strict";
import { createBodyLanguage, cueFromText } from "../src/body-language.mjs";
import { detectBeat, schedulePoseChange } from "../src/beat.mjs";
import { compositionFor, pixelCheck } from "../src/composition.mjs";
import { createAuroraState, stepAurora, fakeEnergyForbidden, frameBudget } from "../src/aurora.mjs";
import { chunkCaption, wordTimings, photosensitivityOk } from "../src/karaoke.mjs";
import { browseBoard, enlist, EXACT_TERMS, MERCENARY_COPY } from "../src/mercenary.mjs";
import { createWakeController } from "../src/wake.mjs";
import { POSE_PACK, preloadPlan } from "../src/poses.mjs";
import { hashPin, verifyPin, createLockout } from "../src/pin.mjs";
import { redact } from "../src/audit.mjs";

test("body language holds and reduced motion", () => {
  const body = createBodyLanguage({ reducedMotion: false });
  body.setState("speaking", { mode: "casual", cue: cueFromText("Go now!"), now: 1000 });
  const held = body.setState("idle", { now: 1100 });
  assert.equal(held.state, "speaking");
  const still = createBodyLanguage({ reducedMotion: true });
  still.setState("speaking", { mode: "business", now: 1 });
  assert.equal(still.snapshot().pose, "business-static");
  assert.deepEqual(still.transform(1).energy, 0);
});

test("beat defers during speech and silence stays honest", () => {
  const samples = new Float32Array(44100);
  for (let i = 0; i < samples.length; i += 22050) samples[i] = 0.9;
  const beat = detectBeat(samples, 44100);
  assert.equal(typeof beat.bpm, "number");
  const scheduled = schedulePoseChange({ nowMs: 1000, bpm: 120, phaseMs: 0, speechActive: true, reducedMotion: false });
  assert.equal(scheduled.reason, "speech-wins-defer-bar");
});

test("composition pixel checks", () => {
  assert.equal(compositionFor("casual").anchor, "bottom-edge");
  assert.equal(compositionFor("business").anchor, "center-float");
  assert.equal(pixelCheck({ mode: "casual", valleyBottom: 800, viewportHeight: 800, gapPx: 0 }).ok, true);
  assert.equal(pixelCheck({ mode: "business", valleyBottom: 700, viewportHeight: 800, valleyCenterY: 400, viewportCenterY: 400 }).ok, true);
});

test("aurora silence decays to zero and never fakes energy", () => {
  let state = createAuroraState();
  state = stepAurora(state, { speechEnergy: 0.8, outsideEnergy: 0.9, dt: 0.03 });
  assert.ok(state.speechEnergy > 0);
  assert.ok(state.outsideEnergy <= 0.35);
  for (let i = 0; i < 40; i++) state = stepAurora(state, { speechEnergy: 0, outsideEnergy: 0, dt: 0.1 });
  assert.equal(state.speechEnergy, 0);
  assert.equal(state.outsideEnergy, 0);
  assert.equal(fakeEnergyForbidden(0.5, 0), false);
  assert.equal(frameBudget({ hidden: true }).paused, true);
});

test("karaoke timing preference and chunking", () => {
  assert.ok(chunkCaption("one two three four five", "casual")[0].length <= 4);
  assert.ok(chunkCaption("one two three four five six seven eight nine", "business")[0].length <= 8);
  const tts = wordTimings("hello valley", { ttsTimestamps: [{ startMs: 0, endMs: 200 }, { startMs: 200, endMs: 400 }] });
  assert.equal(tts.method, "tts-timestamps");
  const fallback = wordTimings("hello valley", {});
  assert.equal(fallback.flaggedFallback, true);
  assert.equal(photosensitivityOk({ flashHz: 2, contrastRatio: 7 }), true);
});

test("mercenary guest browse and exact terms", () => {
  const board = browseBoard("guest");
  assert.equal(board.canEnlist, false);
  assert.equal(board.creditsAreCash, false);
  assert.match(MERCENARY_COPY.godHonor, /Mercenary/);
  assert.equal(enlist({ role: "guest", termsText: EXACT_TERMS, confirmed: true, serverAuthorized: true }).ok, false);
  assert.equal(enlist({ role: "user", termsText: "ok", confirmed: true, serverAuthorized: true }).reason, "exact-terms-required");
  assert.equal(enlist({ role: "user", termsText: EXACT_TERMS, confirmed: true, serverAuthorized: false }).reason, "server-authorization-required");
});

test("wake consent false accept reject", () => {
  const wake = createWakeController();
  assert.equal(wake.turnOn().ok, false);
  wake.grantConsent();
  wake.turnOn();
  assert.equal(wake.hear("hey valley", 0.9).accept, true);
  assert.equal(wake.hear("hello there friend", 0.95).accept, false);
  assert.equal(wake.negativeClip("nice weather today").accept, false);
  wake.turnOff();
  assert.equal(wake.visibleState().mic, "off");
});

test("pose pack honesty and pin kdf lockout", async () => {
  assert.equal(POSE_PACK.fullBody, false);
  assert.equal(POSE_PACK.availableInRepo, 8);
  assert.equal(preloadPlan("weak").preloadAll48, false);
  const rec = await hashPin("2468", "aa".repeat(16));
  assert.equal(await verifyPin("2468", rec), true);
  assert.equal(await verifyPin("0000", rec), false);
  const lock = createLockout(3, 1000);
  lock.attempt(false, 1);
  lock.attempt(false, 2);
  const third = lock.attempt(false, 3);
  assert.equal(third.locked, true);
  assert.equal(redact({ pin: "2468", role: "master" }).pin, "[redacted]");
});
