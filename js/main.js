import {dealInitial,dealSecondBatch,dealRemaining,shuffle,createDeck} from "./core/deck.js";
import {CONTRACTS,legalCards,trickWinnerIndex,scoreDeal} from "./rules/rules.js";
import {chooseCard} from "./ai/bot.js";
import {loadSettings,saveSettings} from "./settings.js";
const $=id=>document.getElementById(id);
const GAME_STORAGE_KEY = "belot-premium-current-game-v1";
let state=loadSavedGame();
let settings=loadSettings();
let audioContext=null;
let announcementTimer=null;
function loadSavedGame(){try{return JSON.parse(localStorage.getItem(GAME_STORAGE_KEY)||"null");}catch{return null;}}
function saveGame(){try{if(state)localStorage.setItem(GAME_STORAGE_KEY,JSON.stringify(state));}catch{}}
const PLAYER_NAMES=['Ти','Ляв противник','Партньор','Десен противник'];
function announce(title,detail='',kind='info',duration=1900){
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
  state={dealer,hands:first.hands,deck:first.deck,phase:"dealing3",bidder:(dealer+1)%4,passes:0,contract:null,declaringTeam:null,multiplier:1,trick:[],tricks:[],bidHistory:[],scores:state?.scores||[0,0],pending:state?.pending||[0,0],turn:(dealer+1)%4,round:(state?.round||0)+1};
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
function addBidHistory(player,contract){
  if(!Array.isArray(state.bidHistory))state.bidHistory=[];
  state.bidHistory.push({player,text:contract?contract.label:"Пас",type:contract?"contract":"pass"});
  announce(contract?contract.label.toUpperCase():"ПАС",PLAYER_NAMES[player],contract?"bid":"pass",1750);
}
function bid(contract){if(state.phase!=="bidding"||state.bidder!==0)return;playSound(contract?"bid":"card");if(contract){if(state.contract&&contract.order<=state.contract.order)return;state.contract=contract;state.declaringTeam=0;state.passes=0;}else state.passes++;addBidHistory(0,contract);advanceBid();}
async function advanceBid(){
  render();
  if(state.passes>=3){
    if(!state.contract){$("status").textContent="Всички пасуваха. Раздаването се повтаря.";await sleep(1800);start();return;}
    state.phase="dealingFinal";state.hands=dealRemaining(state.hands,state.deck,state.dealer);state.turn=(state.dealer+1)%4;render();animateDeal("Раздават се последните 3 карти…");
    await sleep(2150);
    if(!state||state.phase!=="dealingFinal")return;
    state.phase="play";render();if(state.turn!==0)setTimeout(botPlay,2200);return;
  }
  state.bidder=(state.bidder+1)%4;render();if(state.bidder!==0)setTimeout(botBid,2200);
}
function botBid(){if(state.phase!=="bidding")return;const available=CONTRACTS.filter(c=>!state.contract||c.order>state.contract.order);const pick=available.length&&Math.random()<.32?available[Math.floor(Math.random()*available.length)]:null;if(pick){state.contract=pick;state.declaringTeam=state.bidder%2;state.passes=0;}else state.passes++;addBidHistory(state.bidder,pick);advanceBid();}
function play(card){if(state.phase!=="play"||state.turn!==0)return;const legal=legalCards(state.hands[0],state.trick,state.contract,0);if(!legal.some(c=>c.id===card.id))return;putCard(0,card);continuePlay();}
function putCard(player,card){state.hands[player]=state.hands[player].filter(c=>c.id!==card.id);state.trick.push({player,card});state.turn=(player+1)%4;playSound("card");announce(`${PLAYER_NAMES[player]} изигра`,`${card.rank}${card.suit}`,"card",950);render();}
function continuePlay(){if(state.trick.length<4){if(state.turn!==0)setTimeout(botPlay,1250);return;}const idx=trickWinnerIndex(state.trick,state.contract),winner=state.trick[idx].player;state.tricks.push({cards:[...state.trick],winner});state.trick=[];state.turn=winner;playSound("trick");announce(`${PLAYER_NAMES[winner]} печели взятката`,`${state.tricks.length} от 8 взятки`,"trick",1550);render();if(state.tricks.length===8){finish();return;}if(winner!==0)setTimeout(botPlay,1350);}
function botPlay(){if(state.phase!=="play"||state.turn===0)return;const p=state.turn;const card=chooseCard(state.hands[p],state.trick,state.contract);putCard(p,card);continuePlay();}
function finish(){playSound("finish");const result=scoreDeal({tricks:state.tricks,contract:state.contract,declaringTeam:state.declaringTeam,multiplier:state.multiplier});state.scores[0]+=result.points[0];state.scores[1]+=result.points[1];state.pending=result.pending;$("status").textContent=`Раздаването приключи. Точки: ${result.points[0]} : ${result.points[1]}${result.capot?" · КАПО":""}.`;state.phase="finished";announce("КРАЙ НА РАЗДАВАНЕТО",`${result.points[0]} : ${result.points[1]} точки`,"finish",2600);render();$("turnActions").innerHTML='<button id="next">Следващо раздаване</button>'; $("turnActions").classList.remove("hidden");$("next").onclick=start;}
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
function render(){if(!state)return;saveGame();document.querySelectorAll(".seat,.player-label").forEach(el=>el.classList.remove("active-seat"));const activeSeat=state.phase==="bidding"?state.bidder:state.phase==="play"?state.turn:-1;const seatId=activeSeat===0?".player-label":activeSeat===1?".seat-left":activeSeat===2?".seat-top":activeSeat===3?".seat-right":null;if(seatId)document.querySelector(seatId)?.classList.add("active-seat");$("score0").textContent=state.scores[0];$("score1").textContent=state.scores[1];$("roundInfo").textContent=`РАЗДАВАНЕ ${state.round}`;$("phase").textContent=(state.phase==="dealing3"||state.phase==="dealing2"||state.phase==="dealingFinal")?"РАЗДАВАНЕ":state.phase==="bidding"?"НАДДАВАНЕ":state.phase==="play"?"РАЗИГРАВАНЕ":"КРАЙ";$("contract").textContent=state.contract?.label||"—";for(let p=0;p<4;p++){const h=$("hand"+p);h.innerHTML="";if(p===0){state.hands[p].forEach(c=>{const el=cardEl(c);const isMyTurn=state.phase==="play"&&state.turn===0;const legal=isMyTurn&&legalCards(state.hands[0],state.trick,state.contract,0).some(x=>x.id===c.id);if(isMyTurn&&!legal){el.classList.add("unplayable");el.setAttribute("aria-disabled","true");el.tabIndex=-1;el.onclick=null;}else if(isMyTurn){el.setAttribute("role","button");el.tabIndex=0;el.onclick=()=>play(c);el.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();play(c);}};}else{el.style.opacity="1";el.onclick=null;}h.append(el);});}else{h.innerHTML=Array.from({length:state.hands[p].length},()=>'<div class="back"></div>').join("");}$("count"+p).textContent=`${state.hands[p].length} карти`;}
$("deckVisual").style.opacity=state.phase==="bidding"?".32":".12";for(let p=0;p<4;p++){$("play"+p).innerHTML="";const item=state.trick.find(x=>x.player===p);if(item)$("play"+p).append(cardEl(item.card));}
const log=$("biddingLog"),entries=$("biddingEntries");
log.classList.toggle("hidden",!state.bidHistory?.length);
entries.innerHTML="";
(state.bidHistory||[]).forEach(entry=>{const li=document.createElement("li");li.innerHTML=`<span>${PLAYER_NAMES[entry.player]}</span><b class="${entry.type}">${entry.text}</b>`;entries.append(li);});
$("bidding").classList.toggle("hidden",state.phase!=="bidding"||state.bidder!==0);$("turnActions").classList.toggle("hidden",state.phase!=="play"||state.turn!==0);if(state.phase==="bidding"&&state.bidder===0){$("status").textContent="Твой ред за наддаване.";const box=$("bidButtons");box.innerHTML="";CONTRACTS.forEach(c=>{const b=document.createElement("button");b.textContent=c.label;b.disabled=!!state.contract&&c.order<=state.contract.order;b.title=b.disabled?"Трябва да избереш по-висок договор.":"Избери този договор.";b.onclick=()=>bid(c);box.append(b);});const pass=document.createElement("button");pass.textContent="Пас";pass.className="ghost";pass.onclick=()=>bid(null);box.append(pass);}else if(state.phase==="dealing3"||state.phase==="dealing2"||state.phase==="dealingFinal"){ $("status").textContent="Картите се раздават…"; }else if(state.phase==="play"&&state.turn===0){$("status").textContent="Твой ред. Избери карта."; }else if(state.phase==="play")$("status").textContent="Компютърът мисли…";else if(state.phase==="finished"){$("turnActions").innerHTML='<button id="next">Следващо раздаване</button>';$("turnActions").classList.remove("hidden");$("next").onclick=start;}}
function cardEl(c){const el=document.createElement("div");el.className="card"+(["♥","♦"].includes(c.suit)?" red":"");el.innerHTML=`<span class="corner">${c.rank}<br>${c.suit}</span><span>${c.rank}</span><span class="suit">${c.suit}</span>`;return el;}
$("homeNewGame").addEventListener("click",()=>{state=null;start();});
$("continueGame").addEventListener("click",()=>{const saved=loadSavedGame();if(!saved)return;state=saved;showGame();render();if(state.phase==="bidding"&&state.bidder!==0)setTimeout(botBid,2200);else if(state.phase==="play"&&state.turn!==0)setTimeout(botPlay,1800);else if(state.phase==="dealing3"||state.phase==="dealing2")start();else if(state.phase==="dealingFinal"){state.phase="play";render();if(state.turn!==0)setTimeout(botPlay,1800);}});
$("multiplayerButton").addEventListener("click",()=>alert("Мултиплейър режимът ще бъде добавен в следваща версия."));
$("mainMenuButton").addEventListener("click",showHome);
showHome();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) { navigator.serviceWorker.register("./service-worker.js").catch(()=>{}); }
