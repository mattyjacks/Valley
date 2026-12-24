import test from "node:test";
import assert from "node:assert/strict";
import { TEXT_ANIMATIONS, animationCount, createShuffleBag, cssForRegistry } from "../src/text-animations.mjs";

test("exactly 120 named text animations", () => {
  assert.equal(animationCount(), 120);
  assert.equal(TEXT_ANIMATIONS.length, 120);
  assert.equal(new Set(TEXT_ANIMATIONS.map((a) => a.id)).size, 120);
  assert.equal(new Set(TEXT_ANIMATIONS.map((a) => a.name)).size, 120);
});

test("shuffle bag does not repeat until exhausted", () => {
  const bag = createShuffleBag(3);
  const seen = new Set();
  for (let i = 0; i < 120; i++) seen.add(bag.next({ mode: "casual" }).id);
  assert.equal(seen.size, 120);
});

test("css registry covers every class and reduced motion", () => {
  const css = cssForRegistry();
  for (const a of TEXT_ANIMATIONS) assert.ok(css.includes(a.cssClass), a.cssClass);
  assert.ok(css.includes("prefers-reduced-motion"));
});
