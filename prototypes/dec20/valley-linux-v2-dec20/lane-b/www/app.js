"use strict";
/* Valley kiosk UI. Works three ways:
   1. Served by valley_bridge.py on the stick (live launcher + persisted state)
   2. Bridge --demo on a desktop (simulated launches)
   3. file:// offline fallback (no bridge): launcher explains itself, state
      lives in localStorage, chat answers basics locally. Nothing here needs
      the network; the online Valley brain plugs into reply() later. */
const $ = (s) => document.querySelector(s);
const BACKGROUNDS = ["aurora", "sunset", "forest", "midnight", "plain"];
const OUTFITS = ["casual", "business"];
const APPS = ["browser", "files", "terminal", "settings"];
const DEFAULTS = { background: "aurora", outfit: "casual", largeText: false,
                   highContrast: false, reduceMotion: false, captions: true };
let state = { ...DEFAULTS };
let bridgeMode = null; // "live" | "demo" | null (file:// fallback)

async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `request failed (${res.status})`);
  return data;
}

function applyState(next) {
  state = { ...DEFAULTS, ...next };
  const root = document.documentElement;
  root.dataset.background = BACKGROUNDS.includes(state.background) ? state.background : "aurora";
  root.dataset.outfit = OUTFITS.includes(state.outfit) ? state.outfit : "casual";
  root.dataset.largeText = String(!!state.largeText);
  root.dataset.highContrast = String(!!state.highContrast);
  root.dataset.reduceMotion = String(!!state.reduceMotion);
  root.dataset.captions = String(state.captions !== false);
  const stage = $("#valley-stage");
  stage.dataset.outfit = root.dataset.outfit;
  stage.setAttribute("aria-label",
    `Valley, your AI assistant, in ${root.dataset.outfit} outfit`);
  $("#outfit-label").textContent =
    root.dataset.outfit === "business" ? "Business outfit" : "Casual outfit";
  const form = $("#settings-form");
  form.querySelectorAll("input[name=background]").forEach(
    (i) => { i.checked = i.value === root.dataset.background; });
  form.querySelectorAll("input[name=outfit]").forEach(
    (i) => { i.checked = i.value === root.dataset.outfit; });
  for (const key of ["largeText", "highContrast", "reduceMotion", "captions"]) {
    form.elements[key].checked = !!state[key];
  }
  document.dispatchEvent(new CustomEvent("valley:background",
    { detail: { background: root.dataset.background } }));
  document.dispatchEvent(new CustomEvent("valley:outfit",
    { detail: { outfit: root.dataset.outfit } }));
}

async function saveState(patch) {
  applyState({ ...state, ...patch });
  try { localStorage.setItem("valley-kiosk-state", JSON.stringify(state)); } catch (_) {}
  if (bridgeMode) {
    try { applyState((await api("/api/state", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch) })).state); }
    catch (e) { setLauncherStatus(`Settings kept on screen; save failed: ${e.message}`); }
  }
}

function setLauncherStatus(msg) { $("#launcher-status").textContent = msg; }
function setCaption(msg) { $("#caption").textContent = msg; }

async function launch(app) {
  if (app === "settings" && !bridgeMode) return openSettings();
  if (!bridgeMode) {
    return setLauncherStatus(
      "Offline fallback mode: apps open from the Valley stick session. " +
      "You are viewing the preview copy.");
  }
  setLauncherStatus(`Opening ${app}…`);
  try {
    const data = await api("/api/launch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app }) });
    if (data.action === "open-settings-ui") openSettings();
    setLauncherStatus(data.message || "Opened.");
    setCaption(data.message || "");
  } catch (e) { setLauncherStatus(e.message); }
}

function openSettings() {
  const dlg = $("#settings-dialog");
  if (!dlg.open) dlg.showModal();
}

function say(who, text) {
  const li = document.createElement("li");
  li.className = who;
  li.textContent = text; // textContent only: no HTML injection from chat
  $("#transcript").append(li);
  li.scrollIntoView({ block: "end" });
  if (who === "valley") setCaption(text);
}

/* Offline brain stub: honest about limits, useful for basics. The production
   build routes this to Valley Commander / the GiveGigs API when online. */
function reply(text) {
  const t = text.toLowerCase();
  if (/\b(hi|hello|hey)\b/.test(t)) return "Hi! I'm Valley. Pick an app on the right, or ask me for help.";
  if (t.includes("background")) {
    const next = BACKGROUNDS[(BACKGROUNDS.indexOf(state.background) + 1) % BACKGROUNDS.length];
    saveState({ background: next });
    return `Background switched to ${next}. Say "background" again to keep cycling, or use Settings.`;
  }
  if (t.includes("business") || t.includes("casual")) {
    const outfit = t.includes("business") ? "business" : "casual";
    saveState({ outfit });
    return `Done - ${outfit} outfit.`;
  }
  if (t.includes("help")) return "Try: \"background\", \"business outfit\", \"casual outfit\", or Alt+1 to Alt+4 for apps. Ctrl+Alt+F2 is the support console.";
  if (!navigator.onLine) return "I'm offline right now, so my full brain is out of reach - but apps, settings, backgrounds and outfits all still work.";
  return "Got it. (Preview build: my full chat brain connects in the production image.)";
}

async function init() {
  try {
    const saved = JSON.parse(localStorage.getItem("valley-kiosk-state") || "null");
    if (saved) applyState(saved); else applyState(DEFAULTS);
  } catch (_) { applyState(DEFAULTS); }

  document.querySelectorAll("[data-app]").forEach((btn) =>
    btn.addEventListener("click", () => launch(btn.dataset.app)));
  $("#settings-open").addEventListener("click", openSettings);
  $("#settings-form").addEventListener("change", (e) => {
    const { name, value, type, checked } = e.target;
    if (name) saveState({ [name]: type === "checkbox" ? checked : value });
  });
  $("#composer").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#composer-input");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    say("you", text);
    say("valley", reply(text));
  });
  document.addEventListener("keydown", (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (key >= "1" && key <= "4") { e.preventDefault(); launch(APPS[Number(key) - 1]); }
    if (key === "s") { e.preventDefault(); openSettings(); }
  });

  const net = $("#net-status");
  const updateNet = () => { net.textContent = navigator.onLine
    ? "Online" : "Offline - Valley basics still work"; };
  addEventListener("online", updateNet);
  addEventListener("offline", updateNet);
  updateNet();

  if (location.protocol.startsWith("http")) {
    try {
      const health = await api("/api/health");
      bridgeMode = health.mode;
      applyState((await api("/api/state")).state);
      const { apps } = await api("/api/apps");
      document.querySelectorAll("[data-app]").forEach((btn) => {
        const info = apps[btn.dataset.app];
        if (info && !info.available && !info.fallback) {
          btn.disabled = true;
          btn.title = `${info.label} is not installed on this image`;
        }
      });
      if (bridgeMode === "demo") setLauncherStatus("Demo mode: app launches are simulated.");
    } catch (_) {
      net.textContent = "Offline fallback - Valley basics still work";
    }
  }
  say("valley", "Hi, I'm Valley. Everything on this screen works offline; " +
    "connect to Wi-Fi in Settings when you want my full brain.");
}

/* Hooks for the production renderer / Valley Commander integration. */
window.ValleyKiosk = {
  setBackground: (background) => saveState({ background }),
  setOutfit: (outfit) => saveState({ outfit }),
  launch, openSettings,
  getState: () => ({ ...state }),
  BACKGROUNDS, OUTFITS, APPS,
};
document.addEventListener("DOMContentLoaded", init);
