// Instant matching for GiveGigs — prototype, in-memory, zero dependencies.
// Adapted from workspace/autonomous-money-dec18/bench-engine/03-matching-engine.md
// (hard gates first, then weighted score) and made explainable + queueable.
// Every score ships its per-factor breakdown: no black-box ranking.
// NO escrow, NO payments: an "offer" is an invitation, acceptance starts a
// conversation/engagement through existing GiveGigs flows.

export const WEIGHTS = Object.freeze({
  skill: 35, location: 15, rate: 20, availability: 20, reputation: 10,
}); // sums to 100

export class MatchError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, msg) => { throw new MatchError(code, msg); };
const norm = (s) => String(s).trim().toLowerCase();
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function haversineKm(a, b) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * worker: { id, skills:[], rateHourly, location:{lat,lng,country}|null,
 *           remote:bool, hoursPerWeek, availableFrom (epoch ms),
 *           timezoneOffsetHrs, ratingScore (bayesian 1-5), completedJobs,
 *           emailVerified, blockedClientIds:[] }
 * gig:    { id, clientId, requiredSkills:[], niceSkills:[], maxRateHourly,
 *           location:{lat,lng,country}|null, remote:bool, maxDistanceKm,
 *           hoursPerWeek, startBy (epoch ms), timezoneOffsetHrs,
 *           minTimezoneOverlapHrs }
 * Returns { eligible, gateFailures:[], score, breakdown:{factor:{score,max,reason}} }
 */
