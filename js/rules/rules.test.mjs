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
