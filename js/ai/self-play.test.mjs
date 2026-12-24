import assert from "node:assert/strict";
import { createDeck, shuffle, nextSeat } from "../core/deck.js";
import { CONTRACTS, legalCards, trickWinnerIndex, scoreDeal } from "../rules/rules.js";
import { chooseCard } from "./bot.js";

for (let game = 0; game < 120; game++) {
  const deck = shuffle(createDeck());
  const hands = [0, 1, 2, 3].map(player => deck.slice(player * 8, (player + 1) * 8));
  const contract = CONTRACTS[game % CONTRACTS.length];
  const completed = [];
  let leader = game % 4;
  const allPlayed = [];

  for (let trickNo = 0; trickNo < 8; trickNo++) {
    const trick = [];
    let player = leader;
    for (let turn = 0; turn < 4; turn++) {
      const legal = legalCards(hands[player], trick, contract, player);
      assert(legal.length > 0, `No legal cards: game ${game}, trick ${trickNo}, player ${player}`);
      const selected = chooseCard(hands[player], trick, contract, {
        player,
        tricks: completed,
        difficulty: ["easy", "normal", "hard", "expert"][game % 4]
      });
      assert(legal.some(card => card.id === selected.id), `Illegal AI move: game ${game}, trick ${trickNo}, player ${player}`);
      hands[player] = hands[player].filter(card => card.id !== selected.id);
      trick.push({ player, card: selected });
      allPlayed.push(selected.id);
      player = nextSeat(player);
    }
    leader = trick[trickWinnerIndex(trick, contract)].player;
    completed.push({ cards: trick, winner: leader });
  }

  assert.deepEqual(hands.map(hand => hand.length), [0, 0, 0, 0]);
  assert.equal(allPlayed.length, 32);
  assert.equal(new Set(allPlayed).size, 32, `Duplicate or missing card in game ${game}`);
  const score = scoreDeal({
    tricks: completed,
    contract,
    declaringTeam: game % 2,
    multiplier: [1, 2, 4][game % 3]
  });
  assert.equal(score.points.length, 2);
  assert.equal(score.carry.length, 2);
  assert(score.points.every(value => Number.isInteger(value) && value >= 0));
}

console.log("AI self-play integration tests passed (120 complete deals across all contract types and difficulty levels).");
