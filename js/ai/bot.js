import { legalCards, rankPower, cardPoints, trickWinnerIndex } from "../rules/rules.js";

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const teamOf=p=>p%2;
const combinations=(n,k)=>{if(k<0||k>n)return 0;let v=1;for(let i=1;i<=Math.min(k,n-k);i++)v=v*(n-i+1)/i;return v;};

/** Count higher cards in a suit that are still outside the player's known hand and public history. */
export function countUnseenHigherCards(card, hand, history, contract) {
  const higherRanks = ["7","8","9","10","J","Q","K","A"]
    .filter(rank => rankPower({ rank, suit: card.suit }, contract) > rankPower(card, contract));
  const knownHigher = new Set();
  for (const own of hand || []) {
    if (own.suit === card.suit && rankPower(own, contract) > rankPower(card, contract)) knownHigher.add(own.id);
  }
  for (const item of history || []) {
    const playedCard = item.card || item;
    if (playedCard.suit === card.suit && rankPower(playedCard, contract) > rankPower(card, contract)) knownHigher.add(playedCard.id);
  }
  return Math.max(0, higherRanks.length - knownHigher.size);
}

/** Infer only suit voids proven by public off-suit plays. */
export function inferVoidSuits(completedTricks = [], currentTrick = []) {
  const voidSuits = Array.from({ length: 4 }, () => new Set());
  for (const trick of [...completedTricks.map(item => item.cards || []), currentTrick]) {
    if (!trick.length) continue;
    const leadSuit = trick[0].card.suit;
    for (const item of trick.slice(1)) {
      if (item.card.suit !== leadSuit) voidSuits[item.player].add(leadSuit);
    }
  }
  return voidSuits;
}

/** Sample hidden hands without consulting the actual opponents' hands. */
export function sampleHiddenDeals(hand, history, player, voidSuits, options = {}) {
  const attempts = options.attempts ?? 180;
  const maxWorlds = options.maxWorlds ?? 36;
  const played = new Set(history.map(item => item.card.id));
  const playedBy = [0, 0, 0, 0];
  history.forEach(item => playedBy[item.player]++);
  const handIds = new Set(hand.map(card => card.id));
  const unseenPool = ["♣", "♦", "♥", "♠"].flatMap(suit => ["7", "8", "9", "10", "J", "Q", "K", "A"].map(rank => ({ rank, suit, id: `${rank}${suit}` })))
    .filter(card => !played.has(card.id) && !handIds.has(card.id));
  const hiddenSlots = [0, 1, 2, 3].map(p => p === player ? 0 : Math.max(0, 8 - playedBy[p]));
  if (hiddenSlots.reduce((sum, count) => sum + count, 0) !== unseenPool.length) return [];
  const worlds = [];
  for (let attempt = 0; attempt < attempts && worlds.length < maxWorlds; attempt++) {
    const pool = [...unseenPool];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let offset = 0;
    const world = Array.from({ length: 4 }, () => []);
    let valid = true;
    for (let p = 0; p < 4; p++) {
      if (p === player) continue;
      world[p] = pool.slice(offset, offset + hiddenSlots[p]);
      offset += hiddenSlots[p];
      if (world[p].some(card => voidSuits[p].has(card.suit))) { valid = false; break; }
    }
    if (valid && offset === pool.length) worlds.push(world);
  }
  return worlds;
}

