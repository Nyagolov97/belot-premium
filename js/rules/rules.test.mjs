import assert from 'node:assert/strict';
import { createDeck, shuffle, dealInitial, dealSecondBatch, dealRemaining, assertUniqueCards } from '../core/deck.js';
import { CONTRACTS, legalCards, trickWinnerIndex, cardPoints, detectAnnouncements, resolveAnnouncements, hasBelote, scoreDeal } from './rules.js';
const c=id=>CONTRACTS.find(x=>x.id===id);
const card=(rank,suit)=>({rank,suit,id:`${rank}${suit}`});

// Deck integrity and staged dealing.
const canonicalDeck=createDeck();
assert.equal(canonicalDeck.length,32);
assert.equal(new Set(canonicalDeck.map(x=>x.id)).size,32);
for(let trial=0;trial<100;trial++){
  const dealer=trial%4, first=dealInitial(dealer);
  assert.deepEqual(first.hands.map(h=>h.length),[3,3,3,3]);
  assert.equal(first.deck.length,20);
  assertUniqueCards([...first.hands.flat(),...first.deck],32);
  const second=dealSecondBatch(first.hands,first.deck,dealer);
  assert.deepEqual(second.hands.map(h=>h.length),[5,5,5,5]);
  assert.equal(second.deck.length,12);
  const complete=dealRemaining(second.hands,second.deck,dealer);
  assert.deepEqual(complete.map(h=>h.length),[8,8,8,8]);
  assertUniqueCards(complete.flat(),32);
}
assert.equal(new Set(shuffle(canonicalDeck).map(x=>x.id)).size,32);

// Card powers and points.
assert.equal(cardPoints(card('J','♠'),c('spades')),20);
assert.equal(cardPoints(card('9','♠'),c('spades')),14);
assert.equal(cardPoints(card('J','♠'),c('hearts')),2);
assert.equal(cardPoints(card('A','♠'),c('no')),11);

// Following suit, trumping, overtrumping and partner protection.
let trick=[{player:1,card:card('A','♣')}];
assert.deepEqual(legalCards([card('7','♥'),card('J','♥')],trick,c('hearts'),2).map(x=>x.rank),['7','J']);
trick=[{player:1,card:card('A','♣')},{player:2,card:card('7','♥')},{player:3,card:card('7','♣')}];
assert.deepEqual(legalCards([card('7','♥'),card('7','♦')],trick,c('hearts'),0).map(x=>x.rank),['7','7']);
trick=[{player:1,card:card('A','♣')},{player:2,card:card('7','♥')}];
assert.deepEqual(legalCards([card('9','♥'),card('7','♦')],trick,c('hearts'),3).map(x=>x.rank),['9']);
assert.deepEqual(legalCards([card('7','♥'),card('7','♦')],trick,c('hearts'),3).map(x=>x.rank),['7','7']);
trick=[{player:1,card:card('9','♣')}];
assert.deepEqual(legalCards([card('J','♣'),card('7','♦')],trick,c('all'),2).map(x=>x.rank),['J']);
assert.deepEqual(legalCards([card('7','♣'),card('7','♦')],[{player:1,card:card('A','♣')}],c('no'),2).map(x=>x.suit),['♣']);
assert.equal(trickWinnerIndex([{player:0,card:card('A','♣')},{player:1,card:card('7','♥')}],c('hearts')),1);

// Announcement detection and comparison.
let anns=detectAnnouncements([card('7','♣'),card('8','♣'),card('9','♣'),card('J','♦'),card('J','♣'),card('J','♥'),card('J','♠'),card('A','♦')]);
assert(anns.some(a=>a.type==='sequence'&&a.length===3&&a.points===20));
assert(anns.some(a=>a.type==='quad'&&a.rank==='J'&&a.points===200));
assert(!detectAnnouncements(['7','8','9','10'].map(r=>card(r,'♦')).concat(['7','8','9','10'].map(r=>card(r,'♣')))).some(a=>a.type==='quad'));
let resolved=resolveAnnouncements([[{type:'sequence',length:3,start:0,end:2,points:20,suit:'♣',cards:['7♣','8♣','9♣']}],[{type:'sequence',length:4,start:0,end:3,points:50,suit:'♦',cards:['7♦','8♦','9♦','10♦']}]],c('hearts'));
assert.deepEqual(resolved.points,[0,50]);
resolved=resolveAnnouncements([[{type:'sequence',length:3,start:0,end:2,points:20,suit:'♣',cards:['7♣','8♣','9♣']}],[{type:'sequence',length:3,start:0,end:2,points:20,suit:'♦',cards:['7♦','8♦','9♦']}]],c('hearts'));
assert.deepEqual(resolved.points,[0,0]);
resolved=resolveAnnouncements([[{type:'sequence',length:3,start:0,end:2,points:20,suit:'♥',cards:['7♥','8♥','9♥']}],[{type:'sequence',length:3,start:0,end:2,points:20,suit:'♦',cards:['7♦','8♦','9♦']}]],c('hearts'));
assert.deepEqual(resolved.points,[20,0]);
assert.equal(hasBelote([card('Q','♥'),card('K','♥')],c('hearts')),true);
assert.equal(hasBelote([card('Q','♥'),card('K','♥')],c('no')),false);
assert.equal(hasBelote([card('Q','♠'),card('K','♠')],c('all')),true);

// Score API exposes both pending aliases for backward compatibility.
const emptyTricks=Array.from({length:8},(_,i)=>({cards:[],winner:i%2}));
const score=scoreDeal({tricks:emptyTricks,contract:c('hearts'),declaringTeam:0});
assert.equal(typeof score.carryToNextWinner,'number');
assert.equal(score.pending,score.carryToNextWinner);
// Settings migration preserves the old checkbox value under the canonical key.
const previousLocalStorage=globalThis.localStorage;
let storedSettings=JSON.stringify({noRunFromContra:true});
globalThis.localStorage={getItem:()=>storedSettings,setItem:(_key,value)=>{storedSettings=value;}};
const {loadSettings}=await import('../settings.js');
assert.equal(loadSettings().forbidAllTrumpAfterContra,true);
globalThis.localStorage=previousLocalStorage;
console.log('All deck, dealing, legal-move, announcement, settings-migration and scoring tests passed.');
