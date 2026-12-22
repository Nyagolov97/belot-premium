export const SUITS=["♣","♦","♥","♠"];
export const RANKS=["7","8","9","10","J","Q","K","A"];
export function createDeck(){return SUITS.flatMap(s=>RANKS.map(r=>({suit:s,rank:r,id:`${r}${s}`})));}
export function shuffle(deck){const a=[...deck];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function dealInitial(dealer){const deck=shuffle(createDeck());const hands=[[],[],[],[]];let p=(dealer+1)%4;for(let n=0;n<5;n++)for(let k=0;k<4;k++){hands[p].push(deck.shift());p=(p+1)%4;}return {hands,deck};}
export function dealRemaining(hands,deck,dealer){let p=(dealer+1)%4;for(let n=0;n<3;n++)for(let k=0;k<4;k++){hands[p].push(deck.shift());p=(p+1)%4;}return hands;}
