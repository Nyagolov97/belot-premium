import {dealInitial,dealSecondBatch,dealRemaining,shuffle,createDeck,nextSeat} from "./core/deck.js";
import {CONTRACTS,legalCards,trickWinnerIndex,scoreDeal,sortHand,detectAnnouncements,resolveAnnouncements,hasBelote,trickPoints} from "./rules/rules.js";
import {chooseCard,chooseBid,chooseCounter} from "./ai/bot.js";
import {beginContraResponse,resolveContraResponse,shouldCloseAuction} from "./rules/auction.js";
import {recoverInterruptedTrick} from "./core/game-state.js";
import {loadSettings,saveSettings} from "./settings.js";
const $=id=>document.getElementById(id);
const GAME_STORAGE_KEY = "belot-premium-current-game-v1";
let state=loadSavedGame();
let settings=loadSettings();
let resultCountdownTimer=null;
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
  forbidAllTrumpAfterContra:$('settingNoRunContra'),
  difficulty:$('settingDifficulty')
};
function syncSettingsToUI(){
  for(const [key,control] of Object.entries(settingControls)) control.checked=typeof settings[key]==="boolean"?settings[key]:control.checked;
  settingControls.difficulty.value=settings.difficulty;
}
function openSettings(){syncSettingsToUI();$('settingsOverlay').classList.remove('hidden');$('closeSettings').focus();}
function closeSettings(){$('settingsOverlay').classList.add('hidden');const target=$('gameScreen').classList.contains('hidden') ? $('homeSettings') : $('settingsButton');target.focus();}
function updateSetting(key,value){settings={...settings,[key]:value};saveSettings(settings);$('settingsSaved').textContent='Настройките са запазени.';if(key==="forbidAllTrumpAfterContra"&&state)render();}
for(const [key,control] of Object.entries(settingControls)){
  control.addEventListener('change',()=>updateSetting(key,control.type==='checkbox'?control.checked:control.value));
}
$('settingsButton').addEventListener('click',openSettings);
$('homeSettings').addEventListener('click',openSettings);
$('closeSettings').addEventListener('click',closeSettings);
$('doneSettings').addEventListener('click',closeSettings);
$('settingsOverlay').addEventListener('click',event=>{if(event.target===$('settingsOverlay'))closeSettings();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('settingsOverlay').classList.contains('hidden'))closeSettings();});
function start(){
  if(resultCountdownTimer){clearInterval(resultCountdownTimer);resultCountdownTimer=null;}
  showGame();$("dealResultOverlay")?.classList.add("hidden");$("dealResultOverlay").innerHTML="";
  // The user cuts first; the player on the user's right deals. Each new dealer moves one seat right.
  const dealer=state?nextSeat(state.dealer):3;
  const cutter=(dealer+1)%4;
  const first=dealInitial(dealer),d=dealSecondBatch(first.hands,first.deck,dealer);
  state={dealer,cutter,hands:d.hands,initialHands:d.hands.map(hand=>[...hand]),deck:d.deck,phase:"cutting",bidder:nextSeat(dealer),passes:0,contract:null,contractCaller:null,declaringTeam:null,multiplier:1,counterStage:null,counterTurn:null,trick:[],tricks:[],scores:state?.scores||[0,0],pending:state?.pending||[0,0],turn:nextSeat(dealer),round:(state?.round||0)+1,biddingHistory:[],announcements:[0,0],declaredAnnouncements:[[],[],[],[]],belote:[0,0],belotePlayers:[]};
  render();if(state.cutter===0){$("cutControl")?.classList.remove("hidden");}else setTimeout(cutDeck,1000);
}
function cutDeck(){if(!state||state.phase!=="cutting")return;$("cutControl")?.classList.add("hidden");playActionSound("cut");const deck=$("deckVisual");deck?.classList.add("cutting");setTimeout(()=>{if(!state||state.phase!=="cutting")return;deck?.classList.remove("cutting");state.phase="bidding";render();animateDeal();if(state.bidder!==0)setTimeout(botBid,1200);},650);}
let speechQueue=[],speechBusy=false;
function speakCall(text){if(!settings.sound||!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window))return;speechQueue.push(String(text).replace(/[♣♦♥♠]/g,"").trim());if(speechBusy)return;const speakNext=()=>{const next=speechQueue.shift();if(!next){speechBusy=false;return;}speechBusy=true;try{const utterance=new SpeechSynthesisUtterance(next);utterance.lang="bg-BG";utterance.rate=.92;utterance.pitch=1;const bg=window.speechSynthesis.getVoices().find(v=>/^bg(-|_)/i.test(v.lang));if(bg)utterance.voice=bg;utterance.onend=utterance.onerror=()=>{speechBusy=false;speakNext();};window.speechSynthesis.speak(utterance);}catch{speechBusy=false;speakNext();}};speakNext();}
function clearSpeechQueue(){speechQueue=[];speechBusy=false;if("speechSynthesis" in window)window.speechSynthesis.cancel();}
function playActionSound(kind){if(!settings.sound)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ctx=playActionSound.ctx||(playActionSound.ctx=new AC());if(ctx.state==="suspended")ctx.resume();const osc=ctx.createOscillator(),gain=ctx.createGain();const now=ctx.currentTime;osc.type=kind==="cut"?"triangle":"sine";osc.frequency.setValueAtTime(kind==="cut"?190:kind==="card"?440:kind==="collect"?300:620,now);osc.frequency.exponentialRampToValueAtTime(kind==="cut"?90:kind==="card"?260:kind==="collect"?520:820,now+.11);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.055,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+.14);osc.connect(gain);gain.connect(ctx.destination);osc.start(now);osc.stop(now+.15);}catch{}}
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
  const order=[state.dealer,nextSeat(state.dealer),nextSeat(nextSeat(state.dealer)),nextSeat(nextSeat(nextSeat(state.dealer)))];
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
      const orderIndex=(player-state.dealer+4)%4;
      const delay= index*150 + orderIndex*35;
      card.classList.add("deal-enter");card.style.setProperty("--deal-delay",`${delay}ms`);
      playDealSound(delay);
    });
  }
  setTimeout(()=>deck?.classList.remove("dealing"),800);
}
function playerName(player){return ["Ти","Ляв противник","Партньор","Десен противник"][player];}
function recordBid(player,contract){const label=contract?.label||"Пас";if(contract)clearSpeechQueue();state.biddingHistory??=[];state.biddingHistory.push({player,contract:label,at:Date.now()});renderBiddingLog();speakCall(label);}
function resumeAuctionAfterOvercall(player,contract){
  const result=resolveContraResponse(state,"overcall",player,{contract,forbidOvercall:settings.forbidAllTrumpAfterContra});
  if(!result.accepted)return false;
  state=result.state;recordBid(player,contract);render();if(state.bidder!==0)setTimeout(botBid,1300);
  return true;
}
function bid(contract){
  const counterOvercall=state.phase==="counter"&&state.counterStage==="recontra"&&state.counterTurn===0;
  if(counterOvercall){if(contract)resumeAuctionAfterOvercall(0,contract);return;}
  if(state.phase!=="bidding"||state.bidder!==0)return;
  if(contract){if(state.contract&&contract.order<=state.contract.order)return;state.contract=contract;state.contractCaller=0;state.declaringTeam=0;state.passes=0;}else state.passes++;recordBid(0,contract);advanceBid();}