/** Heuristic Belot player. Uses only cards visible in the current deal; no hidden-card access. */
export function chooseCard(hand,trick,contract,context={}){
  const player=Number.isInteger(context.player)?context.player:(trick.length?(trick.at(-1).player+3)%4:0);
  const legal=legalCards(hand,trick,contract,player);
  if(legal.length<=1)return legal[0];
  const difficulty=context.difficulty||"normal";
  const level={easy:0.35,normal:0.65,hard:0.86,expert:1}[difficulty]??0.65;
  const endgame=hand.length<=2;
  const history=[...(context.tricks||[]).flatMap(t=>t.cards||[]),...trick];
  const played=new Set(history.map(x=>x.card.id));
  const remaining=hand.filter(c=>!played.has(c.id));
  // Public card memory: an off-suit play proves that player was void in the led suit.
  const voidSuits=inferVoidSuits(context.tricks||[],trick);
  const knownVoids=voidSuits.reduce((n,set)=>n+set.size,0);
  // Sample plausible hidden deals from the unseen deck, constrained by publicly revealed void suits.
  // Only the current player's hand and public play history are used; no actual opponent hand is read.
  const playedBy=[0,0,0,0];history.forEach(item=>playedBy[item.player]++);
  const hiddenWorlds=sampleHiddenDeals(hand,history,player,voidSuits);
  const team=teamOf(player);
  const currentIndex=trick.length?trickWinnerIndex(trick,contract):null;
  const currentWinner=currentIndex===null?null:trick[currentIndex];
  const partnerWinning=!!currentWinner&&teamOf(currentWinner.player)===team;
  const playedSeats=new Set(trick.map(item=>item.player));
  const opponentsYetToPlay=[0,1,2,3].filter(p=>teamOf(p)!==team&&!playedSeats.has(p)).length;
  const trickValue=trick.reduce((sum,x)=>sum+cardPoints(x.card,contract),0);

  const strength=(card)=>rankPower(card,contract);
  const isTrump=card=>contract.mode==="all"||(contract.mode==="trump"&&card.suit===contract.suit);
  const cheapestWinner=card=>{
    if(!currentWinner)return false;
    const trial=[...trick,{player,card}];
    return trickWinnerIndex(trial,contract)===trial.length-1;
  };
  const suitCount=suit=>remaining.filter(c=>c.suit===suit).length;
  const highCardsLeft=suit=>remaining.filter(c=>c.suit===suit&&strength(c)>=5).length;
  const unseenHigher=card=>countUnseenHigherCards(card,remaining,history,contract);
  const chanceOpponentHasHigher=card=>{
    const higher=unseenHigher(card);
    if(!higher)return 0;
    if(hiddenWorlds.length){
      let threatened=0;
      for(const world of hiddenWorlds){
        if([0,1,2,3].some(p=>teamOf(p)!==team&&world[p].some(other=>other.suit===card.suit&&rankPower(other,contract)>strength(card))))threatened++;
      }
      return threatened/hiddenWorlds.length;
    }
    const unknown=32-played.size-hand.length;
    const opponentSlots=[0,1,2,3].filter(p=>teamOf(p)!==team).reduce((n,p)=>n+Math.max(0,8-playedBy[p]),0);
    if(!unknown||!opponentSlots)return 0;
    return 1-combinations(unknown-higher,opponentSlots)/combinations(unknown,opponentSlots);
  };

  const scored=legal.map(card=>{
    const points=cardPoints(card,contract);
    const trump=isTrump(card);
    const rank=strength(card);
    const wins=trick.length?cheapestWinner(card):false;
      let score=0;
    // Avoid wasting control cards when leading: choose a useful winner, but keep scarce top cards.
    if(!trick.length){
      score+=rank*(endgame?1.85:1.2);
      if(rank>=6&&suitCount(card.suit)>1)score-=(endgame?0.65:2.4)*level;
      if(trump&&suitCount(card.suit)>=3)score+=1.1;
      // Contract-specific leads: draw a well-supported trump, cash aces in no-trump,
      // and use the top controls early in all-trump before opponents can discard points.
      if(contract.mode==="trump"&&card.suit===contract.suit){
        if(["J","9"].includes(card.rank)&&suitCount(card.suit)>=2)score+=1.35;
        if(card.rank==="J"&&suitCount(card.suit)>=3)score+=.8;
      }else if(contract.mode==="no"){
        if(card.rank==="A")score+=1.65;
        if(card.rank==="10"&&history.some(item=>item.card.suit===card.suit&&item.card.rank==="A"))score+=1.0;
      }else if(contract.mode==="all"){
        if(card.rank==="J")score+=1.45;
        if(card.rank==="9"&&!remaining.some(own=>own.suit===card.suit&&own.rank==="J"))score+=.75;
      }
      if(points>=10&&rank<6)score-=points*.12;
      if(highCardsLeft(card.suit)===0&&rank>=5)score+=1.2;
      // Lead a controlled suit when its outstanding higher cards are already accounted for.
      if(rank===7&&unseenHigher(card)<=0)score+=1.8;
      // Estimate whether either opponent can still hold a higher card from unseen cards.
      score-=chanceOpponentHasHigher(card)*2.6;
      if(voidSuits.some((set,p)=>p%2!==team&&set.has(card.suit)))score+=.35;
    }else if(partnerWinning){
      // Do not overtake a partner, but add point cards to a trick the team currently controls.
      score+=wins?-3.0:points*(opponentsYetToPlay===0?1.25:1.05);
      score-=rank*1.15;
      if(wins)score-=2.2;
      if(trump)score-=1.5;
      // Keep a useful trump when partner already controls the trick.
      if(trump&&suitCount(card.suit)<=2)score-=1.0;
      if(card.suit===trick[0].card.suit)score-=.25;
    }else if(wins){
      // In the closing tricks, securing a trick is more important than preserving control cards.
      score+=(endgame?11:8)+trickValue*(endgame?.34:.22);
      score-=rank*1.05;
      score-=points*.09;
      if(trump&&suitCount(card.suit)===1)score-=1.1;
      // Spend the minimum winning card, but value a trick more when opponents have shown a void.
      score+=Math.min(1.2,knownVoids*.12);
    }else{
      score-=rank*1.4;
      score-=points*.8;
      if(trump)score-=2.2;
      if(card.suit===trick[0].card.suit)score-=.25;
    }
    // Preserve high cards in long suits for later control; spend them when the trick is valuable.
    if(rank>=6&&suitCount(card.suit)>1)score-=level*(endgame?0.35:(trickValue>=15?0.6:2.0));
    if(rank<=2)score+=.7;
    // Small deterministic preference avoids arbitrary jitter in equal situations.
    score+=((card.id.charCodeAt(0)+card.id.charCodeAt(1))%7)*.015;
    return {card,score};
  });
  scored.sort((a,b)=>b.score-a.score);
  // Easy mode deliberately makes less consistent choices; higher modes follow the heuristic closely.
  if(level<.5&&scored.length>1&&Math.random()<.28)return scored[Math.min(scored.length-1,1+Math.floor(Math.random()*Math.min(2,scored.length-1)))].card;
  return scored[0].card;
}