export function scoreWorker(worker, gig, { now = Date.now() } = {}) {
  const gates = [];
  const wSkills = new Set((worker.skills || []).map(norm));
  const required = (gig.requiredSkills || []).map(norm);
  const matchedRequired = required.filter((s) => wSkills.has(s));

  // ---- Hard gates (fail = excluded, with reason, regardless of score) ----
  if (required.length && matchedRequired.length === 0)
    gates.push("no required skill matched");
  if (gig.maxRateHourly != null && worker.rateHourly > gig.maxRateHourly)
    gates.push(`rate ${worker.rateHourly} exceeds max ${gig.maxRateHourly}`);
  if (!gig.remote && !worker.remote) {
    if (!gig.location || !worker.location) gates.push("onsite gig but location unknown");
    else if (haversineKm(worker.location, gig.location) > (gig.maxDistanceKm ?? 50))
      gates.push("outside max distance for onsite gig");
  }
  if (gig.hoursPerWeek && worker.hoursPerWeek < gig.hoursPerWeek)
    gates.push(`only ${worker.hoursPerWeek}h/week available, needs ${gig.hoursPerWeek}`);
  if (gig.startBy && worker.availableFrom > gig.startBy)
    gates.push("not available by start date");
  if ((worker.blockedClientIds || []).includes(gig.clientId))
    gates.push("worker blocked this client");
  if (worker.emailVerified === false)
    gates.push("email not verified");

  // ---- Weighted, explainable score ----
  const b = {};
  const nice = (gig.niceSkills || []).map(norm);
  const matchedNice = nice.filter((s) => wSkills.has(s));
  const skillFrac = required.length
    ? 0.8 * (matchedRequired.length / required.length) +
      0.2 * (nice.length ? matchedNice.length / nice.length : 1)
    : 0.5;
  b.skill = { score: +(WEIGHTS.skill * skillFrac).toFixed(2), max: WEIGHTS.skill,
    reason: `matched ${matchedRequired.length}/${required.length} required` +
      (nice.length ? `, ${matchedNice.length}/${nice.length} nice-to-have` : "") +
      (matchedRequired.length ? `: ${matchedRequired.join(", ")}` : "") };

  let locFrac, locReason;
  if (gig.remote && worker.remote) { locFrac = 1; locReason = "both remote"; }
  else if (gig.remote || worker.remote) { locFrac = 0.8; locReason = "remote-compatible"; }
  else if (gig.location && worker.location) {
    const km = haversineKm(worker.location, gig.location);
    locFrac = clamp01(1 - km / (gig.maxDistanceKm ?? 50));
    locReason = `${km.toFixed(1)} km away`;
  } else { locFrac = 0.3; locReason = "location unknown"; }
  // Timezone overlap nudges location score for remote work.
  if (gig.timezoneOffsetHrs != null && worker.timezoneOffsetHrs != null) {
    const diff = Math.abs(gig.timezoneOffsetHrs - worker.timezoneOffsetHrs);
    const overlap = Math.max(0, 8 - diff);
    if (gig.minTimezoneOverlapHrs && overlap < gig.minTimezoneOverlapHrs)
      gates.push(`timezone overlap ${overlap}h < required ${gig.minTimezoneOverlapHrs}h`);
    locReason += `; ~${overlap}h timezone overlap`;
  }
  b.location = { score: +(WEIGHTS.location * locFrac).toFixed(2), max: WEIGHTS.location, reason: locReason };

  let rateFrac, rateReason;
  if (gig.maxRateHourly == null) { rateFrac = 0.6; rateReason = "no budget stated"; }
  else {
    // Cheaper within budget scores higher, but floor at 0.4 so a worker at
    // exactly budget is not punished to zero (avoids race-to-the-bottom).
    rateFrac = 0.4 + 0.6 * clamp01(1 - worker.rateHourly / gig.maxRateHourly);
    rateReason = `$${worker.rateHourly}/h vs $${gig.maxRateHourly}/h max`;
  }
  b.rate = { score: +(WEIGHTS.rate * rateFrac).toFixed(2), max: WEIGHTS.rate, reason: rateReason };

  let availFrac = 0.5, availReason = "availability partially known";
  if (gig.hoursPerWeek && worker.hoursPerWeek) {
    availFrac = clamp01(worker.hoursPerWeek / (gig.hoursPerWeek * 1.5));
    availReason = `${worker.hoursPerWeek}h/week for a ${gig.hoursPerWeek}h/week gig`;
  }
  if (worker.availableFrom <= now) { availFrac = clamp01(availFrac + 0.15); availReason += "; available now"; }
  b.availability = { score: +(WEIGHTS.availability * availFrac).toFixed(2), max: WEIGHTS.availability, reason: availReason };

  // Reputation: Bayesian review score (see reviews.js) + completed-job depth.
  // New workers get a small capped exploration boost so they are not buried
  // forever under incumbents; it never outweighs skill/rate/availability.
  const rating = worker.ratingScore ?? 3.8;
  let repFrac = clamp01((rating - 1) / 4) * 0.8 +
    clamp01(Math.log10(1 + (worker.completedJobs || 0)) / 2) * 0.2;
  let repReason = `verified rating ${rating}/5, ${worker.completedJobs || 0} completed`;
  if ((worker.completedJobs || 0) < 3) { repFrac = clamp01(repFrac + 0.1); repReason += "; new-worker boost"; }
  b.reputation = { score: +(WEIGHTS.reputation * repFrac).toFixed(2), max: WEIGHTS.reputation, reason: repReason };

  const score = +Object.values(b).reduce((s, f) => s + f.score, 0).toFixed(2);
  return { workerId: worker.id, eligible: gates.length === 0, gateFailures: gates, score, breakdown: b };
}

/** Rank all workers for a gig. Deterministic: score desc, then workerId asc. */
export function rankWorkers(workers, gig, opts = {}) {
  const scored = workers.map((w) => scoreWorker(w, gig, opts));
  return {
    gigId: gig.id,
    matches: scored.filter((s) => s.eligible)
      .sort((a, b2) => b2.score - a.score || String(a.workerId).localeCompare(String(b2.workerId))),
    excluded: scored.filter((s) => !s.eligible),
  };
}

/**
 * Offer queue: instant match = ranked list + cascading offers with TTL.
 * State per gig: queued -> offering -> accepted | exhausted | cancelled.
 * A worker never gets the same gig twice, and never more than
 * maxActiveOffers concurrent offers across gigs (anti-spam / fairness).
 */
export class MatchQueue {
  constructor({ now = () => Date.now(), offerTtlMs = 15 * 60_000,
                maxActiveOffersPerWorker = 3, batchSize = 1 } = {}) {
    this.now = now; this.offerTtlMs = offerTtlMs;
    this.maxActive = maxActiveOffersPerWorker; this.batchSize = batchSize;
    this.jobs = new Map();   // gigId -> job
    this.audit = [];
  }
  #log(action, detail) { this.audit.push({ at: this.now(), action, ...detail }); }

