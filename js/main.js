import {dealInitial,dealSecondBatch,dealRemaining,shuffle,createDeck} from "./core/deck.js";
import {CONTRACTS,legalCards,trickWinnerIndex,scoreDeal,detectAnnouncements,resolveAnnouncements,hasBelote} from "./rules/rules.js";
import {chooseCard} from "./ai/bot.js";
import {loadSettings,saveSettings} from "./settings.js";
const $=id=>document.getElementById(id);
const GAME_STORAGE_KEY = "belot-premium-current-game-v1";
let state=loadSavedGame();
let settings=loadSettings();
let audioContext=null;
let announcementTimer=null;
function loadSavedGame(){try{const saved=JSON.parse(localStorage.getItem(GAME_STORAGE_KEY)||"null");if(saved){saved.pending=Array.isArray(saved.pending)?saved.pending.reduce((a,b)=>a+(Number(b)||0),0):(Number(saved.pending)||0);saved.announcedPlayers ||= [];saved.playerAnnouncements ||= [[],[],[],[]];saved.belotePoints ||= [0,0];saved.announcementPoints ||= [0,0];saved.multiplier ||= 1;}return saved;}catch{return null;}}
function saveGame(){try{if(state)localStorage.setItem(GAME_STORAGE_KEY,JSON.stringify(state));}catch{}}
const PLAYER_NAMES=['Ти','Ляв противник','Партньор','Десен противник'];
function announce(title,detail='',kind='info',duration=3200){
  const panel=$('gameAnnouncement');
  if(!panel)return;
  $('announcementTitle').textContent=title;
  $('announcementDetail').textContent=detail;
  panel.dataset.kind=kind;
  panel.classList.remove('show');void panel.offsetWidth;panel.classList.add('show');
  clearTimeout(announcementTimer);
  announcementTimer=setTimeout(()=>panel.classList.remove('show'),duration);
}
function playSound(type='card'){
  if(!settings.sound)return;
  try{
    const AudioCtor=window.AudioContext||window.webkitAudioContext;if(!AudioCtor)return;
    audioContext ||= new AudioCtor();if(audioContext.state==='suspended')audioContext.resume();
    const now=audioContext.currentTime,osc=audioContext.createOscillator(),gain=audioContext.createGain();
    const presets={card:[180,.055,'triangle'],deal:[260,.045,'sine'],bid:[520,.11,'sine'],trick:[390,.16,'triangle'],finish:[660,.24,'sine']};
    const [freq,duration,wave]=presets[type]||presets.card;osc.type=wave;osc.frequency.setValueAtTime(freq,now);
    if(type==='bid'||type==='finish')osc.frequency.exponentialRampToValueAtTime(freq*1.35,now+duration);
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.055,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(gain);gain.connect(audioContext.destination);osc.start(now);osc.stop(now+duration+.02);
  }catch{}
}
function showHome(){
  $('gameScreen').classList.add('hidden');
  $('homeScreen').classList.remove('hidden');
  const saved=loadSavedGame();
  const canContinue=!!(saved && Array.isArray(saved.hands) && saved.hands.length===4 && saved.phase && Array.isArray(saved.scores));
  $('continueGame').disabled=!canContinue;
  $('continueGame').classList.toggle('primary',canContinue);
  $('homeNewGame').classList.toggle('primary',!canContinue);
  $('continueDescription').textContent=canContinue?'Върни се към последната запазена игра':'Няма запазена игра';
}
function showGame(){ $('homeScreen').classList.add('hidden');$('gameScreen').classList.remove('hidden'); }

