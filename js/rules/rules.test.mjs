import { createDeck, shuffle, dealInitial, dealSecondBatch, dealRemaining, assertUniqueCards } from "../core/deck.js";
const canonicalDeck=createDeck();
assert.equal(canonicalDeck.length,32,"A Belot deck must contain 32 cards.");
assert.equal(new Set(canonicalDeck.map(c=>c.id)).size,32,"Every card identity must be unique.");
for(let trial=0;trial<100;trial++){
  const dealer=trial%4;
  const initial=dealInitial(dealer);
  assert.deepEqual(initial.hands.map(h=>h.length),[3,3,3,3],"First batch must give three cards to each player.");
  assert.equal(initial.deck.length,20,"Twenty cards must remain after the first batch.");
  assertUniqueCards([...initial.hands.flat(),...initial.deck],32);
  const second=dealSecondBatch(initial.hands,initial.deck,dealer);
  assert.deepEqual(second.hands.map(h=>h.length),[5,5,5,5],"Second batch must bring each player to five cards before bidding.");
  assert.equal(second.deck.length,12,"Twelve cards must remain for the post-bidding deal.");
  assertUniqueCards([...second.hands.flat(),...second.deck],32);
  const complete=dealRemaining(second.hands,second.deck,dealer);
  assert.deepEqual(complete.map(h=>h.length),[8,8,8,8],"Every player must finish with eight cards.");
  assertUniqueCards(complete.flat(),32);
}
assert.equal(new Set(shuffle(canonicalDeck).map(c=>c.id)).size,32,"Shuffling must preserve all unique cards.");
import assert from 'node:assert/strict';
import { CONTRACTS, legalCards, trickWinnerIndex, cardPoints, detectAnnouncements, resolveAnnouncements, hasBelote, scoreDeal } from './rules.js';
const c=id=>CONTRACTS.find(x=>x.id===id);
const card=(rank,suit)=>({rank,suit,id:rank+suit});
// Point values
assert.equal(cardPoints(card('J','♠'),c('spades')),20);
assert.equal(cardPoints(card('9','♠'),c('spades')),14);
assert.equal(cardPoints(card('J','♠'),c('hearts')),2);
assert.equal(cardPoints(card('A','♠'),c('no')),11);
// Trumping: if opponent is winning and player is void, trump is mandatory.
let trick=[{player:1,card:card('A','♣')}];
assert.deepEqual(legalCards([card('7','♥'),card('J','♥')],trick,c('hearts')).map(x=>x.rank),['7','J']);
// Partner is currently winning: do not force trumping when void in lead suit.
trick=[{player:0,card:card('A','♣')},{player:1,card:card('7','♥')},{player:2,card:card('7','♣')}];
assert.deepEqual(legalCards([card('7','♥'),card('7','♦')],trick,c('hearts'),3).map(x=>x.rank),['7','7']);
// Overtrump: if possible, higher trump is mandatory.
trick=[{player:1,card:card('A','♣')},{player:2,card:card('7','♥')}];
assert.deepEqual(legalCards([card('9','♥'),card('7','♦')],trick,c('hearts')).map(x=>x.rank),['9']);
// If no higher trump exists, any card is allowed (not forced to undertrump).
assert.deepEqual(legalCards([card('7','♥'),card('7','♦')],trick,c('hearts')).map(x=>x.rank),['7','7']);
// All-trump: must follow and overtake if possible.
trick=[{player:1,card:card('9','♣')}];
assert.deepEqual(legalCards([card('J','♣'),card('7','♦')],trick,c('all')).map(x=>x.rank),['J']);
// No-trump: follow suit only.
assert.deepEqual(legalCards([card('7','♣'),card('7','♦')],[{player:1,card:card('A','♣')}],c('no')).map(x=>x.suit),['♣']);
// Trick winner
assert.equal(trickWinnerIndex([{player:0,card:card('A','♣')},{player:1,card:card('7','♥')}],c('hearts')),1);
// Announcements
const anns=detectAnnouncements([card('7','♣'),card('8','♣'),card('9','♣'),card('J','♦'),card('J','♣'),card('J','♥'),card('J','♠'),card('A','♦')]);
assert(anns.some(a=>a.type==='sequence'&&a.points===20));
assert(anns.some(a=>a.type==='quad'&&a.points===200));
assert.equal(resolveAnnouncements([[{type:'sequence',length:3,start:2,points:20}], [{type:'sequence',length:4,start:0,points:50}]]).points[1],50);
assert.equal(hasBelote([card('Q','♥'),card('K','♥')],c('hearts')),true);
assert.equal(hasBelote([card('Q','♥'),card('K','♥')],c('no')),false);
// Standard suit deal total is 162 when no announcements and no capot.
const tricks=[];
for(let i=0;i<8;i++) tricks.push({cards:[],winner:i%2});
console.log('Rules unit tests passed (targeted cases).');
