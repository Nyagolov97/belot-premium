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
  useHaveCall:$('settingHave'),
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
function start(){showGame();$("dealResultOverlay")?.classList.add("hidden");$("dealResultOverlay").innerHTML="";const dealer=state?(state.dealer+1)%4:0;const first=dealInitial(dealer);const d=dealSecondBatch(first.hands,first.deck,dealer);state={dealer,hands:d.hands,initialHands:d.hands.map(hand=>[...hand]),deck:d.deck,phase:"bidding",bidder:(dealer+1)%4,passes:0,contract:null,contractCaller:null,declaringTeam:null,multiplier:1,counterStage:null,counterTurn:null,trick:[],tricks:[],scores:state?.scores||[0,0],pending:state?.pending||[0,0],turn:(dealer+1)%4,round:(state?.round||0)+1,biddingHistory:[],announcements:[0,0],declaredAnnouncements:[[],[],[],[]],belote:[0,0],belotePlayers:[]};render();animateDeal();if(state.bidder!==0)setTimeout(botBid,1200);}
function playDealSound(delay=0){
  if(!settings.sound)return;
  setTimeout(()=>{
    try{
      const AudioCtx=window.AudioContext||window.webkitAudioContext;
      if(!AudioCtx)return;
      const ctx=playDealSound.ctx||(playDealSound.ctx=new AudioCtx());
      if(ctx.state==="suspended")ctx.resume();
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.type="triangle";osc.frequency.setValueAtTime(520,ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(260,ctx.currentTime+.045);
      gain.gain.setValueAtTime(.0001,ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(.035,ctx.currentTime+.008);
      gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.065);
      osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.07);
    }catch{}
  },delay);
}
function animateDeal(){
  const deck=$("deckVisual");deck?.classList.add("dealing");
  const order=[0,1,2,3];
  for(const id of ["hand0","hand1","hand2","hand3"]){
    $(id)?.querySelectorAll(id==="hand0"?".card":".back").forEach((card,index)=>{
      card.classList.add("deal-enter");
      const wave=index<3?index*135:620+(index-3)*135;
      card.style.setProperty("--deal-delay",`${wave}ms`);
      playDealSound(wave+(order.indexOf(Number(id.slice(-1)))*25));
    });
  }
  setTimeout(()=>deck?.classList.remove("dealing"),1350);
}
function animateAdditionalDeal(){
  const deck=$("deckVisual");deck?.classList.add("dealing");
  for(let player=0;player<4;player++){
    const id=`hand${player}`,selector=player===0?".card":".back";
    const cards=$(id)?.querySelectorAll(selector)||[];
    [...cards].slice(-3).forEach((card,index)=>{
      const delay= index*150 + player*35;
      card.classList.add("deal-enter");card.style.setProperty("--deal-delay",`${delay}ms`);
      playDealSound(delay);
    });
  }
  setTimeout(()=>deck?.classList.remove("dealing"),800);
}
function playerName(player){return ["Ти","Ляв противник","Партньор","Десен противник"][player];}
function recordBid(player,contract){state.biddingHistory??=[];state.biddingHistory.push({player,contract:contract?.label||"Пас",at:Date.now()});renderBiddingLog();}
function bid(contract){if(state.phase!=="bidding"||state.bidder!==0)return;if(contract){if(state.contract&&contract.order<=state.contract.order)return;state.contract=contract;state.contractCaller=0;state.declaringTeam=0;state.passes=0;}else state.passes++;recordBid(0,contract);advanceBid();}
function advanceBid(){
  if(state.passes>=3){
    if(!state.contract){$("status").textContent="Всички пасуваха. Раздаването се повтаря.";setTimeout(start,1100);return;}
    beginCounter();return;
  }
  state.bidder=(state.bidder+1)%4;render();if(state.bidder!==0)setTimeout(botBid,2000);
}
function botBid(){
  if(state.phase!=="bidding")return;
  const player=state.bidder;
  const available=CONTRACTS.filter(c=>!state.contract||c.order>state.contract.order);
  const pick=available.length&&Math.random()<.32?available[Math.floor(Math.random()*available.length)]:null;
  if(pick){state.contract=pick;state.contractCaller=player;state.declaringTeam=player%2;state.passes=0;}else state.passes++;
  recordBid(player,pick);advanceBid();
}
function nextPlayerInTeam(after,team){
  for(let step=1;step<=4;step++){const p=(after+step)%4;if(p%2===team)return p;}
  return after;
}
function beginCounter(){
  state.phase="counter";state.counterStage="contra";
  state.counterTurn=nextPlayerInTeam(state.contractCaller,1-state.declaringTeam);
  render();
  if(state.counterTurn!==0)setTimeout(botCounter,1500);
}
function counterBid(action){
  if(state.phase!=="counter"||state.counterTurn!==0)return;
  resolveCounterAction(action,0);
}
function resolveCounterAction(action,player){
  if(state.counterStage==="contra"){
    if(action==="contra"){
      state.multiplier=2;state.counterStage="recontra";
      state.counterTurn=nextPlayerInTeam(player,state.declaringTeam);
      render();
      if(state.counterTurn!==0)setTimeout(botCounter,1500);
      return;
    }
    startPlayAfterAuction();return;
  }
  if(state.counterStage==="recontra"&&action==="recontra")state.multiplier=4;
  startPlayAfterAuction();
}
function botCounter(){
  if(state.phase!=="counter"||state.counterTurn===0)return;
  const player=state.counterTurn;
  const action=state.counterStage==="contra"
    ?(Math.random()<.24?"contra":"pass")
    :(Math.random()<.18?"recontra":"pass");
  resolveCounterAction(action,player);
}
function startPlayAfterAuction(){
  state.hands=dealRemaining(state.hands,state.deck,state.dealer);
  state.initialHands=state.hands.map(hand=>[...hand]);
  state.phase="play";state.turn=(state.dealer+1)%4;state.announcedPlayers=[];
  state.declaredAnnouncements=[[],[],[],[]];state.belote=[0,0];state.belotePlayers=[];
  render();animateAdditionalDeal();
  if(state.turn!==0)setTimeout(botPlay,1600);
}
function play(card){if(state.phase!=="play"||state.turn!==0||state.trickResolving)return;const legal=legalCards(state.hands[0],state.trick,state.contract,0);if(!legal.some(c=>c.id===card.id))return;putCard(0,card);continuePlay();}
function putCard(player,card){
  if(state.tricks.length===0)announcePlayer(player);
  announceBelote(player,card);
  state.hands[player]=state.hands[player].filter(c=>c.id!==card.id);
  state.trick.push({player,card});
  state.turn=(player+1)%4;render();
}
function announcePlayer(player){
  state.announcedPlayers??=[];
  if(state.announcedPlayers.includes(player)||state.tricks.length!==0)return;
  state.announcedPlayers.push(player);
  const hand=state.initialHands?.[player]||[];
  const announcements=state.contract?.mode==="no"?[]:detectAnnouncements(hand);
  state.declaredAnnouncements??=[[],[],[],[]];
  state.declaredAnnouncements[player]=announcements;
  for(const a of announcements){
    const label=a.type==="quad"?`Каре ${a.rank}`:`${a.length===3?"Терца":a.length===4?"Петдесет":"Сто"} ${a.suit}`;
    showCallout(label,"declaration",player);
  }
}
function announceBelote(player,card){
  if(!state.contract||state.contract.mode==="no"||!["Q","K"].includes(card.rank))return;
  state.belotePlayers??=[];
  if(state.belotePlayers.includes(player))return;
  const hand=state.initialHands?.[player]||[];
  const eligible=state.contract.mode==="all"||state.contract.mode==="trump"&&card.suit===state.contract.suit;
  const hasPair=hand.some(c=>c.suit===card.suit&&c.rank==="Q")&&hand.some(c=>c.suit===card.suit&&c.rank==="K");
  if(!eligible||!hasPair)return;
  state.belotePlayers.push(player);
  state.belote[player%2]=(state.belote[player%2]||0)+20;
  showCallout("БЕЛОТ","belote",player);
}
let calloutTimer;
function showCallout(label,kind="declaration",player=0){
  const panel=$("gameAnnouncement");if(!panel)return;
  $("announcementTitle").textContent=label;$("announcementDetail").textContent="";
  panel.dataset.kind=kind;
  panel.classList.remove("announce-player-0","announce-player-1","announce-player-2","announce-player-3");
  panel.classList.add(`announce-player-${player}`,"show");
  clearTimeout(calloutTimer);calloutTimer=setTimeout(()=>panel.classList.remove("show"),1700);
}
function continuePlay(){
  if(state.trick.length<4){if(state.turn!==0)setTimeout(botPlay,850);return;}
  const completed=[...state.trick];
  const idx=trickWinnerIndex(completed,state.contract),winner=completed[idx].player;
  state.tricks.push({cards:completed,winner});state.turn=winner;state.trickResolving=true;
  addHistory(`${playerName(winner)} печели взятката.`);
  render();
  // Keep all four played cards visible before collecting the trick.
  setTimeout(()=>{
    if(!state||state.phase!=="play"||state.trick.length!==4)return;
    state.trick=[];state.trickResolving=false;render();
    if(state.tricks.length===8){finish();return;}
    if(winner!==0)setTimeout(botPlay,850);
  },1500);
}
function botPlay(){if(state.phase!=="play"||state.turn===0||state.trickResolving)return;const p=state.turn;const card=chooseCard(state.hands[p],state.trick,state.contract);putCard(p,card);continuePlay();}
function finish(){
  const teamAnnouncements=[[],[]];
  for(let player=0;player<4;player++)teamAnnouncements[player%2].push(...(state.declaredAnnouncements?.[player]||[]));
  const resolved=resolveAnnouncements(teamAnnouncements);
  const belotePoints=state.belote||[0,0];
  const result=scoreDeal({tricks:state.tricks,contract:state.contract,declaringTeam:state.declaringTeam,multiplier:state.multiplier,announcementPoints:resolved.points,belotePoints,pendingPoints:state.pending||[0,0]});
  state.scores[0]+=result.points[0];state.scores[1]+=result.points[1];state.pending=result.carry;state.lastResult=result;state.phase="finished";
  addHistory(`Раздаване ${state.round}: ${result.points[0]} : ${result.points[1]} точки (${result.contractMade?"договорът е изпълнен":"договорът е вътре"}).`);
  $("status").textContent=`Раздаването приключи: ${result.points[0]} : ${result.points[1]}. Общо: ${state.scores[0]} : ${state.scores[1]}.`;
  render();
  const resultPanel=$("dealResultOverlay");
  resultPanel.innerHTML=`<div class="deal-result"><strong>РЕЗУЛТАТ ОТ РАЗДАВАНЕТО</strong><p>Сурови точки: ${result.raw[0]} : ${result.raw[1]}</p><p>Записани точки: ${result.points[0]} : ${result.points[1]}</p><p>Висящи точки: ${result.carry[0]} : ${result.carry[1]}</p><p><b>Общо за партията: ${state.scores[0]} : ${state.scores[1]}</b></p><button id="next">Следващо раздаване</button></div>`;
  resultPanel.classList.remove("hidden");$("next").onclick=start;
}
function addHistory(message){/* Подробната история на хода не се показва в интерфейса. */}
function renderBiddingLog(){
  const log=$("biddingLog"),box=$("biddingEntries");
  if(!log||!box)return;
  const latest=state?.phase==="bidding"?state?.biddingHistory?.at(-1):null;
  log.classList.toggle("hidden",!latest);
  log.classList.remove("bid-player-0","bid-player-1","bid-player-2","bid-player-3");
  if(!latest){box.textContent="";return;}
  log.classList.add(`bid-player-${latest.player}`);
  box.textContent=latest.contract;
}
function render(){if(!state)return;state.hands[0]=sortHand(state.hands[0],state.contract||{mode:"no"});saveGame();renderBiddingLog();$("deckVisual").classList.toggle("dealing",false);$("deckVisual").classList.toggle("in-play",state.phase!=="bidding");$("score0").textContent=state.scores[0];$("score1").textContent=state.scores[1];$("roundInfo").textContent=`РАЗДАВАНЕ ${state.round}`;$("phase").textContent=state.phase==="bidding"?"НАДДАВАНЕ":state.phase==="counter"?"КОНТРА":state.phase==="play"?"РАЗИГРАВАНЕ":"КРАЙ";$("contract").textContent=state.contract?.label||"—";$("contractCaller").textContent=state.contract&&Number.isInteger(state.contractCaller)?playerName(state.contractCaller):"";for(let p=0;p<4;p++){const h=$("hand"+p);h.innerHTML="";if(p===0){state.hands[p].forEach(c=>{const el=cardEl(c);const isMyTurn=state.phase==="play"&&state.turn===0&&!state.trickResolving;const legal=isMyTurn&&legalCards(state.hands[0],state.trick,state.contract,0).some(x=>x.id===c.id);if(isMyTurn&&!legal){el.classList.add("unplayable");el.setAttribute("aria-disabled","true");el.tabIndex=-1;el.onclick=null;}else if(isMyTurn){el.setAttribute("role","button");el.tabIndex=0;el.onclick=()=>play(c);el.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();play(c);}};}else{el.style.opacity="1";el.onclick=null;}h.append(el);});}else{h.innerHTML=Array.from({length:state.hands[p].length},()=>'<div class="back"></div>').join("");}$("count"+p).textContent=`${state.hands[p].length} карти`;}
for(let p=0;p<4;p++){$("play"+p).innerHTML="";const item=state.trick.find(x=>x.player===p);if(item)$("play"+p).append(cardEl(item.card));}
$("bidding").classList.toggle("hidden",!((state.phase==="bidding"&&state.bidder===0)||(state.phase==="counter"&&state.counterTurn===0)));$("turnActions").classList.toggle("hidden",state.phase!=="play"||state.turn!==0);
const box=$("bidButtons");box.innerHTML="";
if(state.phase==="bidding"&&state.bidder===0){
  $("status").textContent="Твой ред за наддаване.";
  CONTRACTS.forEach(c=>{const b=document.createElement("button");b.textContent=c.label;b.disabled=!!state.contract&&c.order<=state.contract.order;b.title=b.disabled?"Трябва да избереш по-висок договор.":"Избери този договор.";b.onclick=()=>bid(c);box.append(b);});
  const pass=document.createElement("button");pass.textContent="Пас";pass.className="bid-pass";pass.onclick=()=>bid(null);box.append(pass);
}else if(state.phase==="counter"&&state.counterTurn===0){
  $("status").textContent=state.counterStage==="contra"?"Имаш възможност за контра.":"Имаш възможност за реконтра.";
  const yes=document.createElement("button");yes.textContent=state.counterStage==="contra"?"Контра":"Реконтра";yes.onclick=()=>counterBid(state.counterStage);box.append(yes);
  const no=document.createElement("button");no.textContent="Без";no.className="bid-secondary";no.onclick=()=>counterBid("pass");box.append(no);
}else if(state.phase==="play"&&state.turn===0){$("status").textContent="Твой ред. Избери карта.";}
else if(state.phase==="play")$("status").textContent="Компютърът мисли…";
else if(state.phase==="finished"){$("turnActions").classList.add("hidden");}}
function cardEl(c){const el=document.createElement("div");el.className="card"+(["♥","♦"].includes(c.suit)?" red":"");el.innerHTML=`<span>${c.rank}</span><span class="suit">${c.suit}</span>`;return el;}
$("homeNewGame").addEventListener("click",()=>{state=null;start();});
$("continueGame").addEventListener("click",()=>{const saved=loadSavedGame();if(!saved)return;state=saved;state.contractCaller??=null;state.biddingHistory??=[];state.initialHands??=state.hands.map(hand=>[...hand]);state.counterStage??=null;state.declaredAnnouncements??=[[],[],[],[]];state.belotePlayers??=[];state.belote??=[0,0];showGame();render();if(state.phase==="bidding"&&state.bidder!==0)setTimeout(botBid,2000);else if(state.phase==="counter"&&state.counterTurn!==0)setTimeout(botCounter,1500);else if(state.phase==="play"&&state.turn!==0)setTimeout(botPlay,850);});
$("multiplayerButton").addEventListener("click",()=>alert("Мултиплейър режимът ще бъде добавен в следваща версия."));
$("mainMenuButton").addEventListener("click",showHome);
showHome();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) { navigator.serviceWorker.register("./service-worker.js").catch(()=>{}); }
