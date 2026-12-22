export const SUITS=["♣","♦","♥","♠"];
export const RANKS=["7","8","9","10","J","Q","K","A"];

export function createDeck(){
  const deck=SUITS.flatMap(suit=>RANKS.map(rank=>({suit,rank,id:`${rank}${suit}`})));
  assertUniqueCards(deck,32);
  return deck;
}

export function assertUniqueCards(cards, expectedCount=cards.length){
  const ids=cards.map(card=>card.id);
  if(cards.length!==expectedCount || new Set(ids).size!==ids.length){
    throw new Error(`Invalid deck: expected ${expectedCount} unique cards, received ${cards.length} cards and ${new Set(ids).size} unique IDs.`);
  }
  return true;
}

export function shuffle(deck){
  assertUniqueCards(deck,32);
  const a=[...deck];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}

export function dealInitial(dealer){
  // First pass: three cards to each player, starting left of the dealer.
  const deck=shuffle(createDeck());
  const hands=[[],[],[],[]];
  let p=(dealer+1)%4;
  for(let n=0;n<3;n++)for(let k=0;k<4;k++){hands[p].push(deck.shift());p=(p+1)%4;}
  assertUniqueCards([...hands.flat(),...deck],32);
  return {hands,deck};
}

export function dealSecondBatch(hands,deck,dealer){
  // Second pass: two more cards to each player before bidding begins.
  if(hands.some(hand=>hand.length!==3)) throw new Error('Second batch requires exactly three cards per player.');
  if(deck.length!==20) throw new Error(`Invalid deck before second batch: expected 20 cards, received ${deck.length}.`);
  let p=(dealer+1)%4;
  for(let n=0;n<2;n++)for(let k=0;k<4;k++){hands[p].push(deck.shift());p=(p+1)%4;}
  assertUniqueCards([...hands.flat(),...deck],32);
  return {hands,deck};
}

export function dealRemaining(hands,deck,dealer){
  let p=(dealer+1)%4;
  for(let n=0;n<3;n++)for(let k=0;k<4;k++){hands[p].push(deck.shift());p=(p+1)%4;}
  assertUniqueCards(hands.flat(),32);
  if(deck.length!==0)throw new Error(`Invalid remaining deck: ${deck.length} cards were not dealt.`);
  return hands;
}
