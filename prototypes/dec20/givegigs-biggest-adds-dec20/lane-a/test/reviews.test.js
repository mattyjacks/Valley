import { test } from "node:test";
import assert from "node:assert/strict";
import { ReviewService } from "../src/reviews.js";

const DAY = 86_400_000;
function svc(start = 1_700_000_000_000) {
  let t = start;
  const s = new ReviewService({ now: () => t });
  return { s, advance: (ms) => { t += ms; } };
}
function completed(s, id = "e1", clientId = "client1", workerId = "worker1") {
  s.registerEngagement({ id, clientId, workerId, status: "completed" });
  return id;
}
const good = { rating: 5, text: "Delivered early, communication was excellent throughout." };

test("happy path: party reviews completed engagement, verified flag set", () => {
  const { s } = svc(); completed(s);
  const r = s.createReview({ engagementId: "e1", authorId: "client1", ...good });
  assert.equal(r.subjectId, "worker1");
  assert.equal(r.verified, true);
  assert.equal(r.status, "published");
});

test("non-party cannot review (anti-fake core)", () => {
  const { s } = svc(); completed(s);
  assert.throws(() => s.createReview({ engagementId: "e1", authorId: "stranger", ...good }),
    (e) => e.code === "NOT_A_PARTY");
});

test("in-progress and cancelled engagements cannot be reviewed", () => {
  const { s } = svc();
  s.registerEngagement({ id: "a", clientId: "c", workerId: "w", status: "in_progress" });
  s.registerEngagement({ id: "b", clientId: "c", workerId: "w", status: "cancelled" });
  for (const id of ["a", "b"])
    assert.throws(() => s.createReview({ engagementId: id, authorId: "c", ...good }),
      (e) => e.code === "NOT_COMPLETED");
});

test("unknown engagement rejected; self-engagement rejected", () => {
  const { s } = svc();
  assert.throws(() => s.createReview({ engagementId: "nope", authorId: "c", ...good }),
    (e) => e.code === "ENGAGEMENT_NOT_FOUND");
  assert.throws(() => s.registerEngagement({ id: "x", clientId: "c", workerId: "c", status: "completed" }),
    (e) => e.code === "SELF_ENGAGEMENT");
});

test("one review per party per engagement; other party still can", () => {
  const { s } = svc(); completed(s);
  s.createReview({ engagementId: "e1", authorId: "client1", ...good });
  assert.throws(() => s.createReview({ engagementId: "e1", authorId: "client1", ...good }),
    (e) => e.code === "DUPLICATE_REVIEW");
  const r2 = s.createReview({ engagementId: "e1", authorId: "worker1", rating: 4, text: "Clear brief, paid promptly, would work again." });
  assert.equal(r2.subjectId, "client1");
});

test("rating and text validation", () => {
  const { s } = svc(); completed(s);
  for (const rating of [0, 6, 3.5, "5"])
    assert.throws(() => s.createReview({ engagementId: "e1", authorId: "client1", rating, text: good.text }),
      (e) => e.code === "INVALID_RATING");
  assert.throws(() => s.createReview({ engagementId: "e1", authorId: "client1", rating: 5, text: "ok" }),
    (e) => e.code === "INVALID_TEXT");
});

test("review window expires 60 days after completion", () => {
  const { s, advance } = svc(); completed(s);
  advance(61 * DAY);
  assert.throws(() => s.createReview({ engagementId: "e1", authorId: "client1", ...good }),
    (e) => e.code === "WINDOW_EXPIRED");
});

test("double-blind: hidden until both submit, then both revealed", () => {
  const { s } = svc(); completed(s);
  const r1 = s.createReview({ engagementId: "e1", authorId: "client1", ...good });
  assert.equal(r1.revealed, false);
  assert.equal(s.publicReviewsFor("worker1").length, 0);
  assert.equal(s.aggregate("worker1").count, 0);
  s.createReview({ engagementId: "e1", authorId: "worker1", rating: 5, text: "Great client, clear scope and fast feedback." });
  assert.equal(s.publicReviewsFor("worker1").length, 1);
  assert.equal(s.publicReviewsFor("client1").length, 1);
});

test("double-blind: single review reveals after window expiry", () => {
  const { s, advance } = svc(); completed(s);
  s.createReview({ engagementId: "e1", authorId: "client1", ...good });
  advance(61 * DAY);
  assert.equal(s.publicReviewsFor("worker1").length, 1);
});