/** Estimate contract fit from the bot's own five-card auction hand. */
export function chooseBid(hand,contracts,currentContract=null){
  const available=contracts.filter(c=>!currentContract||c.order>currentContract.order);
  if(!available.length)return null;
  const evaluate=c=>{
    const count=suit=>hand.filter(x=>x.suit===suit).length;
    const top=suit=>hand.filter(x=>x.suit===suit).reduce((n,x)=>n+({J:4,"9":3,A:2,K:1,Q:0.5}[x.rank]||0),0);
    if(c.mode==="trump")return count(c.suit)*1.35+top(c.suit)+hand.filter(x=>x.suit!==c.suit&&x.rank==="A").length*1.05;
    if(c.mode==="no")return hand.filter(x=>x.rank==="A").length*1.8+hand.filter(x=>x.rank==="10"&&count(x.suit)>=2).length*.9;
    return hand.filter(x=>x.rank==="J").length*1.25+hand.filter(x=>x.rank==="9").length*.8+hand.filter(x=>x.rank==="A").length*.55;
  };
  const ranked=available.map(contract=>({contract,value:evaluate(contract)})).sort((a,b)=>b.value-a.value||a.contract.order-b.contract.order);
  const threshold=hand.length<=5?5.2:6.0;
  return ranked[0].value>=threshold?ranked[0].contract:null;
}


/**
 * Contract-aware counter decision. It evaluates only the bot's own hand;
 * it never reads another player's hidden cards.
 */
export function chooseCounter(hand, contract, stage, context = {}) {
  if (!Array.isArray(hand) || !contract) return "pass";
  const difficulty = context.difficulty || "normal";
  const thresholds = {
    easy: { contra: 9.0, recontra: 10.5 },
    normal: { contra: 8.0, recontra: 9.5 },
    hard: { contra: 7.2, recontra: 8.7 },
    expert: { contra: 6.7, recontra: 8.1 }
  };
  const count = suit => hand.filter(card => card.suit === suit).length;
  const aces = hand.filter(card => card.rank === "A").length;
  const tens = hand.filter(card => card.rank === "10").length;
  const jacks = hand.filter(card => card.rank === "J").length;
  const nines = hand.filter(card => card.rank === "9").length;
  let strength = 0;
  if (contract.mode === "trump") {
    strength = count(contract.suit) * 1.35 +
      hand.filter(card => card.suit === contract.suit)
        .reduce((sum, card) => sum + ({ J: 4.2, "9": 3.2, A: 2.0, "10": 1.5, K: .6, Q: .3 }[card.rank] || 0), 0) +
      hand.filter(card => card.suit !== contract.suit && card.rank === "A").length * 1.1;
  } else if (contract.mode === "all") {
    strength = jacks * 2.0 + nines * 1.45 + aces * .85 + tens * .35;
  } else {
    strength = aces * 1.8 + tens * .55 +
      ["♣", "♦", "♥", "♠"].reduce((sum, suit) => sum + Math.max(0, count(suit) - 2) * .25, 0);
  }
  const threshold = thresholds[difficulty] || thresholds.normal;
  if (stage === "offer-contra") return strength >= threshold.contra ? "contra" : "pass";
  if (stage === "recontra") return strength >= threshold.recontra ? "recontra" : "pass";
  return "pass";
}
