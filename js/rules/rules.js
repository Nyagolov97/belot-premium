export const SUITS = ["♣", "♦", "♥", "♠"];
export const ANNOUNCE_RANKS = ["7", "8", "9", "10", "J", "Q", "K", "A"];
export const CONTRACTS = [
  { id: "clubs", label: "Спатия ♣", order: 1, suit: "♣", mode: "trump" },
  { id: "diamonds", label: "Каро ♦", order: 2, suit: "♦", mode: "trump" },
  { id: "hearts", label: "Купа ♥", order: 3, suit: "♥", mode: "trump" },
  { id: "spades", label: "Пика ♠", order: 4, suit: "♠", mode: "trump" },
  { id: "no", label: "Без коз", order: 5, mode: "no" },
  { id: "all", label: "Всичко коз", order: 6, mode: "all" }
];

const NORMAL_STRENGTH = ["7", "8", "9", "J", "Q", "K", "10", "A"];
const TRUMP_STRENGTH = ["7", "8", "Q", "K", "10", "A", "9", "J"];
const NORMAL_POINTS = { A: 11, 10: 10, K: 4, Q: 3, J: 2 };
const TRUMP_POINTS = { J: 20, 9: 14, A: 11, 10: 10, K: 4, Q: 3 };

export function rankPower(card, contract) {
  const order = contract.mode === "all" || (contract.mode === "trump" && card.suit === contract.suit)
    ? TRUMP_STRENGTH : NORMAL_STRENGTH;
  return order.indexOf(card.rank);
}
export function sortHand(hand, contract = { mode: "no" }) {
  const suitOrder = new Map(SUITS.map((suit, index) => [suit, index]));
  return [...hand].sort((a, b) => {
    const suitDifference = (suitOrder.get(a.suit) ?? 99) - (suitOrder.get(b.suit) ?? 99);
    if (suitDifference !== 0) return suitDifference;
    // Keep each suit grouped; strongest rank first within that suit.
    const strengthA = rankPower(a, contract);
    const strengthB = rankPower(b, contract);
    return strengthA - strengthB || String(a.id).localeCompare(String(b.id));
  });
}

export function cardPoints(card, contract) {
  if (contract.mode === "no") return NORMAL_POINTS[card.rank] || 0;
  const isTrump = contract.mode === "all" || (contract.mode === "trump" && card.suit === contract.suit);
  return (isTrump ? TRUMP_POINTS : NORMAL_POINTS)[card.rank] || 0;
}

export function trickWinnerIndex(trick, contract) {
  if (!trick.length) return null;
  const leadSuit = trick[0].card.suit;
  let best = 0;
  for (let i = 1; i < trick.length; i++) {
    const candidate = trick[i].card;
    const current = trick[best].card;
    let wins = false;
    if (contract.mode === "trump") {
      if (candidate.suit === contract.suit && current.suit !== contract.suit) wins = true;
      else if (candidate.suit === current.suit && rankPower(candidate, contract) > rankPower(current, contract)) wins = true;
    } else if (candidate.suit === leadSuit && current.suit === leadSuit && rankPower(candidate, contract) > rankPower(current, contract)) {
      wins = true;
    }
    if (wins) best = i;
  }
  return best;
}

export function legalCards(hand, trick, contract, playerIndex = (trick.length ? (trick[trick.length - 1].player + 3) % 4 : null)) {
  if (!trick.length) return [...hand];
  const leadSuit = trick[0].card.suit;
  const following = hand.filter(card => card.suit === leadSuit);
  if (contract.mode === "no") return following.length ? following : [...hand];
  if (contract.mode === "all") {
    if (!following.length) return [...hand];
    const highestPlayed = trick.filter(x => x.card.suit === leadSuit)
      .reduce((best, x) => !best || rankPower(x.card, contract) > rankPower(best, contract) ? x.card : best, null);
    const higher = following.filter(card => rankPower(card, contract) > rankPower(highestPlayed, contract));
    return higher.length ? higher : following;
  }
  if (following.length) return following;

  const winningIndex = trickWinnerIndex(trick, contract);
  const winnerIsOpponent = playerIndex !== null && trick[winningIndex].player % 2 !== playerIndex % 2;
  if (!winnerIsOpponent) return [...hand];
  const trumps = hand.filter(card => card.suit === contract.suit);
  if (!trumps.length) return [...hand];
  const playedTrumps = trick.filter(x => x.card.suit === contract.suit).map(x => x.card);
  if (!playedTrumps.length) return trumps;
  const highestTrump = playedTrumps.reduce((best, card) => rankPower(card, contract) > rankPower(best, contract) ? card : best);
  const higher = trumps.filter(card => rankPower(card, contract) > rankPower(highestTrump, contract));
  return higher.length ? higher : [...hand];
}