test("contact info / profanity -> moderation hold, not public", () => {
  const { s } = svc(); completed(s);
  const r = s.createReview({ engagementId: "e1", authorId: "client1", rating: 1,
    text: "Terrible, email me at x@y.com to hear more about it." });
  assert.equal(r.status, "held");
  assert.ok(r.holdReasons.includes("contact_info"));
  assert.equal(s.moderationQueue().length, 1);
  s.createReview({ engagementId: "e1", authorId: "worker1", rating: 5, text: "Client was fine to work with overall." });
  assert.equal(s.publicReviewsFor("worker1").length, 0); // held stays hidden even after reveal
});

test("moderator approve publishes; remove deletes from public + aggregate", () => {
  const { s } = svc(); completed(s);
  const r = s.createReview({ engagementId: "e1", authorId: "client1", rating: 2,
    text: "This shit was late and sloppy, honestly disappointing." });
  assert.equal(r.status, "held");
  s.moderate(r.id, "mod1", "approve");
  s.createReview({ engagementId: "e1", authorId: "worker1", rating: 5, text: "Client was fine to work with overall." });
  assert.equal(s.publicReviewsFor("worker1").length, 1);
  s.moderate(r.id, "mod1", "remove");
  assert.equal(s.publicReviewsFor("worker1").length, 0);
  assert.ok(s.audit.some((a) => a.action === "review.moderated" && a.moderatorId === "mod1"));
});

test("duplicate text from a different author -> hold (review-ring signal)", () => {
  const { s } = svc();
  completed(s, "e1", "c1", "w1"); completed(s, "e2", "c2", "w1");
  s.createReview({ engagementId: "e1", authorId: "c1", ...good });
  const r = s.createReview({ engagementId: "e2", authorId: "c2", ...good });
  assert.equal(r.status, "held");
  assert.ok(r.holdReasons.includes("duplicate_text"));
});

test("velocity: 6th review in 24h is held", () => {
  const { s } = svc();
  for (let i = 0; i < 6; i++) {
    completed(s, `e${i}`, "c1", `w${i}`);
    const r = s.createReview({ engagementId: `e${i}`, authorId: "c1", rating: 5,
      text: `Solid work on project number ${i}, delivered as promised.` });
    assert.equal(r.status, i < 5 ? "published" : "held", `review ${i}`);
  }
});

test("flags: 2 independent flags hold a published review; self-flag rejected", () => {
  const { s } = svc(); completed(s);
  const r = s.createReview({ engagementId: "e1", authorId: "client1", ...good });
  assert.throws(() => s.flagReview(r.id, "client1", "mine"), (e) => e.code === "SELF_FLAG");
  s.flagReview(r.id, "worker1", "unfair");
  assert.equal(s.moderationQueue().length, 0);
  s.flagReview(r.id, "bystander", "looks fake");
  assert.equal(s.moderationQueue().length, 1);
});

test("edit allowed before reveal within 48h, blocked after reveal / by non-author", () => {
  const { s, advance } = svc(); completed(s);
  const r = s.createReview({ engagementId: "e1", authorId: "client1", ...good });
  const edited = s.editReview(r.id, "client1", { rating: 4 });
  assert.equal(edited.rating, 4);
  assert.throws(() => s.editReview(r.id, "worker1", { rating: 1 }), (e) => e.code === "NOT_AUTHOR");
  s.createReview({ engagementId: "e1", authorId: "worker1", rating: 5, text: "Great client, clear scope and fast feedback." });
  assert.throws(() => s.editReview(r.id, "client1", { rating: 1 }), (e) => e.code === "ALREADY_REVEALED");
  advance(49 * 3_600_000);
});

test("bayesian aggregate: one 5-star does not equal a proven 5.0", () => {
  const { s } = svc();
  completed(s, "e1", "c1", "newbie");
  s.createReview({ engagementId: "e1", authorId: "c1", ...good });
  s.createReview({ engagementId: "e1", authorId: "newbie",
    rating: 5, text: "Great client, clear scope and fast feedback." });
  const agg = s.aggregate("newbie");
  assert.equal(agg.count, 1); assert.equal(agg.average, 5);
  assert.ok(agg.score < 4.2 && agg.score > 3.8, `score ${agg.score}`);
  assert.equal(agg.distribution[5], 1);
  const none = s.aggregate("nobody");
  assert.equal(none.count, 0); assert.equal(none.average, null); assert.equal(none.score, 3.8);
});
