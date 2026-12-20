import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreWorker, rankWorkers, MatchQueue, WEIGHTS, haversineKm } from "../src/matching.js";

const NOW = 1_700_000_000_000;
const worker = (over = {}) => ({
  id: "w1", skills: ["React", "Node.js", "CSS"], rateHourly: 25, remote: true,
  location: { lat: 42.99, lng: -71.45, country: "US" }, hoursPerWeek: 30,
  availableFrom: NOW - 1000, timezoneOffsetHrs: -5, ratingScore: 4.8,
  completedJobs: 40, emailVerified: true, blockedClientIds: [], ...over,
});
const gig = (over = {}) => ({
  id: "g1", clientId: "c1", requiredSkills: ["react", "node.js"], niceSkills: ["css"],
  maxRateHourly: 40, remote: true, hoursPerWeek: 20, startBy: NOW + 7 * 86_400_000,
  timezoneOffsetHrs: -5, ...over,
});

test("weights sum to 100 and breakdown is fully explainable", () => {
  assert.equal(Object.values(WEIGHTS).reduce((a, b) => a + b, 0), 100);
  const r = scoreWorker(worker(), gig(), { now: NOW });
  assert.equal(r.eligible, true);
  for (const f of Object.values(r.breakdown)) {
    assert.ok(f.reason.length > 0); assert.ok(f.score <= f.max);
  }
  const sum = Object.values(r.breakdown).reduce((s, f) => s + f.score, 0);
  assert.ok(Math.abs(sum - r.score) < 0.01);
  assert.ok(r.score > 80, `strong match scores high, got ${r.score}`);
});

test("skill matching is case-insensitive and partial credit is proportional", () => {
  const half = scoreWorker(worker({ skills: ["REACT"] }), gig({ niceSkills: [] }), { now: NOW });
  const full = scoreWorker(worker(), gig(), { now: NOW });
  assert.ok(half.breakdown.skill.score < full.breakdown.skill.score);
  assert.match(half.breakdown.skill.reason, /1\/2 required/);
});

test("hard gates exclude with reasons: no skill, over rate, unverified, blocked", () => {
  const cases = [
    worker({ skills: ["python"] }), worker({ rateHourly: 41 }),
    worker({ emailVerified: false }), worker({ blockedClientIds: ["c1"] }),
    worker({ hoursPerWeek: 5 }), worker({ availableFrom: NOW + 30 * 86_400_000 }),
  ];
  for (const w of cases) {
    const r = scoreWorker(w, gig(), { now: NOW });
    assert.equal(r.eligible, false, JSON.stringify(r.gateFailures));
    assert.ok(r.gateFailures.length >= 1);
  }
});

test("onsite distance gate + haversine sanity (Manchester NH to Boston ~75km)", () => {
  const km = haversineKm({ lat: 42.99, lng: -71.45 }, { lat: 42.36, lng: -71.06 });
  assert.ok(km > 60 && km < 90, `${km}`);
  const far = worker({ remote: false, location: { lat: 40.71, lng: -74.0 } }); // NYC
  const onsite = gig({ remote: false, location: { lat: 42.99, lng: -71.45 }, maxDistanceKm: 50 });
  assert.equal(scoreWorker(far, onsite, { now: NOW }).eligible, false);
  const near = worker({ remote: false });
  assert.equal(scoreWorker(near, onsite, { now: NOW }).eligible, true);
});

test("timezone overlap gate for remote gigs", () => {
  const r = scoreWorker(worker({ timezoneOffsetHrs: 9 }),
    gig({ minTimezoneOverlapHrs: 4 }), { now: NOW });
  assert.equal(r.eligible, false);
  assert.match(r.gateFailures.join(" "), /timezone/);
});

test("rate: at-budget worker still gets floor credit, cheaper scores higher", () => {
  const at = scoreWorker(worker({ rateHourly: 40 }), gig(), { now: NOW });
  const cheap = scoreWorker(worker({ rateHourly: 10 }), gig(), { now: NOW });
  assert.ok(at.breakdown.rate.score >= 8); // 0.4 * 20 floor
  assert.ok(cheap.breakdown.rate.score > at.breakdown.rate.score);
});

test("new worker gets capped exploration boost, not buried", () => {
  const fresh = scoreWorker(worker({ completedJobs: 0, ratingScore: 3.8 }), gig(), { now: NOW });
  assert.match(fresh.breakdown.reputation.reason, /new-worker boost/);
  assert.ok(fresh.eligible && fresh.score > 60);
});