function advanceBid(){
  if(shouldCloseAuction(state.passes,!!state.contract)){
    if(!state.contract){$("status").textContent="Всички пасуваха. Раздаването се повтаря.";setTimeout(start,1100);return;}
    // Contra is available only during the auction, before a player passes.
    startPlayAfterAuction();return;
  }
  state.bidder=nextSeat(state.bidder);render();if(state.bidder!==0)setTimeout(botBid,2000);
}
function botBid(){
  if(state.phase!=="bidding")return;
  const player=state.bidder;
  if(state.contract&&player%2!==state.declaringTeam){
    const counterDecision=chooseCounter(state.hands[player],state.contract,"offer-contra",{difficulty:settings.difficulty});
    if(counterDecision==="contra"){startContra(player);return;}
  }
  const pick=chooseBid(state.hands[player],CONTRACTS,state.contract);
  if(pick){state.contract=pick;state.contractCaller=player;state.declaringTeam=player%2;state.passes=0;}else state.passes++;
  recordBid(player,pick);advanceBid();
}
function startContra(player){
  if(!state.contract||!Number.isInteger(state.declaringTeam)||player%2===state.declaringTeam)return false;
  clearSpeechQueue();state=beginContraResponse(state,player);
  showCallout("Контра","counter",player);render();
  if(state.counterTurn!==0)setTimeout(botCounter,1500);
  return true;
}
function counterBid(action){
  if(state.phase==="bidding"&&state.bidder===0&&action==="contra"){startContra(0);return;}
  if(state.phase!=="counter"||state.counterTurn!==0)return;
  resolveCounterAction(action,0);
}
function resolveCounterAction(action,player,overcallContract=null){
  const result=resolveContraResponse(state,action,player,{
    contract:overcallContract,
    forbidOvercall:settings.forbidAllTrumpAfterContra
  });
  if(!result.accepted)return false;
  state=result.state;
  if(action==="recontra")showCallout("Реконтра","counter",player);
  if(action==="overcall")recordBid(player,overcallContract);
  if(action==="overcall"){render();if(state.bidder!==0)setTimeout(botBid,1300);return true;}
  // A pass during recontra is intentionally silent; avoid the extra spoken "Пас".
  startPlayAfterAuction();
  return true;
}
function botCounter(){
  if(state.phase!=="counter"||state.counterTurn===0)return;
  const player=state.counterTurn;
  if(state.counterStage==="recontra"&&!settings.forbidAllTrumpAfterContra){
    const overcall=chooseBid(state.hands[player],CONTRACTS,state.contract);
    if(overcall){resolveCounterAction("overcall",player,overcall);return;}
  }
  const action=chooseCounter(state.hands[player],state.contract,"recontra",{
    difficulty:settings.difficulty,
    forbidOvercall:settings.forbidAllTrumpAfterContra
  });
  resolveCounterAction(action,player);
}
function startPlayAfterAuction(){
  state.hands=dealRemaining(state.hands,state.deck,state.dealer);
  state.initialHands=state.hands.map(hand=>[...hand]);
  state.phase="play";state.turn=nextSeat(state.dealer);state.announcedPlayers=[];
  state.declaredAnnouncements=[[],[],[],[]];state.belote=[0,0];state.belotePlayers=[];
  render();animateAdditionalDeal();
  if(state.turn!==0)setTimeout(botPlay,1600);
}
function play(card){if(state.phase!=="play"||state.turn!==0||state.trickResolving)return;const legal=legalCards(state.hands[0],state.trick,state.contract,0);if(!legal.some(c=>c.id===card.id))return;putCard(0,card);continuePlay();}
function putCard(player,card){
  playActionSound("card");
  if(state.tricks.length===0)announcePlayer(player);
  announceBelote(player,card);
  state.hands[player]=state.hands[player].filter(c=>c.id!==card.id);
  state.trick.push({player,card});
  state.turn=nextSeat(player);render();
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
    const label=a.type==="quad"?"Каре":(a.length===3?"Терца":a.length===4?"Петдесет":"Сто");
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
  showCallout("Белот","belote",player);
}
let calloutTimer;
function showCallout(label,kind="declaration",player=0){
  speakCall(label.replace("БЕЛОТ","Белот"));playActionSound("call");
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
  render();
  // Keep all four played cards visible, then collect the trick with a distinct sound.
  setTimeout(()=>{
    if(!state||state.phase!=="play"||state.trick.length!==4)return;
    const vectors={0:{x:0,y:150},1:{x:-155,y:0},2:{x:0,y:-150},3:{x:155,y:0}};
    const target=vectors[winner];
    for(let p=0;p<4;p++){
      const card=$("play"+p)?.firstElementChild;if(!card)continue;
      card.classList.add("trick-collecting");
      card.style.setProperty("--collect-x",`${target.x}px`);
      card.style.setProperty("--collect-y",`${target.y}px`);
    }
    playActionSound("collect");
    setTimeout(()=>{
      if(!state||state.phase!=="play"||state.trick.length!==4)return;
      state.trick=[];state.trickResolving=false;render();
      if(state.tricks.length===8){finish();return;}
      if(winner!==0)setTimeout(botPlay,850);
    },650);
  },1050);
}
function botPlay(){if(state.phase!=="play"||state.turn===0||state.trickResolving)return;const p=state.turn;const card=chooseCard(state.hands[p],state.trick,state.contract,{player:p,tricks:state.tricks,difficulty:settings.difficulty,teamScores:state.scores});putCard(p,card);continuePlay();}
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
  const handPoints=[0,0],capotBonus=[0,0];
  state.tricks.forEach((trick,index)=>{handPoints[trick.winner%2]+=trickPoints(trick.cards,state.contract);if(index===7)handPoints[trick.winner%2]+=10;});
  if(result.capot)capotBonus[state.tricks[0].winner%2]+=90;
  if(state.contract.mode==="no"){handPoints[0]*=2;handPoints[1]*=2;}
  handPoints[0]+=capotBonus[0];handPoints[1]+=capotBonus[1];
  const announcement=result.announcementPoints||[0,0],belote=result.belotePoints||[0,0];
  const side=(i)=>i===0?"НИЕ":"ВИЕ";
  const row=(label,a,b,extra="")=>`<tr class="${extra}"><th>${label}</th><td>${a}</td><td>${b}</td></tr>`;
  const finalWinner=state.scores[0]>=151||state.scores[1]>=151;
  const winnerLabel=state.scores[0]>=151?"НИЕ":"ВИЕ";
  resultPanel.innerHTML=`<div class="deal-result"><div class="result-heading"><small>BELOT PREMIUM</small><strong>${state.contract.label.toUpperCase()} (${state.declaringTeam===0?"НИЕ":"ВИЕ"})</strong><span>${result.contractMade?"ДОГОВОРЪТ Е ИЗПЪЛНЕН":"ДОГОВОРЪТ Е ВЪТРЕ"}${result.multiplier>1?` · ${result.multiplier}×`:""}</span></div><table class="result-table"><thead><tr><th></th><th>НИЕ</th><th>ВИЕ</th></tr></thead><tbody>${row("БЕЛОТИ",belote[0],belote[1])}${row("ОБЯВЯВАНЕ",announcement[0],announcement[1])}${row("ОТ РЪЦЕТЕ",handPoints[0],handPoints[1])}${row("СБОР",result.raw[0],result.raw[1])}${row("ИЗХОД",result.contractMade?(state.declaringTeam===0?"ИЗПЪЛНЕН":"ВЪТРЕ"):(state.declaringTeam===0?"ВЪТРЕ":"ИЗПЪЛНЕН"),result.contractMade?(state.declaringTeam===1?"ИЗПЪЛНЕН":"ВЪТРЕ"):(state.declaringTeam===1?"ВЪТРЕ":"ИЗПЪЛНЕН"))}${row("РЕЗУЛТАТ",result.points[0],result.points[1],"result-total")}</tbody></table><div class="result-running-total"><span>ОБЩО ЗА ПАРТИЯТА</span><strong>${state.scores[0]} : ${state.scores[1]}</strong></div>${finalWinner?`<div class="result-champion">Победител: ${winnerLabel} · 151 точки</div>`:`<div class="result-next">Следващо раздаване след <b id="resultCountdown">4</b> сек.</div>`}<button id="next" class="result-next-button">${finalWinner?"Нова игра":"Продължи"}</button></div>`;
  resultPanel.classList.remove("hidden");
  let seconds=4;const nextButton=$("next");nextButton.onclick=()=>{if(resultCountdownTimer){clearInterval(resultCountdownTimer);resultCountdownTimer=null;}if(finalWinner){state=null;start();}else start();};
  if(!finalWinner){resultCountdownTimer=setInterval(()=>{seconds--;const counter=$("resultCountdown");if(counter)counter.textContent=String(Math.max(0,seconds));if(seconds<=0){clearInterval(resultCountdownTimer);resultCountdownTimer=null;if(state?.phase==="finished")start();}},1000);}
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
function syncHandNodes(player){
  const host=$("hand"+player);if(!host)return;
  const desired=player===0?state.hands[player].map(c=>({key:c.id,card:c})):state.hands[player].map((c,i)=>({key:`back-${i}`,card:null}));
  const existing=new Map([...host.children].map(el=>[el.dataset.cardKey,el]));
  const keep=new Set(desired.map(x=>x.key));
  for(const [key,el] of existing)if(!keep.has(key))el.remove();
  for(const item of desired){
    let el=existing.get(item.key);
    if(!el){el=item.card?cardEl(item.card):document.createElement("div");if(!item.card)el.className="back";el.dataset.cardKey=item.key;}
    if(item.card){
      const isMyTurn=state.phase==="play"&&state.turn===0&&!state.trickResolving;
      const legal=isMyTurn&&legalCards(state.hands[0],state.trick,state.contract,0).some(x=>x.id===item.card.id);
      el.classList.toggle("unplayable",isMyTurn&&!legal);
      el.removeAttribute("aria-disabled");el.removeAttribute("role");el.tabIndex=-1;el.onclick=null;el.onkeydown=null;
      if(isMyTurn&&!legal){el.setAttribute("aria-disabled","true");}
      else if(isMyTurn){el.setAttribute("role","button");el.tabIndex=0;el.onclick=()=>play(item.card);el.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();play(item.card);}};}
      else el.style.opacity="1";
    }
    const position=desired.indexOf(item);
    const at=host.children[position]||null;
    if(at!==el)host.insertBefore(el,at); // Preserve keyed nodes and avoid needless detach/reinsert paints.
  }
}
function syncTrickNodes(){
  for(let p=0;p<4;p++){
    const host=$("play"+p),item=state.trick.find(x=>x.player===p),old=host.firstElementChild;
    if(!item){if(old)old.remove();continue;}
    if(old?.dataset.cardId===item.card.id)continue;
    host.replaceChildren();const el=cardEl(item.card);el.dataset.cardId=item.card.id;host.append(el);
  }
}
function render(){if(!state)return;state.hands[0]=sortHand(state.hands[0],state.contract||{mode:"no"});saveGame();renderBiddingLog();$("deckVisual").classList.toggle("dealing",false);$("deckVisual").classList.toggle("in-play",!!state.contract||["play","finished","counter"].includes(state.phase));
[0,1,2,3].forEach(p=>$ ("deckVisual").classList.remove(`dealer-${p}`));$("deckVisual").classList.add(`dealer-${state.dealer}`);$("score0").textContent=state.scores[0];$("score1").textContent=state.scores[1];$("roundInfo").textContent=`РАЗДАВАНЕ ${state.round}`;$("phase").textContent=state.phase==="cutting"?"ЦЕПЕНЕ":state.phase==="bidding"?"НАДДАВАНЕ":state.phase==="counter"?"КОНТРА":state.phase==="play"?"РАЗИГРАВАНЕ":"КРАЙ";$("contract").textContent=state.contract?.label||"—";$("contractCaller").textContent=state.contract&&Number.isInteger(state.contractCaller)?playerName(state.contractCaller):"";for(let p=0;p<4;p++){syncHandNodes(p);$("count"+p).textContent=`${state.hands[p].length} карти`;}
syncTrickNodes();
$("cutControl")?.classList.toggle("hidden",state.phase!=="cutting"||state.cutter!==0);$("bidding").classList.toggle("hidden",!((state.phase==="bidding"&&state.bidder===0)||(state.phase==="counter"&&state.counterTurn===0)));$("turnActions").classList.toggle("hidden",state.phase!=="play"||state.turn!==0);
const box=$("bidButtons");box.innerHTML="";
const myAuctionTurn=(state.phase==="bidding"&&state.bidder===0)||(state.phase==="counter"&&state.counterTurn===0);
if(state.phase==="cutting"){ $("status").textContent=state.cutter===0?"Ти цепиш картите.":`${playerName(state.cutter)} цепи картите…`; }
else if(myAuctionTurn){
  const inAuction=state.phase==="bidding";
  $("status").textContent=inAuction?"Твой ред за наддаване.":"Имаш възможност за реконтра.";
  CONTRACTS.forEach(c=>{const b=document.createElement("button");b.textContent=c.label;const mayOvercall=state.phase==="counter"&&state.counterStage==="recontra"&&!settings.forbidAllTrumpAfterContra;b.disabled=(!inAuction&&!mayOvercall)||!!state.contract&&c.order<=state.contract.order;b.title=b.disabled?"Договорът не е достъпен в този момент.":"Избери този договор.";b.onclick=()=>bid(c);box.append(b);});
  const contra=document.createElement("button");contra.textContent="Контра";contra.className="bid-secondary";
  const canContra=inAuction&&!!state.contract&&0%2!==state.declaringTeam;
  contra.disabled=!canContra;contra.onclick=()=>counterBid("contra");box.append(contra);
  const recontra=document.createElement("button");recontra.textContent="Реконтра";recontra.className="bid-secondary";
  const canRecontra=state.phase==="counter"&&state.counterStage==="recontra"&&0%2===state.declaringTeam;
  recontra.disabled=!canRecontra;recontra.onclick=()=>counterBid("recontra");box.append(recontra);
  const pass=document.createElement("button");pass.textContent="Пас";pass.className="bid-pass";pass.onclick=()=>inAuction?bid(null):counterBid("pass");box.append(pass);
}else if(state.phase==="play"&&state.turn===0){$("status").textContent="Твой ред. Избери карта.";}
else if(state.phase==="play")$("status").textContent="Компютърът мисли…";
else if(state.phase==="finished"){$("turnActions").classList.add("hidden");}}

