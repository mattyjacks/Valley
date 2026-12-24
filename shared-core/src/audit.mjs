const SECRET_KEYS = /pass(word|code)?|pin|token|secret|keystore|private[_-]?key|authorization|cookie|api[_-]?key/i;

export function redact(value) {
  if (value == null) return value;
  if (typeof value === "string") {
    return value
      .replace(/(bearer\s+)[a-z0-9._\-]+/gi, "$1[redacted]")
      .replace(/\b\d{4,8}\b/g, (m) => (m.length >= 4 ? "[digits]" : m));
  }
  if (Array.isArray(value)) return value.map(redact);
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SECRET_KEYS.test(k) ? "[redacted]" : redact(v);
    }
    return out;
  }
  return value;
}

export function auditEvent(kind, detail = {}) {
  return {
    at: new Date().toISOString(),
    kind,
    detail: redact(detail),
  };
}

export function createAuditLog(limit = 200) {
  const events = [];
  return {
    record(kind, detail) {
      const event = auditEvent(kind, detail);
      events.push(event);
      if (events.length > limit) events.shift();
      return event;
    },
    list() {
      return events.slice();
    },
    clear() {
      events.length = 0;
    },
  };
}
