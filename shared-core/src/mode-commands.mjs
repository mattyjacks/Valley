const BUSINESS_ALIASES = [
  "business mode",
  "business",
  "professional",
  "serious",
  "smart",
  "networking",
];
const CASUAL_ALIASES = ["casual mode", "casual"];

const COMMAND_RE =
  /^(?:please\s+)?(?:switch(?:\s+to)?|go(?:\s+to)?|enter|use|set)?\s*\/?(casual(?:\s+mode)?|business(?:\s+mode)?|professional|serious|smart|networking)\s*$/i;

function normalize(text) {
  return String(text || "")
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ");
}

export function parseModeCommand(input, options = {}) {
  const raw = String(input || "");
  const text = normalize(raw);
  const lower = text.toLowerCase();
  const confidence = options.confidence == null ? 1 : Number(options.confidence);
  const partial = options.partial === true;
  const last = options.lastCommandAt || 0;
  const now = options.now || Date.now();
  const debounceMs = options.debounceMs ?? 1200;

  if (!text) return { matched: false, reason: "empty" };
  if (partial) return { matched: false, reason: "partial-transcript" };
  if (/\b(not|don't|do not|never|stop)\b/i.test(text) && /\b(casual|business|professional|serious|smart|networking)\b/i.test(text)) {
    return { matched: false, reason: "negation-guard" };
  }
  if (/\?$/.test(raw.trim()) || /^(what|why|how|when|who|is|are|does|can|could|would)\b/i.test(text)) {
    return { matched: false, reason: "question-guard" };
  }
  if (/\b(said|says|told|asked|mentioned)\b/i.test(text)) {
    return { matched: false, reason: "reported-speech-guard" };
  }

  const slash = lower.match(/^\/(casual|business|professional|serious|smart|networking)$/);
  const command = slash || lower.match(COMMAND_RE);
  if (!command) return { matched: false, reason: "not-command-form" };

  const token = (slash ? slash[1] : command[1]).replace(/\s+mode$/, "");
  const mode = CASUAL_ALIASES.includes(token) || token === "casual" ? "casual" : "business";
  if (confidence < 0.72) {
    return { matched: true, mode, needsConfirmation: true, reason: "low-confidence" };
  }
  if (last > 0 && now - last < debounceMs) {
    return { matched: false, reason: "duplicate-debounce" };
  }
  return {
    matched: true,
    mode,
    needsConfirmation: false,
    spoken: mode === "business" ? "Business mode." : "Casual mode.",
    caption: mode === "business" ? "Business mode" : "Casual mode",
    aliases: mode === "business" ? BUSINESS_ALIASES : CASUAL_ALIASES,
  };
}

export function persistPolicy(role) {
  if (role === "guest") return "session-only";
  if (role === "user") return "user";
  if (role === "master") return "device";
  return "session-only";
}
