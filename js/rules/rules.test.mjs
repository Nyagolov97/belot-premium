import { createDeck, shuffle, dealInitial, dealSecondBatch, dealRemaining, assertUniqueCards, nextSeat } from "../core/deck.js";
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
import { CONTRACTS, legalCards, trickWinnerIndex, cardPoints, detectAnnouncements, resolveAnnouncements, hasBelote, scoreDeal, sortHand } from './rules.js';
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

// Hand order: suit groups in ♣ ♦ ♥ ♠ order, weakest first and strongest at the right within each suit.
const mixed=[card('7','♠'),card('A','♣'),card('J','♥'),card('9','♥'),card('10','♣'),card('A','♦')];
assert.deepEqual(sortHand(mixed,c('hearts')).map(x=>x.rank+x.suit),['10♣','A♣','A♦','9♥','J♥','7♠']);
assert.deepEqual(sortHand(mixed,c('all')).map(x=>x.rank+x.suit),['10♣','A♣','A♦','9♥','J♥','7♠']);
// Build eight valid tricks with 162 raw points in a suit contract.
const fullDeck=['7','8','9','10','J','Q','K','A'].flatMap(rank=>['♣','♦','♥','♠'].map(suit=>card(rank,suit)));
const makeTricks=(winnerPattern)=>Array.from({length:8},(_,i)=>({winner:winnerPattern[i],cards:fullDeck.slice(i*4,i*4+4).map((x,j)=>({player:j,card:x}))}));
const scored=scoreDeal({tricks:makeTricks([0,1,0,1,0,1,0,1]),contract:c('hearts'),declaringTeam:0});
assert.equal(scored.raw[0]+scored.raw[1],162);
assert.equal(scored.points[0]+scored.points[1],16);
assert.throws(()=>scoreDeal({tricks:[],contract:c('hearts'),declaringTeam:0}),/exactly eight/);
console.log('Sort and scoring tests passed.');

const noTrump=scoreDeal({tricks:makeTricks([0,1,0,1,0,1,0,1]),contract:c('no'),declaringTeam:0});
assert.equal(noTrump.raw[0]+noTrump.raw[1],260);
const tieTricks=Array.from({length:8},(_,i)=>({winner:i===0?1:0,cards:Array.from({length:4},(_,j)=>({player:j,card:card(i===0&&j===0?'10':'7',i===0&&j===0?'♦':'♣')}))}));
const tied=scoreDeal({tricks:tieTricks,contract:c('hearts'),declaringTeam:0});
assert.equal(tied.raw[0],tied.raw[1]);
assert.equal(tied.points[1],tied.rounded[1]);
assert.equal(tied.carry[0],tied.rounded[0]);

const allTrump=scoreDeal({tricks:makeTricks([0,1,0,1,0,1,0,1]),contract:c('all'),declaringTeam:0});
assert.equal(allTrump.raw[0]+allTrump.raw[1],258);
const capotTricks=makeTricks([0,0,0,0,0,0,0,0]);
const capotScore=scoreDeal({tricks:capotTricks,contract:c('hearts'),declaringTeam:0});
assert.equal(capotScore.capot,true);
assert.equal(capotScore.raw[0]+capotScore.raw[1],252);

const carryAward=scoreDeal({tricks:makeTricks([0,0,0,0,0,0,0,0]),contract:c('hearts'),declaringTeam:0,pendingPoints:tied.carry});
assert.equal(carryAward.points[0],carryAward.rounded[0]+tied.carry[0]);

// Seven and eight quads are not valid announcements; scored quads remain valid.
const quadSeven=detectAnnouncements(['♣','♦','♥','♠'].map(s=>card('7',s)));
const quadEight=detectAnnouncements(['♣','♦','♥','♠'].map(s=>card('8',s)));
assert.equal(quadSeven.some(a=>a.type==='quad'),false);
assert.equal(quadEight.some(a=>a.type==='quad'),false);
assert.equal(detectAnnouncements(['♣','♦','♥','♠'].map(s=>card('J',s))).find(a=>a.type==='quad').points,200);
console.log('Quad announcement exclusions passed.');

import { chooseCard, chooseBid } from '../ai/bot.js';
const aiContract=c('hearts');
const aiHand=[card('7','♣'),card('8','♣'),card('A','♦'),card('Q','♥'),card('K','♥')];
const aiLead=chooseCard(aiHand,[],aiContract,{player:1,difficulty:'expert'});
assert(aiHand.some(x=>x.id===aiLead.id),'AI must select a card from its hand.');
const bidChoice=chooseBid([card('J','♥'),card('9','♥'),card('A','♥'),card('K','♥'),card('Q','♥')],CONTRACTS);
assert(bidChoice&&bidChoice.mode==='trump','AI should recognize a strong five-card trump holding.');
console.log('AI decision tests passed.');


assert.deepEqual([0,1,2,3].map(nextSeat),[3,0,1,2], 'Seat order must move counterclockwise: bottom → right → top → left.');
for(let dealer=0;dealer<4;dealer++){
  const first=dealInitial(dealer);
  const second=dealSecondBatch(first.hands,first.deck,dealer);
  const complete=dealRemaining(second.hands,second.deck,dealer);
  assert.deepEqual(complete.map(hand=>hand.length),[8,8,8,8]);
}
console.log('Counterclockwise seat and deal rotation tests passed.');
