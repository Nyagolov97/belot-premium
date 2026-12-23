import {dealInitial,dealSecondBatch,dealRemaining,shuffle,createDeck} from "./core/deck.js";
import {CONTRACTS,legalCards,trickWinnerIndex,scoreDeal} from "./rules/rules.js";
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
function start(){showGame();const dealer=state?(state.dealer+1)%4:0;const first=dealInitial(dealer);const d=dealSecondBatch(first.hands,first.deck,dealer);state={dealer,hands:d.hands,deck:d.deck,phase:"bidding",bidder:(dealer+1)%4,passes:0,contract:null,declaringTeam:null,multiplier:1,trick:[],tricks:[],scores:state?.scores||[0,0],pending:state?.pending||[0,0],turn:(dealer+1)%4,round:(state?.round||0)+1};render();if(state.bidder!==0)botBid();}
function bid(contract){if(state.phase!=="bidding"||state.bidder!==0)return;if(contract){if(state.contract&&contract.order<=state.contract.order)return;state.contract=contract;state.declaringTeam=0;state.passes=0;}else state.passes++;advanceBid();}
function advanceBid(){if(state.passes>=3){if(!state.contract){$("status").textContent="Всички пасуваха. Раздаването се повтаря.";setTimeout(start,1100);return;}state.hands=dealRemaining(state.hands,state.deck,state.dealer);state.phase="play";state.turn=(state.dealer+1)%4;render();if(state.turn!==0)botPlay();return;}state.bidder=(state.bidder+1)%4;render();if(state.bidder!==0)setTimeout(botBid,650);}
function botBid(){if(state.phase!=="bidding")return;const available=CONTRACTS.filter(c=>!state.contract||c.order>state.contract.order);const pick=available.length&&Math.random()<.32?available[Math.floor(Math.random()*available.length)]:null;if(pick){state.contract=pick;state.declaringTeam=state.bidder%2;state.passes=0;}else state.passes++;advanceBid();}
function play(card){if(state.phase!=="play"||state.turn!==0)return;const legal=legalCards(state.hands[0],state.trick,state.contract,0);if(!legal.some(c=>c.id===card.id))return;putCard(0,card);continuePlay();}
function putCard(player,card){state.hands[player]=state.hands[player].filter(c=>c.id!==card.id);state.trick.push({player,card});state.turn=(player+1)%4;render();}
function continuePlay(){if(state.trick.length<4){if(state.turn!==0)setTimeout(botPlay,500);return;}const idx=trickWinnerIndex(state.trick,state.contract),winner=state.trick[idx].player;state.tricks.push({cards:[...state.trick],winner});state.trick=[];state.turn=winner;render();if(state.tricks.length===8){finish();return;}if(winner!==0)setTimeout(botPlay,600);}
function botPlay(){if(state.phase!=="play"||state.turn===0)return;const p=state.turn;const card=chooseCard(state.hands[p],state.trick,state.contract);putCard(p,card);continuePlay();}
function finish(){const result=scoreDeal({tricks:state.tricks,contract:state.contract,declaringTeam:state.declaringTeam,multiplier:state.multiplier});state.scores[0]+=result.points[0];state.scores[1]+=result.points[1];state.pending=result.pending;$("status").textContent=`Раздаването приключи. Точки: ${result.points[0]} : ${result.points[1]}${result.capot?" · КАПО":""}.`;state.phase="finished";render();$("turnActions").innerHTML='<button id="next">Следващо раздаване</button>'; $("turnActions").classList.remove("hidden");$("next").onclick=start;}
const HAND_SUIT_ORDER=["♣","♦","♥","♠"];
const HAND_NORMAL_STRENGTH=["A","10","K","Q","J","9","8","7"];
const HAND_TRUMP_STRENGTH=["J","9","A","10","K","Q","8","7"];
function sortPlayerHand(hand,contract){
  return [...hand].sort((a,b)=>{
    const suitDifference=HAND_SUIT_ORDER.indexOf(a.suit)-HAND_SUIT_ORDER.indexOf(b.suit);
    if(suitDifference!==0)return suitDifference;
    const aIsTrump=contract?.mode==="all"||(contract?.mode==="trump"&&a.suit===contract.suit);
    const bIsTrump=contract?.mode==="all"||(contract?.mode==="trump"&&b.suit===contract.suit);
    const aOrder=aIsTrump?HAND_TRUMP_STRENGTH:HAND_NORMAL_STRENGTH;
    const bOrder=bIsTrump?HAND_TRUMP_STRENGTH:HAND_NORMAL_STRENGTH;
    return aOrder.indexOf(a.rank)-bOrder.indexOf(b.rank);
  });
}
function render(){if(!state)return;state.hands[0]=sortPlayerHand(state.hands[0],state.contract);saveGame();$("score0").textContent=state.scores[0];$("score1").textContent=state.scores[1];$("roundInfo").textContent=`РАЗДАВАНЕ ${state.round}`;$("phase").textContent=state.phase==="bidding"?"НАДДАВАНЕ":state.phase==="play"?"РАЗИГРАВАНЕ":"КРАЙ";$("contract").textContent=state.contract?.label||"—";for(let p=0;p<4;p++){const h=$("hand"+p);h.innerHTML="";if(p===0){state.hands[p].forEach(c=>{const el=cardEl(c);const isMyTurn=state.phase==="play"&&state.turn===0;const legal=isMyTurn&&legalCards(state.hands[0],state.trick,state.contract,0).some(x=>x.id===c.id);if(isMyTurn&&!legal){el.classList.add("unplayable");el.setAttribute("aria-disabled","true");el.tabIndex=-1;el.onclick=null;}else if(isMyTurn){el.setAttribute("role","button");el.tabIndex=0;el.onclick=()=>play(c);el.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();play(c);}};}else{el.style.opacity="1";el.onclick=null;}h.append(el);});}else{h.innerHTML=Array.from({length:state.hands[p].length},()=>'<div class="back"></div>').join("");}$("count"+p).textContent=`${state.hands[p].length} карти`;}
for(let p=0;p<4;p++){$("play"+p).innerHTML="";const item=state.trick.find(x=>x.player===p);if(item)$("play"+p).append(cardEl(item.card));}
$("bidding").classList.toggle("hidden",state.phase!=="bidding"||state.bidder!==0);$("turnActions").classList.toggle("hidden",state.phase!=="play"||state.turn!==0);if(state.phase==="bidding"&&state.bidder===0){$("status").textContent="Твой ред за наддаване.";const box=$("bidButtons");box.innerHTML="";CONTRACTS.forEach(c=>{const b=document.createElement("button");b.textContent=c.label;b.disabled=!!state.contract&&c.order<=state.contract.order;b.title=b.disabled?"Трябва да избереш по-висок договор.":"Избери този договор.";b.onclick=()=>bid(c);box.append(b);});const pass=document.createElement("button");pass.textContent="Пас";pass.className="ghost";pass.onclick=()=>bid(null);box.append(pass);}else if(state.phase==="play"&&state.turn===0){$("status").textContent="Твой ред. Избери карта."; }else if(state.phase==="play")$("status").textContent="Компютърът мисли…";else if(state.phase==="finished"){$("turnActions").innerHTML='<button id="next">Следващо раздаване</button>';$("turnActions").classList.remove("hidden");$("next").onclick=start;}}
function cardEl(c){const el=document.createElement("div");el.dataset.rank=c.rank;el.dataset.suit=c.suit;el.className="card"+(["♥","♦"].includes(c.suit)?" red":"");el.innerHTML=`<span class="corner">${c.rank}<br>${c.suit}</span><span>${c.rank}</span><span class="suit">${c.suit}</span>`;return el;}
$("homeNewGame").addEventListener("click",()=>{state=null;start();});
$("continueGame").addEventListener("click",()=>{const saved=loadSavedGame();if(!saved)return;state=saved;showGame();render();if(state.phase==="bidding"&&state.bidder!==0)setTimeout(botBid,450);else if(state.phase==="play"&&state.turn!==0)setTimeout(botPlay,450);});
$("multiplayerButton").addEventListener("click",()=>alert("Мултиплейър режимът ще бъде добавен в следваща версия."));
$("mainMenuButton").addEventListener("click",showHome);
showHome();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) { navigator.serviceWorker.register("./service-worker.js").catch(()=>{}); }