export function trickPoints(trick, contract) {
  return trick.reduce((sum, item) => sum + cardPoints(item.card, contract), 0);
}

export function detectAnnouncements(hand, contract = null) {
  if (contract?.mode === "no") return [];
  const sequences = [];
  for (const suit of SUITS) {
    const ranks = hand.filter(c => c.suit === suit).map(c => ANNOUNCE_RANKS.indexOf(c.rank)).sort((a,b) => a-b);
    let run = [];
    for (const rank of ranks) {
      if (run.length && rank === run[run.length - 1] + 1) run.push(rank);
      else { if (run.length >= 3) sequences.push(makeSequence(suit, run)); run = [rank]; }
    }
    if (run.length >= 3) sequences.push(makeSequence(suit, run));
  }
  const counts = new Map();
  for (const c of hand) counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
  const quadPoints = {J:200,"9":150,"10":100,Q:100,K:100,A:100};
  const quads = [...counts.entries()].filter(([rank,n]) => n === 4 && Object.hasOwn(quadPoints,rank)).map(([rank]) => ({ type:"quad", rank, points: quadPoints[rank] }));
  return [...sequences, ...quads];
}
function makeSequence(suit, run) {
  const length = run.length;
  return { type:"sequence", suit, length, start:run[0], end:run[run.length-1], points:length>=5?100:length===4?50:20 };
}

export function resolveAnnouncements(teamAnnouncements) {
  const winners = [[], []];
  for (let team = 0; team < 2; team++) {
    const all = teamAnnouncements[team] || [];
    const seq = all.filter(a => a.type === "sequence").sort((a,b) => b.length-a.length || b.start-a.start);
    const quad = all.filter(a => a.type === "quad").sort((a,b) => b.points-a.points);
    if (seq.length) winners[team].push(seq[0]);
    if (quad.length) winners[team].push(quad[0]);
  }
  const sequenceA = winners[0].find(a=>a.type==="sequence");
  const sequenceB = winners[1].find(a=>a.type==="sequence");
  let sequenceWinner = null;
  if (sequenceA && !sequenceB) sequenceWinner=0;
  else if (!sequenceA && sequenceB) sequenceWinner=1;
  else if (sequenceA && sequenceB) {
    if (sequenceA.length !== sequenceB.length) sequenceWinner=sequenceA.length>sequenceB.length?0:1;
    else if (sequenceA.start !== sequenceB.start) sequenceWinner=sequenceA.start>sequenceB.start?0:1;
  }
  const quadA=winners[0].find(a=>a.type==="quad"), quadB=winners[1].find(a=>a.type==="quad");
  let quadWinner=null;
  if(quadA&&!quadB)quadWinner=0; else if(!quadA&&quadB)quadWinner=1;
  else if(quadA&&quadB&&quadA.points!==quadB.points)quadWinner=quadA.points>quadB.points?0:1;
  const points=[0,0];
  if(sequenceWinner!==null)points[sequenceWinner]+=winners[sequenceWinner].find(a=>a.type==="sequence").points;
  if(quadWinner!==null)points[quadWinner]+=winners[quadWinner].find(a=>a.type==="quad").points;
  return {points, sequenceWinner, quadWinner, winners};
}

export function hasBelote(hand, contract) {
  const eligible = contract.mode === "all" ? SUITS : contract.mode === "trump" ? [contract.suit] : [];
  return eligible.some(suit => hand.some(c=>c.suit===suit&&c.rank==="Q") && hand.some(c=>c.suit===suit&&c.rank==="K"));
}

