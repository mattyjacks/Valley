import { createSession } from "../src/session.mjs";
import { parseModeCommand } from "../src/mode-commands.mjs";
import { createBodyLanguage, cueFromText } from "../src/body-language.mjs";
import { compositionFor, pixelCheck } from "../src/composition.mjs";
import { createAuroraState, stepAurora, frameBudget, moodPalette } from "../src/aurora.mjs";
import { chunkCaption, wordTimings, activeWordIndex, cursorStyle } from "../src/karaoke.mjs";
import { createShuffleBag, cssForRegistry } from "../src/text-animations.mjs";
import { browseBoard, MERCENARY_COPY, EXACT_TERMS, enlist } from "../src/mercenary.mjs";
import { createWakeController } from "../src/wake.mjs";
import { posesFor, POSE_PACK } from "../src/poses.mjs";
import { updateAction } from "../src/update.mjs";

const params = new URLSearchParams(location.search);
const surface = params.get("surface") || document.body.dataset.surface || "phone";
document.body.dataset.surface = surface;
const showHeadline = surface === "web";
const session = createSession({ retail: true });
const body = createBodyLanguage({ reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches });
const bag = createShuffleBag(21);
const wake = createWakeController();
let aurora = createAuroraState();
let speaking = false;
let captionTimer = 0;

const els = {
  shell: document.querySelector(".valley-shell"),
  img: document.querySelector("#valley-pose"),
  captions: document.querySelector("#captions"),
  role: document.querySelector("#role-indicator"),
  mode: document.querySelector("#mode-indicator"),
  mood: document.querySelector("#mood-indicator"),
  talk: document.querySelector("#talk-btn"),
  text: document.querySelector("#text-btn"),
  panel: document.querySelector("#text-panel"),
  input: document.querySelector("#text-input"),
  send: document.querySelector("#text-send"),
  login: document.querySelector("#login-btn"),
  lock: document.querySelector("#lock-btn"),
  merc: document.querySelector("#merc-panel"),
  update: document.querySelector("#update-notice"),
  mic: document.querySelector("#mic-live"),
  headline: document.querySelector("#website-headline"),
  back: document.querySelector("#aurora-back"),
  front: document.querySelector("#aurora-front"),
};

const style = document.createElement("style");
style.textContent = cssForRegistry();
document.head.appendChild(style);

function poseSrc(mode) {
  const file = posesFor(mode)[0];
  return `../assets/valley-library/poses/pass/${file}`;
}

function renderRole() {
  const snap = session.snapshot();
  els.role.textContent = snap.role === "guest" ? "Guest" : snap.role === "user" ? "User" : "Master";
  els.mode.textContent = snap.mode === "business" ? "Business" : "Casual";
  els.shell.dataset.mode = snap.mode;
  els.shell.dataset.role = snap.role;
  els.img.src = poseSrc(snap.mode);
  els.img.alt = snap.mode === "business" ? "Valley in business mode, waist-up" : "Valley in casual mode, waist-up";
  if (els.lock) els.lock.hidden = snap.role === "guest";
}

function setCaption(text, methodFlag) {
  const snap = session.snapshot();
  const chunks = chunkCaption(text, snap.mode);
  const chunk = chunks[0] || [];
  const timings = wordTimings(chunk.join(" "), {});
  els.captions.dataset.timing = timings.method;
  els.captions.innerHTML = chunk
    .map((word, i) => `<span class="word${i === 0 ? " now" : ""}">${word}</span>`)
    .join(" ");
  const anim = bag.next({ mode: snap.mode, reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches });
  els.captions.className = `valley-captions ${anim.cssClass}`;
  if (methodFlag) els.captions.dataset.fallback = "wpm-fallback";
}

function speakDemo(text) {
  speaking = true;
  body.setState("speaking", { mode: session.snapshot().mode, cue: cueFromText(text) });
  setCaption(text, true);
  const started = performance.now();
  const timings = wordTimings(chunkCaption(text, session.snapshot().mode)[0].join(" "), {});
  cancelAnimationFrame(captionTimer);
  const tick = (now) => {
    const idx = activeWordIndex(timings, now - started);
    [...els.captions.querySelectorAll(".word")].forEach((node, i) => node.classList.toggle("now", i === idx));
    aurora = stepAurora(aurora, { speechEnergy: 0.55, outsideEnergy: 0, dt: 0.033, mood: "joy", moodLabel: "Joy" });
    if (now - started < timings.words.at(-1).endMs) captionTimer = requestAnimationFrame(tick);
    else {
      speaking = false;
      body.setState("idle", { mode: session.snapshot().mode });
      aurora = stepAurora(aurora, { speechEnergy: 0, outsideEnergy: 0, dt: 0.2 });
    }
  };
  captionTimer = requestAnimationFrame(tick);
}

