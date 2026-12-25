import assert from "node:assert/strict";
import { CONTRACTS } from "./rules.js";
import { beginContraResponse, resolveContraResponse, shouldCloseAuction } from "./auction.js";

const contract = id => CONTRACTS.find(item => item.id === id);
const base = {
  phase: "bidding",
  contract: contract("hearts"),
  contractCaller: 2,
  declaringTeam: 0,
  multiplier: 1,
  passes: 0,
  bidder: 1
};

// All four players must pass when no contract exists; only three consecutive passes close a live contract.
assert.equal(shouldCloseAuction(3, false), false);
assert.equal(shouldCloseAuction(4, false), true);
assert.equal(shouldCloseAuction(2, true), false);
assert.equal(shouldCloseAuction(3, true), true);

// Contra from the defending side gives the declaring team the next response.
const afterContra = beginContraResponse(base, 1);
assert.equal(afterContra.phase, "counter");
assert.equal(afterContra.counterStage, "recontra");
assert.equal(afterContra.counterTurn, 0);
assert.equal(afterContra.multiplier, 2);
assert.equal(afterContra.declaringTeam, 0);

// Passing accepts the doubled contract; recontra raises the multiplier to four.
const passed = resolveContraResponse(afterContra, "pass", 0);
assert.equal(passed.accepted, true);
assert.equal(passed.state.phase, "counter-resolved");
assert.equal(passed.state.multiplier, 2);
const recontra = resolveContraResponse(afterContra, "recontra", 0);
assert.equal(recontra.accepted, true);
assert.equal(recontra.state.multiplier, 4);

// Higher-contract escape is legal only when the optional restriction is disabled.
const overcall = resolveContraResponse(afterContra, "overcall", 0, {
  contract: contract("spades"), forbidOvercall: false
});
assert.equal(overcall.accepted, true);
assert.equal(overcall.state.phase, "bidding");
assert.equal(overcall.state.contract.id, "spades");
assert.equal(overcall.state.contractCaller, 0);
assert.equal(overcall.state.declaringTeam, 0);
assert.equal(overcall.state.multiplier, 1);
assert.equal(overcall.state.bidder, 3);
assert.equal(overcall.state.passes, 0);

const forbidden = resolveContraResponse(afterContra, "overcall", 0, {
  contract: contract("spades"), forbidOvercall: true
});
assert.equal(forbidden.accepted, false);
assert.equal(forbidden.reason, "overcall-forbidden");
assert.equal(forbidden.state, afterContra, "Rejected actions must not mutate the source state.");

const notHigher = resolveContraResponse(afterContra, "overcall", 0, {
  contract: contract("diamonds"), forbidOvercall: false
});
assert.equal(notHigher.accepted, false);
assert.equal(notHigher.reason, "contract-not-higher");

const wrongTurn = resolveContraResponse(afterContra, "pass", 2);
assert.equal(wrongTurn.accepted, false);
assert.equal(wrongTurn.reason, "not-your-counter-turn");
assert.throws(() => beginContraResponse(base, 2), /defending team/);

// Exercise every seat/team combination so counterclockwise response order cannot regress.
for (const declaringTeam of [0, 1]) {
  for (const contraPlayer of [0, 1, 2, 3]) {
    if (contraPlayer % 2 === declaringTeam) continue;
    const started = beginContraResponse({ ...base, declaringTeam }, contraPlayer);
    assert.equal(started.counterTurn % 2, declaringTeam);
    assert.equal(started.counterTurn, (contraPlayer + 3) % 4);
    for (const action of ["pass", "recontra"]) {
      const resolved = resolveContraResponse(started, action, started.counterTurn);
      assert.equal(resolved.accepted, true);
      assert.equal(resolved.state.phase, "counter-resolved");
    }
  }
}

/* Repeated contra/overcall cycles must continue to offer the current
   declaring team its response; each accepted overcall resets the multiplier. */
const firstCycle = resolveContraResponse(beginContraResponse(base, 1), "overcall", 0, {
  contract: contract("spades"), forbidOvercall: false
});
assert.equal(firstCycle.accepted, true);
assert.equal(firstCycle.state.bidder, 3);
assert.equal(firstCycle.state.declaringTeam, 0);

// Seat 1 announces the next contra; counterclockwise order gives seat 0 the response.
const secondContra = beginContraResponse(firstCycle.state, 1);
assert.equal(secondContra.counterTurn, 0, "The declaring team must receive the next response.");
assert.equal(secondContra.multiplier, 2);
const secondCycle = resolveContraResponse(secondContra, "overcall", 0, {
  contract: contract("no"), forbidOvercall: false
});
assert.equal(secondCycle.accepted, true);
assert.equal(secondCycle.state.phase, "bidding");
assert.equal(secondCycle.state.contract.id, "no");
assert.equal(secondCycle.state.contractCaller, 0);
assert.equal(secondCycle.state.declaringTeam, 0);
assert.equal(secondCycle.state.multiplier, 1);
assert.equal(secondCycle.state.bidder, 3);
assert.equal(secondCycle.state.passes, 0);

/* A player who did not receive the response turn cannot answer the contra. */
const ownTeamResponse = resolveContraResponse(secondContra, "overcall", 2, {
  contract: contract("all"), forbidOvercall: false
});
assert.equal(ownTeamResponse.accepted, false);
assert.equal(ownTeamResponse.reason, "not-your-counter-turn");

console.log("Auction/contra state-machine tests passed.");
