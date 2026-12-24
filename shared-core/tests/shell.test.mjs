import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("simple shell has Talk and Text, actual logo, no New pose, no phone headline", () => {
  const html = fs.readFileSync(path.join(root, "shells/simple-shell.html"), "utf8");
  assert.match(html, /aria-label="Talk with Valley"/);
  assert.match(html, /aria-label="Text with Valley"/);
  assert.match(html, /\bTalk\b/);
  assert.match(html, /\bText\b/);
  assert.match(html, /desktop\/icon\.png/);
  assert.doesNotMatch(html, /New pose/i);
  assert.match(html, /website-headline" hidden/);
});

test("shared core files exist", () => {
  for (const file of [
    "roles.mjs", "session.mjs", "mode-commands.mjs", "body-language.mjs", "beat.mjs",
    "aurora.mjs", "karaoke.mjs", "text-animations.mjs", "mercenary.mjs", "update.mjs",
  ]) {
    assert.equal(fs.existsSync(path.join(root, "shared-core/src", file)), true, file);
  }
});