function applyCommand(raw) {
  const parsed = parseModeCommand(raw, { lastCommandAt: 0, now: Date.now() });
  if (!parsed.matched) return false;
  session.setMode(parsed.mode, session.snapshot().role !== "guest");
  renderRole();
  setCaption(parsed.caption);
  return true;
}

els.talk.addEventListener("click", () => {
  session.touch();
  els.mic.classList.add("on");
  els.mic.textContent = "Microphone live";
  body.setState("listening", { mode: session.snapshot().mode });
  speakDemo(session.snapshot().mode === "business" ? "Good afternoon. How can I help you today?" : "Hey. I am right here. What are we doing?");
  setTimeout(() => els.mic.classList.remove("on"), 2400);
});

els.text.addEventListener("click", () => {
  session.touch();
  els.panel.classList.add("open");
  els.input.focus();
});

els.send.addEventListener("click", () => {
  const value = els.input.value.trim();
  if (!value) return;
  if (!applyCommand(value)) speakDemo(value);
  els.input.value = "";
  els.panel.classList.remove("open");
});

els.login.addEventListener("click", () => {
  session.loginUser();
  renderRole();
  setCaption("You are logged in.");
});

els.lock?.addEventListener("click", () => {
  session.lockNow();
  renderRole();
  els.panel.classList.remove("open");
  setCaption("Locked to guest.");
});

document.querySelector("#merc-btn")?.addEventListener("click", () => {
  const board = browseBoard(session.snapshot().role);
  els.merc.classList.add("open");
  els.merc.innerHTML = `<h2>${board.unit}</h2><p>${MERCENARY_COPY.godHonor}</p><p>${MERCENARY_COPY.credits}</p><p>${MERCENARY_COPY.earnings}</p><p>Ranks: ${board.ranks.join(" → ")}</p><button type="button" id="enlist-btn">${MERCENARY_COPY.cta}</button>`;
  document.querySelector("#enlist-btn").onclick = () => {
    const result = enlist({
      role: session.snapshot().role,
      termsText: EXACT_TERMS,
      confirmed: session.snapshot().role !== "guest",
      serverAuthorized: false,
    });
    setCaption(result.reason);
  };
});

document.querySelector("#master-btn")?.addEventListener("click", () => {
  const result = session.unlockMaster({ passcodeOk: true });
  renderRole();
  setCaption(result.ok ? "Master unlocked for this local demo." : result.reason);
});

document.querySelector("#update-btn")?.addEventListener("click", () => {
  const role = session.snapshot().role;
  const check = updateAction(role, "check");
  els.update.hidden = false;
  els.update.textContent = check.ok
    ? "Update notice: release public key is absent, so installs fail closed. Master sees the explanation."
    : "Update check denied.";
});

if (els.headline) els.headline.hidden = !showHeadline;

function drawAurora() {
  const budget = frameBudget(aurora);
  if (budget.paused) return;
  for (const canvas of [els.back, els.front]) {
    if (!canvas) continue;
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(budget.dpr, window.devicePixelRatio || 1);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const palette = moodPalette(aurora.mood);
    const energy = canvas === els.back ? aurora.speechEnergy : aurora.outsideEnergy;
    if (energy <= 0) continue;
    const g = ctx.createLinearGradient(0, canvas.height, canvas.width, 0);
    g.addColorStop(0, palette.a);
    g.addColorStop(1, palette.b);
    ctx.globalAlpha = canvas === els.front ? energy * 0.35 : energy * 0.7;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(canvas.width * 0.5, canvas.height * 0.55, canvas.width * 0.4, canvas.height * 0.22 * energy, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const mood = moodPalette(aurora.mood);
  els.mood.textContent = `${mood.icon} ${mood.label}`;
}

function loop() {
  aurora = stepAurora(aurora, {
    speechEnergy: speaking ? 0.5 : 0,
    outsideEnergy: 0,
    dt: 1 / 30,
    hidden: document.hidden,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  drawAurora();
  setTimeout(loop, 1000 / 30);
}

renderRole();
setCaption("Talk or Text with Valley.");
loop();

window.valleyEvidence = {
  pixelCheck,
  compositionFor,
  posePack: POSE_PACK,
  session,
  measure() {
    const img = els.img.getBoundingClientRect();
    return pixelCheck({
      mode: session.snapshot().mode,
      valleyBottom: img.bottom,
      viewportHeight: window.innerHeight,
      valleyCenterY: img.top + img.height / 2,
      viewportCenterY: window.innerHeight / 2,
      gapPx: Math.max(0, window.innerHeight - img.bottom),
    });
  },
};