const settingControls={
  sound:$('settingSound'), music:$('settingMusic'),
  useHaveCall:$('settingHave'), forbidAllTrumpAfterContra:$('settingAllTrump'),
  difficulty:$('settingDifficulty')
};
function syncSettingsToUI(){
  for(const [key,control] of Object.entries(settingControls)) control.checked=typeof settings[key]==="boolean"?settings[key]:control.checked;
  settingControls.difficulty.value=settings.difficulty;
}
function openSettings(){syncSettingsToUI();$('settingsOverlay').classList.remove('hidden');$('closeSettings').focus();}
function closeSettings(){$('settingsOverlay').classList.add('hidden');const target=$('gameScreen').classList.contains('hidden') ? $('homeSettings') : $('settingsButton');target.focus();}
function updateSetting(key,value){settings={...settings,[key]:value};saveSettings(settings);$('settingsSaved').textContent='Настройките са запазени.';}
for(const [key,control] of Object.entries(settingControls)){
  control.addEventListener('change',()=>updateSetting(key,control.type==='checkbox'?control.checked:control.value));
}
$('settingsButton').addEventListener('click',openSettings);
$('homeSettings').addEventListener('click',openSettings);
$('closeSettings').addEventListener('click',closeSettings);
$('doneSettings').addEventListener('click',closeSettings);
$('settingsOverlay').addEventListener('click',event=>{if(event.target===$('settingsOverlay'))closeSettings();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('settingsOverlay').classList.contains('hidden'))closeSettings();});
async function start(){
  showGame();
  const dealer=state?(state.dealer+1)%4:0;
  const first=dealInitial(dealer);
  state={dealer,hands:first.hands,deck:first.deck,phase:"dealing3",bidder:(dealer+1)%4,passes:0,contract:null,declaringTeam:null,multiplier:1,contraTeam:null,trick:[],tricks:[],bidHistory:[],scores:state?.scores||[0,0],pending:state?.pending||0,turn:(dealer+1)%4,round:(state?.round||0)+1,announcedPlayers:[],announcementHands:null,announcementPoints:[0,0],belotePoints:[0,0],beloteState:[null,null,null,null],playerAnnouncements:[[],[],[],[]],belotePlayed:{}};
  render(); announce("НОВА РАЗДАЧА",`Раздаващ: ${PLAYER_NAMES[dealer]}`,"deal",1500); animateDeal("Раздават се първите 3 карти…");
  await sleep(2150);
  if(!state||state.phase!=="dealing3")return;
  const second=dealSecondBatch(state.hands,state.deck,state.dealer);
  state.hands=second.hands;state.deck=second.deck;state.phase="dealing2";render();animateDeal("Раздават се още 2 карти…");
  await sleep(2150);
  if(!state||state.phase!=="dealing2")return;
  state.phase="bidding";render();
  if(state.bidder!==0)setTimeout(botBid,2200);
}
function addBidHistory(player,contract,type=null){
  if(!Array.isArray(state.bidHistory))state.bidHistory=[];
  const text=type==="contra"?"КОНТРА":type==="recontra"?"РЕКОНТРА":contract?contract.label:"Пас";
  state.bidHistory.push({player,text,type: type || (contract?"contract":"pass"),kind:"bid"});
  announce(text,PLAYER_NAMES[player],type|| (contract?"bid":"pass"),3000);
}
function bid(contract){
  if(state.phase!=="bidding"||state.bidder!==0)return;
  if(contract && state.contract && contract.order<=state.contract.order)return;
  if(contract){state.contract=contract;state.declaringTeam=0;state.multiplier=1;state.contraTeam=null;state.passes=0;}
  else state.passes++;
  playSound(contract?"bid":"card");addBidHistory(0,contract);advanceBid();
}
function canContra(player){return !!state.contract && state.multiplier===1 && player%2!==state.declaringTeam;}
function canRecontra(player){return !!state.contract && state.multiplier===2 && player%2===state.declaringTeam;}
function counter(player,type){
  if(state.phase!=="bidding"||state.bidder!==player)return;
  if(type==="contra"&&!canContra(player))return;
  if(type==="recontra"&&!canRecontra(player))return;
  state.multiplier=type==="contra"?2:4;state.contraTeam=player%2;state.passes=0;
  addBidHistory(player,null,type);playSound("bid");advanceBid();
}
async function advanceBid(){
  render();
  if(state.passes>=3){
    if(!state.contract){announce("ВСИЧКИ ПАСУВАХА","Раздаването ще се повтори.","pass",2200);await sleep(2200);start();return;}
    state.phase="dealingFinal";state.hands=dealRemaining(state.hands,state.deck,state.dealer);state.announcementHands=state.hands.map(h=>h.map(c=>({...c})));state.playerAnnouncements=[[],[],[],[]];state.announcedPlayers=[];state.belotePoints=[0,0];state.belotePlayed={};state.turn=(state.dealer+1)%4;render();animateDeal("Раздават се последните 3 карти…");
    await sleep(2600);if(!state||state.phase!=="dealingFinal")return;
    state.phase="play";render();if(state.turn!==0)setTimeout(botPlay,1900);return;
  }
  state.bidder=(state.bidder+1)%4;render();if(state.bidder!==0)setTimeout(botBid,1900);
}
function botBid(){
  if(state.phase!=="bidding")return;
  const player=state.bidder;
  if(canContra(player)&&Math.random()<.12){counter(player,"contra");return;}
  if(canRecontra(player)&&Math.random()<.18){counter(player,"recontra");return;}
  const available=CONTRACTS.filter(c=>(!state.contract||c.order>state.contract.order)&&!(settings.forbidAllTrumpAfterContra&&state.multiplier>1&&c.mode==="all"));
  const pick=available.length&&Math.random()<.32?available[Math.floor(Math.random()*available.length)]:null;
  if(pick){state.contract=pick;state.declaringTeam=player%2;state.passes=0;}else state.passes++;
  addBidHistory(player,pick);advanceBid();
}
function play(card){if(state.phase!=="play"||state.turn!==0||state.trick.length>=4)return;const legal=legalCards(state.hands[0],state.trick,state.contract,0);if(!legal.some(c=>c.id===card.id))return;putCard(0,card);continuePlay();}
function announcePlayerCards(player,playedCard){
  if(state.announcedPlayers.includes(player))return;
  state.announcedPlayers.push(player);
  if(state.contract.mode==="no")return;
  const hand=state.announcementHands?.[player]||[];
  const declarations=detectAnnouncements(hand);
  const messages=declarations.map(a=>a.type==="sequence"?`${a.length===3?"ТЕРЦА":a.length===4?"КВАРТА":"КВИНТА"} ${a.suit} · ${a.points} т.`:`КАРЕ ${a.rank} · ${a.points} т.`);
  if(messages.length){
    state.playerAnnouncements ||= [[],[],[],[]];
    state.playerAnnouncements[player]=declarations;
    announce("АНОНС НА "+PLAYER_NAMES[player].toUpperCase(),messages.join("  •  "),"bid",4200);
  }
}
function handleBelote(player,card){
  if(!state.contract||state.contract.mode==="no")return;
  const hand=state.announcementHands?.[player]||[];
  const eligible=state.contract.mode==="all"?["♣","♦","♥","♠"]:[state.contract.suit];
  for(const suit of eligible){
    const hasQ=hand.some(c=>c.suit===suit&&c.rank==="Q"),hasK=hand.some(c=>c.suit===suit&&c.rank==="K");
    if(!hasQ||!hasK)continue;
    const key=`${player}:${suit}`;state.beloteState ||= [null,null,null,null];
    const played=(state.belotePlayed ||= {});
    if(card.suit===suit&&(card.rank==="Q"||card.rank==="K")){
      if(!played[key]){played[key]=1;state.belotePoints[player%2]=(state.belotePoints[player%2]||0)+20;state.bidHistory.push({player,text:`БЕЛОТ ${suit} · +20 т.`,type:"announcement",kind:"announcement"});announce("БЕЛОТ!",`${PLAYER_NAMES[player]} · ${suit} · +20 точки`,"bid",3600);return;}
      if(played[key]===1){played[key]=2;state.bidHistory.push({player,text:`РЕБЕЛОТ ${suit}`,type:"announcement",kind:"announcement"});announce("РЕБЕЛОТ!",`${PLAYER_NAMES[player]} · ${suit}`,"bid",3000);return;}
    }
  }
}
function putCard(player,card){
  const sourceSelector=player===0?`#hand0 [data-card-id="${card.id}"]`:player===1?".seat-left .avatar":player===2?".seat-top .avatar":".seat-right .avatar";
  const source=document.querySelector(sourceSelector);const sourceRect=source?.getBoundingClientRect();
  announcePlayerCards(player,card);handleBelote(player,card);
  state.hands[player]=state.hands[player].filter(c=>c.id!==card.id);state.trick.push({player,card});state.bidHistory.push({player,text:`Изигра ${card.rank}${card.suit}`,type:"cardplay",kind:"play"});state.turn=(player+1)%4;playSound("card");
  announce(`${PLAYER_NAMES[player]} ИЗИГРА`,`${card.rank}${card.suit}`,"card",2400);render();
  const target=document.querySelector(`#play${player} .card`);
  if(sourceRect&&target&&typeof target.animate==="function"){
    const targetRect=target.getBoundingClientRect();const dx=sourceRect.left+sourceRect.width/2-(targetRect.left+targetRect.width/2);const dy=sourceRect.top+sourceRect.height/2-(targetRect.top+targetRect.height/2);
    target.animate([{transform:`translate(${dx}px,${dy}px) scale(.82) rotate(-8deg)`,opacity:.65},{transform:"translate(0,0) scale(1) rotate(0)",opacity:1}],{duration:420,easing:"cubic-bezier(.2,.75,.2,1)"});
  }
}
async function continuePlay(){
  if(state.trick.length<4){if(state.turn!==0)setTimeout(botPlay,1250);return;}
  // Keep all four face-up cards on the table long enough to be read.
  state.turn=-1;render();
  const idx=trickWinnerIndex(state.trick,state.contract),winner=state.trick[idx].player;
  announce(`${PLAYER_NAMES[winner]} ПЕЧЕЛИ ВЗЯТКАТА`,`${state.trick[idx].card.rank}${state.trick[idx].card.suit} · ${state.tricks.length+1} от 8`,"trick",1800);
  await sleep(1800);
  if(!state||state.trick.length!==4||state.phase!=="play")return;
  state.tricks.push({cards:[...state.trick],winner});
  state.bidHistory.push({player:winner,text:`Спечели взятка ${state.tricks.length}`,type:"announcement",kind:"trick"});
  state.trick=[];state.turn=winner;playSound("trick");render();
  if(state.tricks.length===8){finish();return;}
  if(winner!==0)setTimeout(botPlay,1350);
}
function botPlay(){if(state.phase!=="play"||state.turn===0||state.trick.length>=4)return;const p=state.turn;const card=chooseCard(state.hands[p],state.trick,state.contract);putCard(p,card);continuePlay();}
function finish(){
  playSound("finish");
  const teamAnnouncements=[0,1].map(team=>(state.playerAnnouncements||[[],[],[],[]]).filter((_,player)=>player%2===team).flat());
  const resolved=state.contract.mode==="no"?{points:[0,0]}:resolveAnnouncements(teamAnnouncements,state.contract);
  state.announcementPoints=resolved.points;
  const result=scoreDeal({tricks:state.tricks,contract:state.contract,declaringTeam:state.declaringTeam,multiplier:state.multiplier,announcementPoints:resolved.points,belotePoints:state.belotePoints||[0,0]});
  state.scores[0]+=result.points[0];state.scores[1]+=result.points[1];
  const carried=Number(state.pending)||0;
  if(carried&&result.winner!==null)state.scores[result.winner]+=carried;
  state.pending=result.winner===null?(Number(result.carryToNextWinner)||0):0;
  state.lastResult={...result,announcementPoints:resolved.points,belotePoints:state.belotePoints||[0,0]};
  const a0=resolved.points[0]+(state.belotePoints?.[0]||0),a1=resolved.points[1]+(state.belotePoints?.[1]||0);
  state.matchWinner=(!result.capot && (state.scores[0]>=151||state.scores[1]>=151))?(state.scores[0]===state.scores[1]?null:state.scores[0]>state.scores[1]?0:1):null;
  state.phase=state.matchWinner===null?"finished":"matchFinished";
  const summary=`${result.points[0]} : ${result.points[1]} точки · Анонси ${a0}:${a1}${result.capot?" · КАПО":""}${state.multiplier===2?" · КОНТРА":state.multiplier===4?" · РЕКОНТРА":""}`;
  $("status").textContent=`Раздаването приключи. ${summary}`;
  announce(state.matchWinner===null?"КРАЙ НА РАЗДАВАНЕТО":`ПОБЕДА: ${state.matchWinner===0?"ТИ + ПАРТНЬОР":"ПРОТИВНИЦИТЕ"}`,summary,"finish",5500);render();
  $("turnActions").innerHTML=state.matchWinner===null?'<button id="next">Следващо раздаване</button>':'<button id="next">Нова игра</button>';$("turnActions").classList.remove("hidden");$("next").onclick=()=>{if(state.matchWinner!==null){state=null;start();}else start();};
}
function animateDeal(message){
  const deck=$("deckVisual"),label=$("dealMessage");
  deck.classList.add("dealing");label.textContent=message;label.classList.add("visible");playSound("deal");
  const deckRect=deck.getBoundingClientRect();
  const originX=deckRect.left+deckRect.width/2;
  const originY=deckRect.top+deckRect.height/2;
  const hands=[0,1,2,3].map(player=>Array.from(document.querySelectorAll(player===0?"#hand0 .card":`#hand${player} .back`)));
  let sequence=0;
  const firstCard=state.phase==="dealing2"?3:state.phase==="dealingFinal"?5:0;
  const batchSize=state.phase==="dealing2"?2:3;
  const maxCards=batchSize;
  const reducedMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const dealOrder=Array.from({length:4},(_,offset)=>(state.dealer+1+offset)%4);
  for(let cardIndex=0;cardIndex<maxCards;cardIndex++){
    for(const player of dealOrder){
      const el=hands[player][firstCard+cardIndex];if(!el)continue;
      el.classList.remove("deal-enter");
      const rect=el.getBoundingClientRect();
      const dx=originX-(rect.left+rect.width/2);
      const dy=originY-(rect.top+rect.height/2);
      const delay=sequence*105;
      if(!reducedMotion&&typeof el.animate==="function"){
        el.animate([
          {opacity:0,transform:`translate(${dx}px,${dy}px) scale(.72) rotate(-12deg)`,filter:"brightness(1.35)"},
          {opacity:1,transform:"translate(0,0) scale(1) rotate(0deg)",filter:"brightness(1)"}
        ],{duration:430,delay,easing:"cubic-bezier(.18,.72,.22,1)",fill:"both"});
      }else{
        el.style.setProperty("--deal-delay",`${delay}ms`);
        void el.offsetWidth;el.classList.add("deal-enter");
      }
      sequence++;
    }
  }
  const duration=Math.max(1500,(sequence-1)*105+480);
  window.setTimeout(()=>{deck.classList.remove("dealing");label.classList.remove("visible");},duration);
}
function render(){if(!state)return;saveGame();document.querySelectorAll(".seat,.player-label").forEach(el=>el.classList.remove("active-seat"));const activeSeat=state.phase==="bidding"?state.bidder:state.phase==="play"?state.turn:-1;const seatId=activeSeat===0?".player-label":activeSeat===1?".seat-left":activeSeat===2?".seat-top":activeSeat===3?".seat-right":null;if(seatId)document.querySelector(seatId)?.classList.add("active-seat");$("score0").textContent=state.scores[0];$("score1").textContent=state.scores[1];$("roundInfo").textContent=`РАЗДАВАНЕ ${state.round}`;$("phase").textContent=(state.phase==="dealing3"||state.phase==="dealing2"||state.phase==="dealingFinal")?"РАЗДАВАНЕ":state.phase==="bidding"?"НАДДАВАНЕ":state.phase==="play"?"РАЗИГРАВАНЕ":state.phase==="matchFinished"?"ПОБЕДА":"КРАЙ";$("contract").textContent=state.contract?.label||"—";for(let p=0;p<4;p++){const h=$("hand"+p);h.innerHTML="";if(p===0){state.hands[p].forEach(c=>{const el=cardEl(c);const isMyTurn=state.phase==="play"&&state.turn===0;const legal=isMyTurn&&legalCards(state.hands[0],state.trick,state.contract,0).some(x=>x.id===c.id);if(isMyTurn&&!legal){el.classList.add("unplayable");el.setAttribute("aria-disabled","true");el.tabIndex=-1;el.onclick=null;}else if(isMyTurn){el.setAttribute("role","button");el.tabIndex=0;el.onclick=()=>play(c);el.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();play(c);}};}else{el.style.opacity="1";el.onclick=null;}h.append(el);});}else{h.innerHTML=Array.from({length:state.hands[p].length},()=>'<div class="back"></div>').join("");}$("count"+p).textContent=`${state.hands[p].length} карти`;}
$("deckVisual").style.opacity=state.phase==="bidding"?".32":".12";for(let p=0;p<4;p++){$("play"+p).innerHTML="";const item=state.trick.find(x=>x.player===p);if(item)$("play"+p).append(cardEl(item.card));}
const log=$("biddingLog"),entries=$("biddingEntries");
log.classList.toggle("hidden",!state.bidHistory?.length);log.querySelector("strong").textContent=state.phase==="bidding"?"История на наддаването":"История на играта";
entries.innerHTML="";
(state.bidHistory||[]).forEach(entry=>{const li=document.createElement("li");const who=document.createElement("span");who.textContent=PLAYER_NAMES[entry.player];const what=document.createElement("b");what.className=entry.type;what.textContent=entry.text;li.append(who,what);entries.append(li);});
$("bidding").classList.toggle("hidden",state.phase!=="bidding"||state.bidder!==0);$("turnActions").classList.toggle("hidden",state.phase!=="play"||state.turn!==0);if(state.phase==="bidding"&&state.bidder===0){$("status").textContent="Твой ред за наддаване.";const box=$("bidButtons");box.innerHTML="";CONTRACTS.forEach(c=>{const b=document.createElement("button");b.textContent=c.label;b.disabled=(!!state.contract&&c.order<=state.contract.order)||(!!settings.forbidAllTrumpAfterContra&&state.multiplier>1&&c.mode==="all");b.title=b.disabled?"Трябва да избереш по-висок договор.":"Избери този договор.";b.onclick=()=>bid(c);box.append(b);});const pass=document.createElement("button");pass.textContent="Пас";pass.className="ghost";pass.onclick=()=>bid(null);box.append(pass);if(canContra(0)){const contra=document.createElement("button");contra.textContent="Контра";contra.onclick=()=>counter(0,"contra");box.append(contra);}if(canRecontra(0)){const recontra=document.createElement("button");recontra.textContent="Реконтра";recontra.onclick=()=>counter(0,"recontra");box.append(recontra);}}else if(state.phase==="dealing3"||state.phase==="dealing2"||state.phase==="dealingFinal"){ $("status").textContent="Картите се раздават…"; }else if(state.phase==="play"&&state.turn===0){$("status").textContent="Твой ред. Избери карта."; }else if(state.phase==="play")$("status").textContent="Компютърът мисли…";else if(state.phase==="finished"||state.phase==="matchFinished"){$("turnActions").innerHTML=state.matchWinner===null?'<button id="next">Следващо раздаване</button>':'<button id="next">Нова игра</button>';$("turnActions").classList.remove("hidden");$("next").onclick=()=>{if(state.matchWinner!==null){state=null;start();}else start();};}}
function cardEl(c){const el=document.createElement("div");el.dataset.cardId=c.id;el.className="card"+(["♥","♦"].includes(c.suit)?" red":"");el.innerHTML=`<span class="corner">${c.rank}<br>${c.suit}</span><span>${c.rank}</span><span class="suit">${c.suit}</span>`;return el;}
$("homeNewGame").addEventListener("click",()=>{state=null;start();});
$("continueGame").addEventListener("click",()=>{const saved=loadSavedGame();if(!saved)return;state=saved;showGame();render();if(state.phase==="bidding"&&state.bidder!==0)setTimeout(botBid,2200);else if(state.phase==="play"&&state.trick?.length===4)setTimeout(continuePlay,250);else if(state.phase==="play"&&state.turn!==0)setTimeout(botPlay,1800);else if(state.phase==="dealing3"||state.phase==="dealing2")start();else if(state.phase==="dealingFinal"){state.announcementHands ||= state.hands.map(h=>h.map(c=>({...c})));state.playerAnnouncements ||= [[],[],[],[]];state.announcedPlayers ||= [];state.belotePoints ||= [0,0];state.belotePlayed ||= {};state.phase="play";render();if(state.turn!==0)setTimeout(botPlay,1800);}});
$("multiplayerButton").addEventListener("click",()=>alert("Мултиплейър режимът ще бъде добавен в следваща версия."));
$("mainMenuButton").addEventListener("click",showHome);
showHome();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) { navigator.serviceWorker.register("./service-worker.js").catch(()=>{}); }
