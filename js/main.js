import {dealInitial,dealSecondBatch,dealRemaining,shuffle,createDeck} from "./core/deck.js";
import {CONTRACTS,legalCards,trickWinnerIndex,scoreDeal,sortHand,detectAnnouncements,resolveAnnouncements,hasBelote} from "./rules/rules.js";
import {chooseCard} from "./ai/bot.js";
import {loadSettings,saveSettings} from "./settings.js";
const $=id=>document.getElementById(id);
const GAME_STORAGE_KEY = "belot-premium-current-game-v1";
let state=loadSavedGame();
let settings=loadSettings();
function loadSavedGame(){try{return JSON.parse(localStorage.getItem(GAME_STORAGE_KEY)||"null");}catch{return null;}}
function saveGame(){try{if(state)localStorage.setItem(GAME_STORAGE_KEY,JSON.stringify(state));}catch{}}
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
  useHaveCall:$('settingHave'), forbidAllTrumpAfterContra:$('settingNoRunFromContra'),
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
function start(){showGame();const dealer=state?(state.dealer+1)%4:0;const first=dealInitial(dealer);const d=dealSecondBatch(first.hands,first.deck,dealer);state={dealer,hands:d.hands,initialHands:d.hands.map(hand=>[...hand]),deck:d.deck,phase:"bidding",bidder:(dealer+1)%4,passes:0,contract:null,declaringTeam:null,multiplier:1,trick:[],tricks:[],scores:state?.scores||[0,0],pending:state?.pending||[0,0],turn:(dealer+1)%4,round:(state?.round||0)+1,biddingHistory:[],announcements:[0,0],belote:[0,0]};render();animateDeal();if(state.bidder!==0)botBid();}
function animateDeal(){const deck=$("deckVisual");deck?.classList.add("dealing");setTimeout(()=>deck?.classList.remove("dealing"),1250);for(const id of ["hand0","hand1","hand2","hand3"]){$(id)?.querySelectorAll(id==="hand0"?".card":".back").forEach((card,index)=>{card.classList.add("deal-enter");card.style.animationDelay=`${index*90}ms`;});}}
function playerName(player){return ["Ти","Ляв противник","Партньор","Десен противник"][player];}
function recordBid(player,contract){state.biddingHistory??=[];state.biddingHistory.push({player,contract:contract?.label||"Пас"});renderBiddingLog();addHistory(`${playerName(player)}: ${contract?.label||"Пас"}.`);}
function bid(contract){if(state.phase!=="bidding"||state.bidder!==0)return;if(contract){if(state.contract&&contract.order<=state.contract.order)return;state.contract=contract;state.declaringTeam=0;state.passes=0;}else state.passes++;recordBid(0,contract);advanceBid();}
function advanceBid(){if(state.passes>=3){if(!state.contract){$("status").textContent="Всички пасуваха. Раздаването се повтаря.";setTimeout(start,1100);return;}state.hands=dealRemaining(state.hands,state.deck,state.dealer);state.initialHands=state.hands.map(hand=>[...hand]);beginCounter();return;}state.bidder=(state.bidder+1)%4;render();if(state.bidder!==0)setTimeout(botBid,650);}
function beginCounter(){state.phase="counter";state.counterTeam=1-state.declaringTeam;state.counterStage=0;state.multiplier=1;render();if(state.counterTeam!==0)setTimeout(botCounter,650);}
function finishCounter(){state.phase="play";state.turn=(state.dealer+1)%4;state.announcedPlayers??=[];addHistory(`Договор: ${state.contract.label} · ${state.multiplier===4?"Реконтра":state.multiplier===2?"Контра":"без контра"}.`);render();if(state.turn!==0)botPlay();}
function counter(accept){if(state.phase!=="counter")return;if(accept){state.multiplier=state.counterStage===0?2:4;addHistory(state.multiplier===2?"Контра!":"Реконтра!");}else addHistory(state.counterStage===0?"Без контра.":"Без реконтра.");if(accept&&state.counterStage===0){state.counterStage=1;state.counterTeam=state.declaringTeam;}else{finishCounter();return;}render();if(state.counterTeam!==0)setTimeout(botCounter,650);}
function botCounter(){if(state.phase!=="counter")return;const accept=Math.random()<(state.counterStage===0?.18:.12);counter(accept);}
function botBid(){if(state.phase!=="bidding")return;const player=state.bidder;const available=CONTRACTS.filter(c=>!state.contract||c.order>state.contract.order);const pick=available.length&&Math.random()<.32?available[Math.floor(Math.random()*available.length)]:null;if(pick){state.contract=pick;state.declaringTeam=player%2;state.passes=0;}else state.passes++;recordBid(player,pick);advanceBid();}
function play(card){if(state.phase!=="play"||state.turn!==0||state.trickResolving)return;const legal=legalCards(state.hands[0],state.trick,state.contract,0);if(!legal.some(c=>c.id===card.id))return;putCard(0,card);continuePlay();}
function putCard(player,card){
  announcePlayer(player);
  state.hands[player]=state.hands[player].filter(c=>c.id!==card.id);
  state.trick.push({player,card});
  addHistory(`${playerName(player)} изигра ${card.rank}${card.suit}.`);
  state.turn=(player+1)%4;render();
}
function announcePlayer(player){
  state.announcedPlayers??=[];
  if(state.announcedPlayers.includes(player))return;
  state.announcedPlayers.push(player);
  const hand=state.initialHands?.[player]||[];
  const announcements=state.contract?.mode==="no"?[]:detectAnnouncements(hand);
  for(const a of announcements){
    let label=a.type==="quad"?`Каре ${a.rank} — ${a.points} т.`:`${a.length===3?"Терца":a.length===4?"Петдесет": "Сто"} ${a.suit} — ${a.points} т.`;
    addHistory(`${playerName(player)} обяви ${label}.`);
    showCallout("АНОНС",`${playerName(player)} · ${label}`,"declaration");
  }
  if(state.contract&&hasBelote(hand,state.contract)){
    const suit=state.contract.mode==="all"?"коз":state.contract.suit;
    addHistory(`${playerName(player)} обяви БЕЛОТ / РЕБЕЛОТ (${suit}) — 20 т.`);
    showCallout("БЕЛОТ / РЕБЕЛОТ",`${playerName(player)} · 20 точки`,"belote");
  }
}
let calloutTimer;
function showCallout(title,detail,kind="declaration"){
  const panel=$("gameAnnouncement");if(!panel)return;
  $("announcementTitle").textContent=title;$("announcementDetail").textContent=detail;
  panel.dataset.kind=kind;panel.classList.add("show");
  clearTimeout(calloutTimer);calloutTimer=setTimeout(()=>panel.classList.remove("show"),1900);
}
function continuePlay(){
  if(state.trick.length<4){if(state.turn!==0)setTimeout(botPlay,500);return;}
  const completed=[...state.trick];
  const idx=trickWinnerIndex(completed,state.contract),winner=completed[idx].player;
  state.tricks.push({cards:completed,winner});state.turn=winner;state.trickResolving=true;
  addHistory(`${playerName(winner)} печели взятката.`);
  showCallout("ВЗЯТКА",`${playerName(winner)} печели четирите карти`,"trick");
  render();
  // Keep all four played cards visible before collecting the trick.
  setTimeout(()=>{
    if(!state||state.phase!=="play"||state.trick.length!==4)return;
    state.trick=[];state.trickResolving=false;render();
    if(state.tricks.length===8){finish();return;}
    if(winner!==0)setTimeout(botPlay,350);
  },1500);
}
function botPlay(){if(state.phase!=="play"||state.turn===0||state.trickResolving)return;const p=state.turn;const card=chooseCard(state.hands[p],state.trick,state.contract);putCard(p,card);continuePlay();}
function finish(){
  const teamAnnouncements=[[],[]];
  if(state.contract.mode!=="no")for(let player=0;player<4;player++)teamAnnouncements[player%2].push(...detectAnnouncements(state.initialHands?.[player]||[]));
  const resolved=resolveAnnouncements(teamAnnouncements);
  const belotePoints=[0,0];
  for(let player=0;player<4;player++)if(hasBelote(state.initialHands?.[player]||[],state.contract))belotePoints[player%2]+=20;
  const result=scoreDeal({tricks:state.tricks,contract:state.contract,declaringTeam:state.declaringTeam,multiplier:state.multiplier,announcementPoints:resolved.points,belotePoints,pendingPoints:state.pending||[0,0]});
  state.scores[0]+=result.points[0];state.scores[1]+=result.points[1];state.pending=result.carry;state.lastResult=result;state.phase="finished";
  addHistory(`Раздаване ${state.round}: ${result.points[0]} : ${result.points[1]} точки (${result.contractMade?"договорът е изпълнен":"договорът е вътре"}).`);
  $("status").textContent=`Раздаването приключи: ${result.points[0]} : ${result.points[1]}. Общо: ${state.scores[0]} : ${state.scores[1]}.`;
  render();$("turnActions").innerHTML=`<div class="deal-result"><strong>РЕЗУЛТАТ ОТ РАЗДАВАНЕТО</strong><p>Сурови точки: ${result.raw[0]} : ${result.raw[1]}</p><p>Записани точки: ${result.points[0]} : ${result.points[1]}</p><p>Висящи точки: ${result.carry[0]} : ${result.carry[1]}</p><p><b>Общо за партията: ${state.scores[0]} : ${state.scores[1]}</b></p><button id="next">Следващо раздаване</button></div>`;
  $("turnActions").classList.remove("hidden");$("next").onclick=start;
}
function addHistory(message){const list=$("tableHistoryEntries");if(!list)return;const li=document.createElement("li");li.textContent=message;list.append(li);list.scrollTop=list.scrollHeight;}
function renderBiddingLog(){const log=$("biddingLog"),list=$("biddingEntries");if(!log||!list)return;const latest=state?.biddingHistory?.at(-1);log.classList.toggle("hidden",!latest);list.replaceChildren();if(!latest)return;const li=document.createElement("li");li.className="current-bid";const player=document.createElement("span");player.className="bid-player";player.textContent=playerName(latest.player);const choice=document.createElement("b");choice.className=latest.contract==="Пас"?"pass":"";choice.textContent=latest.contract;li.append(player,choice);list.append(li);}
function render(){if(!state)return;state.hands[0]=sortHand(state.hands[0],state.contract||{mode:"no"});saveGame();renderBiddingLog();$("score0").textContent=state.scores[0];$("score1").textContent=state.scores[1];$("roundInfo").textContent=`РАЗДАВАНЕ ${state.round}`;$("phase").textContent=state.phase==="bidding"?"НАДДАВАНЕ":state.phase==="counter"?"КОНТРА":state.phase==="play"?"РАЗИГРАВАНЕ":"КРАЙ";$("contract").textContent=state.contract?.label||"—";for(let p=0;p<4;p++){const h=$("hand"+p);h.innerHTML="";if(p===0){state.hands[p].forEach(c=>{const el=cardEl(c);const isMyTurn=state.phase==="play"&&state.turn===0&&!state.trickResolving;const legal=isMyTurn&&legalCards(state.hands[0],state.trick,state.contract,0).some(x=>x.id===c.id);if(isMyTurn&&!legal){el.classList.add("unplayable");el.setAttribute("aria-disabled","true");el.tabIndex=-1;el.onclick=null;}else if(isMyTurn){el.setAttribute("role","button");el.tabIndex=0;el.onclick=()=>play(c);el.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();play(c);}};}else{el.style.opacity="1";el.onclick=null;}h.append(el);});}else{h.innerHTML=Array.from({length:state.hands[p].length},()=>'<div class="back"></div>').join("");}$("count"+p).textContent=`${state.hands[p].length} карти`;}
for(let p=0;p<4;p++){$("play"+p).innerHTML="";const item=state.trick.find(x=>x.player===p);if(item)$("play"+p).append(cardEl(item.card));}
$("bidding").classList.toggle("hidden",state.phase!=="bidding"||state.bidder!==0);$("turnActions").classList.toggle("hidden",(state.phase!=="play"||state.turn!==0)&&state.phase!=="counter");if(state.phase==="counter"&&state.counterTeam===0){$("status").textContent=state.counterStage===0?"Имаш възможност за контра.":"Имаш възможност за реконтра.";const box=$("turnActions");box.innerHTML=`<span>${state.contract.label} · ${state.counterStage===0?"Контра?":"Реконтра?"}</span><button id="counterYes">${state.counterStage===0?"КОНТРА":"РЕКОНТРА"}</button><button id="counterNo" class="ghost">Без</button>`;box.classList.remove("hidden");$("counterYes").onclick=()=>counter(true);$("counterNo").onclick=()=>counter(false);}else if(state.phase==="counter"){$("status").textContent="Противниците обмислят контра…";$ ("turnActions").classList.add("hidden");}else if(state.phase==="bidding"&&state.bidder===0){$("status").textContent="Твой ред за наддаване.";const box=$("bidButtons");box.innerHTML="";CONTRACTS.forEach(c=>{const b=document.createElement("button");b.textContent=c.label;b.disabled=!!state.contract&&c.order<=state.contract.order;b.title=b.disabled?"Трябва да избереш по-висок договор.":"Избери този договор.";b.onclick=()=>bid(c);box.append(b);});const pass=document.createElement("button");pass.textContent="Пас";pass.className="ghost";pass.onclick=()=>bid(null);box.append(pass);}else if(state.phase==="play"&&state.turn===0){$("status").textContent="Твой ред. Избери карта."; }else if(state.phase==="play")$("status").textContent="Компютърът мисли…";else if(state.phase==="finished"){$("turnActions").classList.remove("hidden");}}
function cardEl(c){const el=document.createElement("div");el.className="card"+(["♥","♦"].includes(c.suit)?" red":"");el.innerHTML=`<span class="corner">${c.rank}<br>${c.suit}</span><span>${c.rank}</span><span class="suit">${c.suit}</span>`;return el;}
$("homeNewGame").addEventListener("click",()=>{state=null;start();});
$("continueGame").addEventListener("click",()=>{const saved=loadSavedGame();if(!saved)return;state=saved;state.biddingHistory??=[];state.initialHands??=state.hands.map(hand=>[...hand]);showGame();render();if(state.phase==="bidding"&&state.bidder!==0)setTimeout(botBid,450);else if(state.phase==="play"&&state.turn!==0)setTimeout(botPlay,450);});
$("multiplayerButton").addEventListener("click",()=>alert("Мултиплейър режимът ще бъде добавен в следваща версия."));
$("mainMenuButton").addEventListener("click",showHome);
showHome();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) { navigator.serviceWorker.register("./service-worker.js").catch(()=>{}); }