function cardEl(c){const el=document.createElement("div");el.className="card"+(["♥","♦"].includes(c.suit)?" red":"");el.innerHTML=`<span>${c.rank}</span><span class="suit">${c.suit}</span>`;return el;}
$("cutButton")?.addEventListener("click",cutDeck);
$("homeNewGame").addEventListener("click",()=>{state=null;start();});
$("continueGame").addEventListener("click",()=>{
  const saved=loadSavedGame();if(!saved)return;state=saved;
  state.contractCaller??=null;state.cutter??=0;state.biddingHistory??=[];
  state.initialHands??=state.hands.map(hand=>[...hand]);state.counterStage??=null;
  state.declaredAnnouncements??=[[],[],[],[]];state.belotePlayers??=[];state.belote??=[0,0];
  const recovery=recoverInterruptedTrick(state);state=recovery.state;
  showGame();render();
  if(recovery.recovered){if(state.tricks.length===8)finish();else if(state.turn!==0)setTimeout(botPlay,850);return;}
  if(state.phase==="bidding"&&state.bidder!==0)setTimeout(botBid,2000);
  else if(state.phase==="counter"&&state.counterTurn!==0)setTimeout(botCounter,1500);
  else if(state.phase==="play"&&state.turn!==0)setTimeout(botPlay,850);
});
$("multiplayerButton").addEventListener("click",()=>alert("Мултиплейър режимът ще бъде добавен в следваща версия."));
$("mainMenuButton").addEventListener("click",showHome);
showHome();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) { navigator.serviceWorker.register("./service-worker.js").catch(()=>{}); }