function roundTeamRaw(raw, mode, isHigher) {
  const remainder = raw % 10;
  let threshold = 5;
  if (mode === "trump") threshold = isHigher ? 7 : 6;
  if (mode === "all") threshold = isHigher ? 5 : 4;
  return Math.floor(raw / 10) + (remainder >= threshold ? 1 : 0);
}

/** Standard Bulgarian Belot scoring, returned in recorded tens (e.g. 16, 26). */
export function scoreDeal({ tricks, contract, declaringTeam, multiplier = 1, announcementPoints = [0,0], belotePoints = [0,0], pendingPoints = [0,0] }) {
  if (!contract || ![0,1].includes(declaringTeam)) throw new Error("A contract and declaring team are required.");
  if (!Array.isArray(tricks) || tricks.length !== 8) throw new Error("A completed Belot deal must contain exactly eight tricks.");
  if (![1,2,4].includes(multiplier)) throw new Error("Multiplier must be 1, 2, or 4.");
  const effectiveAnnouncementPoints = contract.mode === "no" ? [0,0] : announcementPoints;
  const effectiveBelotePoints = contract.mode === "no" ? [0,0] : belotePoints;
  const raw = [0,0];
  for (const trick of tricks) {
    if (!Array.isArray(trick.cards) || trick.cards.length !== 4 || ![0,1,2,3].includes(trick.winner)) throw new Error("Each trick must contain four cards and a valid winner.");
    raw[trick.winner % 2] += trickPoints(trick.cards, contract);
  }
  raw[tricks[7].winner % 2] += 10;
  const capot = tricks.every(t => t.winner % 2 === tricks[0].winner % 2);
  if (capot) raw[tricks[0].winner % 2] += 90;
  if (contract.mode === "no") {
    raw[0] = (raw[0] - (capot && tricks[0].winner % 2 === 0 ? 90 : 0)) * 2 + (capot && tricks[0].winner % 2 === 0 ? 90 : 0);
    raw[1] = (raw[1] - (capot && tricks[0].winner % 2 === 1 ? 90 : 0)) * 2 + (capot && tricks[0].winner % 2 === 1 ? 90 : 0);
  }
  // Premiums are added after the no-trump doubling and are not doubled themselves.
  for (let team=0; team<2; team++) raw[team] += (effectiveAnnouncementPoints[team]||0) + (effectiveBelotePoints[team]||0);
  const higherTeam = raw[0] === raw[1] ? null : (raw[0] > raw[1] ? 0 : 1);
  const mode = contract.mode;
  const rounded = raw.map((value, team) => roundTeamRaw(value, mode, higherTeam === null ? false : team === higherTeam));
  const defender = 1 - declaringTeam;
  const contractMade = raw[declaringTeam] > raw[defender];
  const points = [0,0];
  let carry = [0,0];
  if (multiplier > 1) {
    if (higherTeam === null) carry = rounded.map(x => x * multiplier);
    else points[higherTeam] = (rounded[0] + rounded[1]) * multiplier;
  } else if (higherTeam === null) {
    points[defender] = rounded[defender];
    carry[declaringTeam] = rounded[declaringTeam];
  } else if (contractMade) {
    points[0] = rounded[0]; points[1] = rounded[1];
  } else {
    points[defender] = rounded[0] + rounded[1];
  }
  // Carry from a tied previous deal is awarded to the winner of this deal.
  if (higherTeam !== null) points[higherTeam] += (pendingPoints[0]||0) + (pendingPoints[1]||0);
  const cardTotal = raw[0] + raw[1] - effectiveAnnouncementPoints[0] - effectiveAnnouncementPoints[1] - effectiveBelotePoints[0] - effectiveBelotePoints[1];
  return { raw, rounded, points, carry, contractMade, winner: higherTeam, capot, multiplier, cardTotal, announcementPoints:[...effectiveAnnouncementPoints], belotePoints:[...effectiveBelotePoints] };
}