  enqueue(gig, workers) {
    if (this.jobs.has(gig.id)) fail("ALREADY_QUEUED", gig.id);
    const { matches, excluded } = rankWorkers(workers, gig, { now: this.now() });
    const job = { gigId: gig.id, clientId: gig.clientId, status: "queued",
      ranked: matches, excludedCount: excluded.length,
      offers: [], offeredTo: new Set(), acceptedBy: null, createdAt: this.now() };
    this.jobs.set(gig.id, job);
    this.#log("match.enqueued", { gigId: gig.id, candidates: matches.length, excluded: excluded.length });
    this.#advance(job);
    return this.#present(job);
  }

  #activeOffers(workerId) {
    let n = 0;
    for (const j of this.jobs.values())
      for (const o of j.offers) if (o.workerId === workerId && o.status === "offered") n++;
    return n;
  }

  #advance(job) {
    if (["accepted", "cancelled", "exhausted"].includes(job.status)) return;
    const live = job.offers.filter((o) => o.status === "offered").length;
    let slots = this.batchSize - live;
    for (const m of job.ranked) {
      if (slots <= 0) break;
      if (job.offeredTo.has(m.workerId)) continue;
      if (this.#activeOffers(m.workerId) >= this.maxActive) continue; // skip, try next
      job.offeredTo.add(m.workerId);
      job.offers.push({ workerId: m.workerId, score: m.score, breakdown: m.breakdown,
        status: "offered", offeredAt: this.now(), expiresAt: this.now() + this.offerTtlMs });
      slots--;
      this.#log("match.offered", { gigId: job.gigId, workerId: m.workerId, score: m.score });
    }
    const anyLive = job.offers.some((o) => o.status === "offered");
    const anyLeft = job.ranked.some((m) => !job.offeredTo.has(m.workerId));
    job.status = anyLive ? "offering" : anyLeft ? "queued" : "exhausted";
    if (job.status === "exhausted") this.#log("match.exhausted", { gigId: job.gigId });
  }

  #job(gigId) { const j = this.jobs.get(gigId); if (!j) fail("GIG_NOT_FOUND", gigId); return j; }
  #offer(job, workerId) {
    const o = job.offers.find((x) => x.workerId === workerId && x.status === "offered");
    if (!o) fail("NO_LIVE_OFFER", `${workerId} has no live offer for ${job.gigId}`);
    return o;
  }

  accept(gigId, workerId) {
    const job = this.#job(gigId); this.expireOffers();
    const o = this.#offer(job, workerId);
    o.status = "accepted"; o.respondedAt = this.now();
    job.status = "accepted"; job.acceptedBy = workerId;
    for (const other of job.offers)
      if (other.status === "offered") other.status = "withdrawn";
    this.#log("match.accepted", { gigId, workerId });
    return this.#present(job);
  }

  decline(gigId, workerId) {
    const job = this.#job(gigId); this.expireOffers();
    const o = this.#offer(job, workerId);
    o.status = "declined"; o.respondedAt = this.now();
    this.#log("match.declined", { gigId, workerId });
    this.#advance(job); // cascade instantly to next-ranked worker
    return this.#present(job);
  }

  /** Call on a timer in production (or lazily, as accept/decline do). */
  expireOffers() {
    let expired = 0;
    for (const job of this.jobs.values()) {
      if (job.status !== "offering") continue;
      let changed = false;
      for (const o of job.offers)
        if (o.status === "offered" && this.now() > o.expiresAt) {
          o.status = "expired"; expired++; changed = true;
          this.#log("match.expired", { gigId: job.gigId, workerId: o.workerId });
        }
      if (changed) this.#advance(job);
    }
    return expired;
  }

  cancel(gigId) {
    const job = this.#job(gigId);
    job.status = "cancelled";
    for (const o of job.offers) if (o.status === "offered") o.status = "withdrawn";
    this.#log("match.cancelled", { gigId });
    return this.#present(job);
  }

  status(gigId) { this.expireOffers(); return this.#present(this.#job(gigId)); }

  #present(job) {
    return { gigId: job.gigId, status: job.status, acceptedBy: job.acceptedBy,
      candidateCount: job.ranked.length, excludedCount: job.excludedCount,
      offers: job.offers.map(({ workerId, score, status, offeredAt, expiresAt, breakdown }) =>
        ({ workerId, score, status, offeredAt, expiresAt, breakdown })) };
  }
}
