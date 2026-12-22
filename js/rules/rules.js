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

export function legalCards(hand, trick, contract, playerIndex = (trick.length ? (trick[trick.length - 1].player + 1) % 4 : null)) {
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

export function detectAnnouncements(hand) {
  const sequences = [];
  for (const suit of SUITS) {
    const cards = hand.filter(c => c.suit === suit).sort((a,b) => ANNOUNCE_RANKS.indexOf(a.rank)-ANNOUNCE_RANKS.indexOf(b.rank));
    let run = [];
    for (const card of cards) {
      const rank = ANNOUNCE_RANKS.indexOf(card.rank);
      const previous = run.length ? ANNOUNCE_RANKS.indexOf(run[run.length-1].rank) : -2;
      if (run.length && rank === previous + 1) run.push(card);
      else { if (run.length >= 3) sequences.push(makeSequence(suit, run)); run = [card]; }
    }
    if (run.length >= 3) sequences.push(makeSequence(suit, run));
  }
  const counts = new Map();
  for (const c of hand) counts.set(c.rank, [...(counts.get(c.rank)||[]), c]);
  const quadPoints = { J:200, "9":150, "10":100, Q:100, K:100, A:100 };
  const quads = [...counts.entries()]
    .filter(([rank,cards]) => cards.length === 4 && quadPoints[rank])
    .map(([rank,cards]) => ({type:"quad", rank, cards:cards.map(c=>c.id), points:quadPoints[rank]}));
  return [...sequences, ...quads];
}
function makeSequence(suit, cards) {
  const length = cards.length;
  const start = ANNOUNCE_RANKS.indexOf(cards[0].rank);
  const end = ANNOUNCE_RANKS.indexOf(cards[cards.length-1].rank);
  return { type:"sequence", suit, length, start, end, cards:cards.map(c=>c.id), points:length>=5?100:length===4?50:20 };
}

function announcementStrength(a) {
  if (a.type === "quad") return a.points;
  return a.length * 100 + a.end;
}

export function resolveAnnouncements(teamAnnouncements, contract = null) {
  const winners = [[], []];
  const chosen = (teamAnnouncements || [[],[]]).map(list => {
    const announcements = [...(list || [])];
    // A card cannot score both a sequence and a four-of-a-kind. Keep the
    // stronger declaration when the detected combinations overlap.
    const used = new Set();
    const accepted = [];
    const ordered = announcements.sort((a,b)=>b.points-a.points || (a.type==="quad"?-1:1));
    for (const declaration of ordered) {
      const ids=declaration.cards||[];
      if(ids.some(id=>used.has(id)))continue;
      accepted.push(declaration);
      for(const id of ids)used.add(id);
    }
    return accepted;
  });
  for (let team=0; team<2; team++) {
    const seq = chosen[team].filter(a=>a.type === "sequence").sort((a,b)=>announcementStrength(b)-announcementStrength(a));
    const quad = chosen[team].filter(a=>a.type === "quad").sort((a,b)=>announcementStrength(b)-announcementStrength(a));
    if (seq.length) winners[team].push(seq[0]);
    if (quad.length) winners[team].push(quad[0]);
  }
  const bestSeq = winners.map(list=>list.find(a=>a.type === "sequence")||null);
  let sequenceWinner = null;
  if (bestSeq[0] && !bestSeq[1]) sequenceWinner=0;
  else if (!bestSeq[0] && bestSeq[1]) sequenceWinner=1;
  else if (bestSeq[0] && bestSeq[1]) {
    const a=bestSeq[0], b=bestSeq[1];
    if (a.length !== b.length) sequenceWinner=a.length>b.length?0:1;
    else if (a.end !== b.end) sequenceWinner=a.end>b.end?0:1;
    else if (contract?.mode === "trump" && a.suit !== b.suit) sequenceWinner=a.suit===contract.suit?0:b.suit===contract.suit?1:null;
  }
  const bestQuad = winners.map(list=>list.find(a=>a.type === "quad")||null);
  let quadWinner = null;
  if (bestQuad[0] && !bestQuad[1]) quadWinner=0;
  else if (!bestQuad[0] && bestQuad[1]) quadWinner=1;
  else if (bestQuad[0] && bestQuad[1]) {
    const a=bestQuad[0], b=bestQuad[1];
    if (a.points !== b.points) quadWinner=a.points>b.points?0:1;
    else if (contract) {
      const aPower=rankPower({rank:a.rank,suit:contract.mode==="trump"?contract.suit:SUITS[0]},contract);
      const bPower=rankPower({rank:b.rank,suit:contract.mode==="trump"?contract.suit:SUITS[0]},contract);
      if(aPower!==bPower)quadWinner=aPower>bPower?0:1;
    }
  }
  const points=[0,0];
  if (sequenceWinner!==null) points[sequenceWinner]+=bestSeq[sequenceWinner].points;
  if (quadWinner!==null) points[quadWinner]+=bestQuad[quadWinner].points;
  return {points, sequenceWinner, quadWinner, winners};
}

export function hasBelote(hand, contract) {
  const eligible = contract.mode === "all" ? SUITS : contract.mode === "trump" ? [contract.suit] : [];
  return eligible.some(suit => hand.some(c=>c.suit===suit&&c.rank==="Q") && hand.some(c=>c.suit===suit&&c.rank==="K"));
}

export function roundToTens(raw, contract, teamIndex, bothRaw = null) {
  // The reference specifies standard nearest-ten rounding and a special All-Trump tie rule.
  const remainder = raw % 10;
  if (contract.mode === "all" && bothRaw && bothRaw[0] % 10 === 4 && bothRaw[1] % 10 === 4 && bothRaw[teamIndex] < bothRaw[1-teamIndex]) return Math.ceil(raw / 10);
  return Math.round(raw / 10);
}

export function scoreDeal({ tricks, contract, declaringTeam, multiplier=1, announcementPoints=[0,0], belotePoints=[0,0] }) {
  const raw=[0,0];
  for(const t of tricks) raw[t.winner%2]+=trickPoints(t.cards,contract);
  if(tricks.length) raw[tricks[tricks.length-1].winner%2]+=10;
  const capot=tricks.length===8&&tricks.every(t=>t.winner%2===tricks[0].winner%2);
  if(capot)raw[tricks[0].winner%2]+=90;
  for(let team=0;team<2;team++) raw[team]+=announcementPoints[team]+belotePoints[team];
  if(contract.mode==="no") { raw[0]=(raw[0]- (capot&&tricks[0].winner%2===0?90:0))*2+(capot&&tricks[0].winner%2===0?90:0); raw[1]=(raw[1]-(capot&&tricks[0].winner%2===1?90:0))*2+(capot&&tricks[0].winner%2===1?90:0); }
  const winner=raw[0]===raw[1]?null:raw[0]>raw[1]?0:1;
  if(multiplier>1){
    if(winner===null)return {raw,points:[0,0],carryToNextWinner:Math.round((raw[0]+raw[1])*multiplier/10), pending:Math.round((raw[0]+raw[1])*multiplier/10),winner:null,capot};
    return {raw,points:[winner===0?Math.round((raw[0]+raw[1])*multiplier/10):0,winner===1?Math.round((raw[0]+raw[1])*multiplier/10):0],carryToNextWinner:0,pending:0,winner,capot};
  }
  if(winner===null){
    return {raw,points:[roundToTens(raw[0],contract,0,raw),roundToTens(raw[1],contract,1,raw)],carryToNextWinner:roundToTens(raw[declaringTeam],contract,declaringTeam,raw),pending:roundToTens(raw[declaringTeam],contract,declaringTeam,raw),winner:null,capot};
  }
  if(winner===declaringTeam){
    return {raw,points:[roundToTens(raw[0],contract,0,raw),roundToTens(raw[1],contract,1,raw)],carryToNextWinner:0,pending:0,winner,capot};
  }
  const total=raw[0]+raw[1];
  return {raw,points:[winner===0?Math.round(total/10):0,winner===1?Math.round(total/10):0],carryToNextWinner:0,pending:0,winner,capot};
}
