// Verified reviews for GiveGigs — prototype, in-memory, zero dependencies.
// Core rule: a review can ONLY exist against a completed engagement, and
// ONLY from one party about the other party. No engagement, no review.
// Anti-fake / anti-retaliation layers:
//   1. Party check + completed-status check + one review per party per engagement
//   2. Double-blind reveal: hidden until both parties submit or window expires
//   3. Velocity + duplicate-text + contact-info/profanity heuristics -> moderation hold
//   4. Bayesian aggregate so one 5-star (or one 1-star) cannot define a profile
// NO escrow, NO payments. "Completed" is whatever GiveGigs marks completed.

import { createHash, randomUUID } from "node:crypto";

export const REVIEW_CONFIG = Object.freeze({
  windowDays: 60,          // review must be submitted within this of completion
  editWindowHours: 48,     // author may edit until reveal or this, whichever first
  minText: 10,
  maxText: 2000,
  velocityPer24h: 5,       // > this many reviews by one author in 24h -> hold
  bayesianPrior: 3.8,      // prior mean rating
  bayesianWeight: 5,       // prior weight (pseudo-reviews)
});

const CONTACT_RE = /(\b[\w.+-]+@[\w-]+\.[\w.]+\b)|(\bhttps?:\/\/\S+)|(\b\+?\d[\d\s().-]{7,}\d\b)/;
const PROFANITY = ["fuck", "shit", "bitch", "asshole", "scammer", "fraudster"];

export class ReviewError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, msg) => { throw new ReviewError(code, msg); };
const DAY = 86_400_000;

export class ReviewService {
  /** @param {{now?: () => number, config?: object}} opts injectable clock for tests */
  constructor({ now = () => Date.now(), config = {} } = {}) {
    this.now = now;
    this.cfg = { ...REVIEW_CONFIG, ...config };
    this.engagements = new Map(); // id -> engagement
    this.reviews = new Map();     // id -> review
    this.audit = [];              // append-only audit log
  }

  #log(action, detail) { this.audit.push({ at: this.now(), action, ...detail }); }

  /** Register a gig/job engagement. In production this is read from the DB,
   *  never trusted from the client. status: in_progress|completed|cancelled */
  registerEngagement({ id, kind = "gig", clientId, workerId, status, completedAt = null }) {
    if (!id || !clientId || !workerId) fail("INVALID_ENGAGEMENT", "id, clientId, workerId required");
    if (clientId === workerId) fail("SELF_ENGAGEMENT", "client and worker must differ");
    if (!["in_progress", "completed", "cancelled"].includes(status)) fail("INVALID_STATUS", status);
    if (status === "completed" && !completedAt) completedAt = this.now();
    const e = { id, kind, clientId, workerId, status, completedAt };
    this.engagements.set(id, e);
    return e;
  }

  completeEngagement(id) {
    const e = this.engagements.get(id);
    if (!e) fail("ENGAGEMENT_NOT_FOUND", id);
    e.status = "completed"; e.completedAt = this.now();
    this.#log("engagement.completed", { engagementId: id });
    return e;
  }

