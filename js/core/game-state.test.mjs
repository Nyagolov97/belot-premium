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
