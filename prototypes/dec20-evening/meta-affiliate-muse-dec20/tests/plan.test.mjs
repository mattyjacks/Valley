import assert from "node:assert";
import { stageFor, readyToReachOut, claimAllowed, ASKS } from "../src/plan.mjs";
let n = 0; const t = (c) => { assert.ok(c); n++; };
t(stageFor({}).id === "seed");
t(stageFor({ referralsRedeemed: 30, givegigsUsers: 100 }).id === "proof");
t(stageFor({ referralsRedeemed: 300, givegigsUsers: 1000 }).id === "notable");
t(stageFor({ referralsRedeemed: 9999, givegigsUsers: 10 }).id === "seed"); // both gates
t(readyToReachOut({}).ready === false);
t(readyToReachOut({ referralsRedeemed: 300, givegigsUsers: 1000, funnelMetricsPublished: true, counselReviewed: true, mattApprovedOutreach: true }).ready === true);
t(readyToReachOut({ referralsRedeemed: 300, givegigsUsers: 1000, funnelMetricsPublished: true, counselReviewed: true, mattApprovedOutreach: true, claimsPartnership: true }).ready === false);
t(claimAllowed("official affiliate of Meta", false) === false);
t(claimAllowed("official affiliate of Meta", true) === true);
t(claimAllowed("connect GiveGigs to your Muse", false) === true);
t(ASKS.length === 6);
console.log(`${n}/${n} pass`);