  #screen(text, authorId) {
    // Returns list of hold reasons (empty = clean). Heuristics only ever
    // HOLD for human moderation; they never silently delete.
    const reasons = [];
    const lower = text.toLowerCase();
    if (CONTACT_RE.test(text)) reasons.push("contact_info");
    if (PROFANITY.some((w) => lower.includes(w))) reasons.push("profanity");
    const since = this.now() - DAY;
    const recent = [...this.reviews.values()].filter((r) => r.authorId === authorId && r.createdAt >= since);
    if (recent.length >= this.cfg.velocityPer24h) reasons.push("velocity");
    const hash = createHash("sha256").update(lower.replace(/\s+/g, " ").trim()).digest("hex");
    const dup = [...this.reviews.values()].some((r) => r.textHash === hash && r.authorId !== authorId);
    if (dup) reasons.push("duplicate_text");
    return { reasons, hash };
  }

  createReview({ engagementId, authorId, rating, text = "", tags = [] }) {
    const e = this.engagements.get(engagementId);
    if (!e) fail("ENGAGEMENT_NOT_FOUND", engagementId);
    if (e.status !== "completed") fail("NOT_COMPLETED", `engagement is ${e.status}; reviews require completion`);
    if (authorId !== e.clientId && authorId !== e.workerId)
      fail("NOT_A_PARTY", "only the client or worker on this engagement may review it");
    const subjectId = authorId === e.clientId ? e.workerId : e.clientId;
    if (this.now() > e.completedAt + this.cfg.windowDays * DAY)
      fail("WINDOW_EXPIRED", `review window is ${this.cfg.windowDays} days after completion`);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      fail("INVALID_RATING", "rating must be an integer 1-5");
    text = String(text).trim();
    if (text.length < this.cfg.minText || text.length > this.cfg.maxText)
      fail("INVALID_TEXT", `text must be ${this.cfg.minText}-${this.cfg.maxText} chars`);
    const dupe = [...this.reviews.values()].some(
      (r) => r.engagementId === engagementId && r.authorId === authorId && r.status !== "removed");
    if (dupe) fail("DUPLICATE_REVIEW", "one review per party per engagement; edit instead");

    const { reasons, hash } = this.#screen(text, authorId);
    const review = {
      id: randomUUID(), engagementId, kind: e.kind, authorId, subjectId,
      rating, text, tags: [...new Set(tags)].slice(0, 8), textHash: hash,
      status: reasons.length ? "held" : "published", // held = moderation queue
      holdReasons: reasons, flags: [], createdAt: this.now(), editedAt: null,
    };
    this.reviews.set(review.id, review);
    this.#log("review.created", { reviewId: review.id, engagementId, authorId, status: review.status, reasons });
    return this.#present(review);
  }

  /** Double-blind: a review is visible only when BOTH parties have submitted
   *  for that engagement, or the review window has expired. Held/removed
   *  reviews are never publicly visible. */
  #revealed(r) {
    const e = this.engagements.get(r.engagementId);
    const both = [...this.reviews.values()].some(
      (o) => o.engagementId === r.engagementId && o.authorId !== r.authorId && o.status !== "removed");
    return both || this.now() > e.completedAt + this.cfg.windowDays * DAY;
  }

  #present(r) {
    const revealed = r.status === "published" && this.#revealed(r);
    return { ...r, revealed, verified: true,
             verification: "completed-engagement-party" };
  }

  editReview(reviewId, authorId, { rating, text }) {
    const r = this.reviews.get(reviewId);
    if (!r) fail("REVIEW_NOT_FOUND", reviewId);
    if (r.authorId !== authorId) fail("NOT_AUTHOR", "only the author may edit");
    if (this.#revealed(r)) fail("ALREADY_REVEALED", "revealed reviews are immutable");
    if (this.now() > r.createdAt + this.cfg.editWindowHours * 3_600_000)
      fail("EDIT_WINDOW_EXPIRED", `${this.cfg.editWindowHours}h edit window passed`);
    if (rating !== undefined) {
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail("INVALID_RATING", "1-5");
      r.rating = rating;
    }
    if (text !== undefined) {
      text = String(text).trim();
      if (text.length < this.cfg.minText || text.length > this.cfg.maxText) fail("INVALID_TEXT", "length");
      const { reasons, hash } = this.#screen(text, authorId);
      r.text = text; r.textHash = hash;
      r.holdReasons = reasons; r.status = reasons.length ? "held" : "published";
    }
    r.editedAt = this.now();
    this.#log("review.edited", { reviewId, authorId });
    return this.#present(r);
  }

  flagReview(reviewId, reporterId, reason) {
    const r = this.reviews.get(reviewId);
    if (!r) fail("REVIEW_NOT_FOUND", reviewId);
    if (r.authorId === reporterId) fail("SELF_FLAG", "author cannot flag own review");
    r.flags.push({ reporterId, reason: String(reason || "unspecified").slice(0, 200), at: this.now() });
    if (r.status === "published" && r.flags.length >= 2) { // 2 independent flags -> hold
      r.status = "held"; r.holdReasons = [...new Set([...r.holdReasons, "flagged"])];
    }
    this.#log("review.flagged", { reviewId, reporterId, flagCount: r.flags.length });
    return this.#present(r);
  }

  moderationQueue() {
    return [...this.reviews.values()].filter((r) => r.status === "held")
      .map((r) => this.#present(r));
  }

  /** action: approve | remove. Moderator identity is recorded in audit. */
  moderate(reviewId, moderatorId, action) {
    const r = this.reviews.get(reviewId);
    if (!r) fail("REVIEW_NOT_FOUND", reviewId);
    if (!["approve", "remove"].includes(action)) fail("INVALID_ACTION", action);
    r.status = action === "approve" ? "published" : "removed";
    if (action === "approve") { r.holdReasons = []; r.flags = []; }
    this.#log("review.moderated", { reviewId, moderatorId, decision: action });
    return this.#present(r);
  }

  /** Public profile view: only published + revealed reviews count. */
  publicReviewsFor(subjectId) {
    return [...this.reviews.values()]
      .filter((r) => r.subjectId === subjectId && r.status === "published" && this.#revealed(r))
      .sort((a, b) => b.createdAt - a.createdAt).map((r) => this.#present(r));
  }

  aggregate(subjectId) {
    const rs = this.publicReviewsFor(subjectId);
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const r of rs) { distribution[r.rating]++; sum += r.rating; }
    const { bayesianPrior: p, bayesianWeight: w } = this.cfg;
    return {
      subjectId, count: rs.length, distribution,
      average: rs.length ? +(sum / rs.length).toFixed(2) : null,
      // Bayesian-smoothed score used for ranking/matching: shrinks toward
      // the prior until enough verified reviews exist.
      score: +(((p * w + sum) / (w + rs.length))).toFixed(3),
      verifiedOnly: true,
    };
  }
}
