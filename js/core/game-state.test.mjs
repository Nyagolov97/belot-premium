import assert from "node:assert/strict";
import { recoverInterruptedTrick } from "./game-state.js";

const completeTrick = Array.from({ length: 4 }, (_, player) => ({ player, card: { id: `A${player}` } }));
const saved = {
  phase: "play",
  turn: 2,
  trickResolving: true,
  trick: completeTrick,
  tricks: [{ cards: completeTrick, winner: 2 }]
};
const recovered = recoverInterruptedTrick(saved);
assert.equal(recovered.recovered, true);
assert.deepEqual(recovered.state.trick, []);
assert.equal(recovered.state.trickResolving, false);
assert.equal(recovered.state.turn, 2);
assert.equal(recovered.state.tricks.length, 1, "Recovery must not duplicate the completed trick.");
assert.equal(recoverInterruptedTrick({ ...saved, trick: completeTrick.slice(0, 3) }).recovered, false);
assert.equal(recoverInterruptedTrick({ ...saved, phase: "bidding" }).recovered, false);
console.log("Saved-game interrupted-trick recovery tests passed.");

import { getGameWinner, createNextDealState } from "./game-state.js";
assert.equal(getGameWinner([151, 149]), 0);
assert.equal(getGameWinner([149, 151]), 1);
assert.equal(getGameWinner([160, 155]), 0);
assert.equal(getGameWinner([151, 151]), null, "A tied score at the target must not arbitrarily select team 0.");
assert.equal(getGameWinner([120, 130]), null);
assert.equal(getGameWinner([NaN, 200]), null);
const nextState = createNextDealState({ scores: [82, 74], pending: [0, 16], round: 3, contract: { id: "old" }, multiplier: 4 }, { hands: [[], [], [], []], deck: [] }, 2, 1);
assert.deepEqual(nextState.scores, [82, 74]);
assert.deepEqual(nextState.pending, [0, 16]);
assert.equal(nextState.round, 4);
assert.equal(nextState.contract, null);
assert.equal(nextState.multiplier, 1);
assert.deepEqual(nextState.tricks, []);
assert.deepEqual(nextState.belote, [0, 0]);
console.log("Match winner and next-deal state tests passed.");
