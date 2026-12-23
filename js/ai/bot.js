import { legalCards, rankPower, cardPoints, trickWinnerIndex } from "../rules/rules.js";

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const teamOf=p=>p%2;
const combinations=(n,k)=>{if(k<0||k>n)return 0;let v=1;for(let i=1;i<=Math.min(k,n-k);i++)v=v*(n-i+1)/i;return v;};

/** Heuristic Belot player. Uses only cards visible in the current deal; no hidden-card access. */
export function chooseCard(hand,trick,contract,context={}){
  const player=Number.isInteger(context.player)?context.player:(trick.length?(trick.at(-1).player+3)%4:0);
  const legal=legalCards(hand,trick,contract,player);
  if(legal.length<=1)return legal[0];
  const difficulty=context.difficulty||"normal";
  const level={easy:0.35,normal:0.65,hard:0.86,expert:1}[difficulty]??0.65;
  const history=[...(context.tricks||[]).flatMap(t=>t.cards||[]),...trick];
  const played=new Set(history.map(x=>x.card.id));
  const remaining=hand.filter(c=>!played.has(c.id));
  // Public card memory: an off-suit play proves that player was void in the led suit.
  const voidSuits=Array.from({length:4},()=>new Set());
  for(const completed of context.tricks||[]){
    const cards=completed.cards||[];
    if(cards.length)for(const item of cards.slice(1))if(item.card.suit!==cards[0].card.suit)voidSuits[item.player].add(cards[0].card.suit);
  }
  if(trick.length)for(const item of trick.slice(1))if(item.card.suit!==trick[0].card.suit)voidSuits[item.player].add(trick[0].card.suit);
  const knownVoids=voidSuits.reduce((n,set)=>n+set.size,0);
  const team=teamOf(player);
  const currentIndex=trick.length?trickWinnerIndex(trick,contract):null;
  const currentWinner=currentIndex===null?null:trick[currentIndex];
  const partnerWinning=!!currentWinner&&teamOf(currentWinner.player)===team;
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
  const unseenHigher=card=>{
    const deckRanks=["7","8","9","10","J","Q","K","A"];
    return Math.max(0,deckRanks.filter(rank=>rankPower({rank,suit:card.suit},contract)>strength(card)).length-highCardsLeft(card.suit)-history.filter(x=>x.card.suit===card.suit&&rankPower(x.card,contract)>strength(card)).length);
  };
  const chanceOpponentHasHigher=card=>{
    const unknown=32-played.size-hand.length;
    const playedBy=[0,0,0,0];history.forEach(x=>playedBy[x.player]++);
    const opponentSlots=[0,1,2,3].filter(p=>teamOf(p)!==team).reduce((n,p)=>n+Math.max(0,8-playedBy[p]),0);
    const higher=unseenHigher(card);
    if(!unknown||!opponentSlots||!higher)return 0;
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
      score+=rank*1.2;
      if(rank>=6&&suitCount(card.suit)>1)score-=2.4*level;
      if(trump&&suitCount(card.suit)>=3)score+=1.1;
      if(points>=10&&rank<6)score-=points*.12;
      if(highCardsLeft(card.suit)===0&&rank>=5)score+=1.2;
      // Lead a controlled suit when its outstanding higher cards are already accounted for.
      if(rank===7&&unseenHigher(card)<=0)score+=1.8;
      // Estimate whether either opponent can still hold a higher card from unseen cards.
      score-=chanceOpponentHasHigher(card)*2.6;
      if(voidSuits.some((set,p)=>p%2!==team&&set.has(card.suit)))score+=.35;
    }else if(partnerWinning){
      score-=points*.7;
      score-=rank*1.35;
      if(wins)score-=2.2;
      if(trump)score-=1.5;
      // Keep a useful trump when partner already controls the trick.
      if(trump&&suitCount(card.suit)<=2)score-=1.0;
      if(card.suit===trick[0].card.suit)score-=.4;
    }else if(wins){
      // Take a valuable trick with the lowest card that wins it.
      score+=8+trickValue*.22;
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
    if(rank>=6&&suitCount(card.suit)>1)score-=level*(trickValue>=15?0.6:2.0);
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