test("rankWorkers: eligible sorted desc, excluded separated, deterministic ties", () => {
  const ws = [worker({ id: "b" }), worker({ id: "a" }),
              worker({ id: "star", ratingScore: 5, rateHourly: 15 }),
              worker({ id: "no", skills: ["go"] })];
  const { matches, excluded } = rankWorkers(ws, gig(), { now: NOW });
  assert.equal(matches[0].workerId, "star");
  assert.deepEqual(matches.slice(1).map((m) => m.workerId), ["a", "b"]); // tie -> id asc
  assert.deepEqual(excluded.map((m) => m.workerId), ["no"]);
});

test("queue: offers top worker first, decline cascades instantly", () => {
  let t = NOW;
  const q = new MatchQueue({ now: () => t });
  const ws = [worker({ id: "best", rateHourly: 15 }), worker({ id: "next", rateHourly: 35 })];
  let st = q.enqueue(gig(), ws);
  assert.equal(st.status, "offering");
  assert.equal(st.offers[0].workerId, "best");
  st = q.decline("g1", "best");
  assert.equal(st.offers.find((o) => o.status === "offered").workerId, "next");
  st = q.accept("g1", "next");
  assert.equal(st.status, "accepted"); assert.equal(st.acceptedBy, "next");
});

test("queue: accept withdraws other live offers (batch mode)", () => {
  const q = new MatchQueue({ now: () => NOW, batchSize: 2 });
  const ws = [worker({ id: "w1" }), worker({ id: "w2", rateHourly: 30 })];
  const st = q.enqueue(gig(), ws);
  assert.equal(st.offers.filter((o) => o.status === "offered").length, 2);
  const done = q.accept("g1", "w2");
  assert.equal(done.offers.find((o) => o.workerId === "w1").status, "withdrawn");
});

test("queue: offer expiry cascades; exhausted when nobody left", () => {
  let t = NOW;
  const q = new MatchQueue({ now: () => t, offerTtlMs: 60_000 });
  q.enqueue(gig(), [worker({ id: "only" })]);
  t += 61_000;
  assert.equal(q.expireOffers(), 1);
  assert.equal(q.status("g1").status, "exhausted");
  assert.throws(() => q.accept("g1", "only"), (e) => e.code === "NO_LIVE_OFFER");
});

test("queue: no double-offer, per-worker active-offer cap, duplicate enqueue rejected", () => {
  const q = new MatchQueue({ now: () => NOW, maxActiveOffersPerWorker: 1 });
  q.enqueue(gig({ id: "g1" }), [worker({ id: "busy" }), worker({ id: "free", rateHourly: 35 })]);
  // busy is top for g2 too but already holds 1 offer -> g2 goes to free... wait free also
  // holds none yet (g1 offered only to top). Cap skips busy, offers free.
  const st2 = q.enqueue(gig({ id: "g2" }), [worker({ id: "busy" }), worker({ id: "free", rateHourly: 35 })]);
  assert.equal(st2.offers[0].workerId, "free");
  assert.throws(() => q.enqueue(gig({ id: "g1" }), []), (e) => e.code === "ALREADY_QUEUED");
});

test("queue: cancel withdraws offers; audit log records lifecycle", () => {
  const q = new MatchQueue({ now: () => NOW });
  q.enqueue(gig(), [worker()]);
  const st = q.cancel("g1");
  assert.equal(st.status, "cancelled");
  assert.equal(st.offers[0].status, "withdrawn");
  assert.deepEqual(q.audit.map((a) => a.action),
    ["match.enqueued", "match.offered", "match.cancelled"]);
});

test("performance: ranking 10,000 workers is instant (<500ms)", () => {
  const ws = Array.from({ length: 10_000 }, (_, i) => worker({
    id: `w${i}`, rateHourly: 10 + (i % 40), ratingScore: 3 + (i % 20) / 10,
    skills: i % 3 ? ["react", "node.js"] : ["python"],
  }));
  const t0 = performance.now();
  const { matches } = rankWorkers(ws, gig(), { now: NOW });
  const ms = performance.now() - t0;
  assert.ok(matches.length > 0);
  assert.ok(ms < 500, `took ${ms.toFixed(1)}ms`);
});
