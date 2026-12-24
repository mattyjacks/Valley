import test from "node:test";
import assert from "node:assert/strict";
import { parseModeCommand, persistPolicy } from "../src/mode-commands.mjs";

test("command form casual and business", () => {
  assert.equal(parseModeCommand("casual mode").mode, "casual");
  assert.equal(parseModeCommand("business mode").mode, "business");
  assert.equal(parseModeCommand("/business").mode, "business");
  assert.equal(parseModeCommand("professional").mode, "business");
  assert.equal(parseModeCommand("networking").mode, "business");
});

test("guards", () => {
  assert.equal(parseModeCommand("what is business mode?").reason, "question-guard");
  assert.equal(parseModeCommand("do not use business mode").reason, "negation-guard");
  assert.equal(parseModeCommand("she said business mode").reason, "reported-speech-guard");
  assert.equal(parseModeCommand("business", { partial: true }).reason, "partial-transcript");
  assert.equal(parseModeCommand("I like casual clothes").matched, false);
  const low = parseModeCommand("business mode", { confidence: 0.4 });
  assert.equal(low.needsConfirmation, true);
  const first = parseModeCommand("casual mode", { now: 1000, lastCommandAt: 0 });
  assert.equal(first.matched, true);
  const dup = parseModeCommand("casual mode", { now: 1500, lastCommandAt: 1000 });
  assert.equal(dup.reason, "duplicate-debounce");
});

test("persist policy", () => {
  assert.equal(persistPolicy("guest"), "session-only");
  assert.equal(persistPolicy("user"), "user");
  assert.equal(persistPolicy("master"), "device");
});
