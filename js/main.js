import {dealInitial,dealSecondBatch,dealRemaining,shuffle,createDeck} from "./core/deck.js";
import {CONTRACTS,legalCards,trickWinnerIndex,scoreDeal,announcementChoices,resolveAnnouncements} from "./rules/rules.js";
import {chooseCard} from "./ai/bot.js";
import {loadSettings,saveSettings} from "./settings.js";
const $=id=>document.getElementById(id);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const GAME_STORAGE_KEY = "belot-premium-current-game-v1";
let state=loadSavedGame();
if(state){
  state.pendingCarry=Number(state.pendingCarry||0);
  state.announcementsByPlayer ||= [[],[],[],[]];
  state.announcementDone ||= [false,false,false,false];
  state.announcementPoints ||= [0,0];
  state.belotePoints ||= [0,0];
  state.beloteDeclared ||= [[],[],[],[]];
  state.beloteRebelote ||= [[],[],[],[]];
  state.beloteFirstRank ||= [{},{},{},{}];
  state.actionHistory ||= [];
}
let settings=loadSettings();
let audioContext=null;
let announcementTimer=null;
let pendingHumanPlay=null;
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
async function start(){
  showGame();
  const dealer=state?(state.dealer+1)%4:0;
  const first=dealInitial(dealer);
  state={dealer,hands:first.hands,deck:first.deck,phase:"dealing3",bidder:(dealer+1)%4,passes:0,contract:null,declaringTeam:null,multiplier:1,trick:[],tricks:[],bidHistory:[],scores:state?.scores||[0,0],pendingCarry:state?.pendingCarry||0,announcementsByPlayer:[[],[],[],[]],announcementDone:[false,false,false,false],announcementPoints:[0,0],belotePoints:[0,0],beloteDeclared:[[],[],[],[]],beloteRebelote:[[],[],[],[]],beloteFirstRank:[{},{},{},{}],turn:(dealer+1)%4,round:(state?.round||0)+1};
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
function pushHistory(text, player=null, kind="info") {
  if (!Array.isArray(state.actionHistory)) state.actionHistory=[];
  state.actionHistory.push({text, player, kind, at:Date.now()});
  if (state.actionHistory.length>24) state.actionHistory.shift();
}
function addBidHistory(player,contract,type=null){
  if(!Array.isArray(state.bidHistory))state.bidHistory=[];
  const text=type || (contract?contract.label:"Пас");
  state.bidHistory.push({player,text,type:contract?"contract":(text==="Пас"?"pass":"special")});
  pushHistory(`${PLAYER_NAMES[player]}: ${text}`,player,contract?"bid":"pass");
  announce(text.toUpperCase(),PLAYER_NAMES[player],contract?"bid":"pass",2600);
}
function bid(contract){
  if(state.phase!=="bidding"||state.bidder!==0)return;
  const runningFromContra=state.multiplier===2 && !settings.forbidAllTrumpAfterContra && state.bidder%2===state.declaringTeam;
  if(contract&&((state.multiplier>1&&!runningFromContra)||(state.contract&&contract.order<=state.contract.order)))return;
  playSound(contract?"bid":"card");
  if(contract){state.contract=contract;state.declaringTeam=state.bidder%2;state.multiplier=1;state.passes=0;}
  else state.passes++;
  addBidHistory(0,contract);advanceBid();
}
function specialBid(kind){
  if(state.phase!=="bidding"||state.bidder!==0||!state.contract)return;
  if(kind==="contra"&&(state.multiplier!==1||state.declaringTeam===0))return;
  if(kind==="recontra"&&(state.multiplier!==2||state.declaringTeam!==0))return;
  state.multiplier=kind==="contra"?2:4;
  addBidHistory(0,null,kind==="contra"?"КОНТРА":"РЕКОНТРА");
  state.passes=kind==="contra"?0:3;advanceBid();
}
async function advanceBid(){
  render();
  if(state.passes>=3){
    if(!state.contract){announce("ВСИЧКИ ПАСУВАХА","Започва ново раздаване.","info",1800);await sleep(1900);start();return;}
    state.phase="dealingFinal";state.hands=dealRemaining(state.hands,state.deck,state.dealer);state.turn=(state.dealer+1)%4;render();animateDeal("Раздават се последните 3 карти…");
    await sleep(2500);
    if(!state||state.phase!=="dealingFinal")return;
    state.phase="play";render();if(state.turn!==0)setTimeout(botPlay,2100);return;
  }
  state.bidder=(state.bidder+1)%4;render();if(state.bidder!==0)setTimeout(botBid,2500);
}
function botBid(){
  if(state.phase!=="bidding")return;
  const team=state.bidder%2;
  if(state.contract&&state.multiplier===1&&team!==state.declaringTeam&&Math.random()<.07){state.multiplier=2;addBidHistory(state.bidder,null,"КОНТРА");state.passes=0;advanceBid();return;}
  if(state.contract&&state.multiplier===2&&team===state.declaringTeam&&Math.random()<.06){state.multiplier=4;addBidHistory(state.bidder,null,"РЕКОНТРА");state.passes=3;advanceBid();return;}
  const canRun=state.multiplier===2&&!settings.forbidAllTrumpAfterContra&&team===state.declaringTeam;
  const available=CONTRACTS.filter(c=>(state.multiplier===1||canRun)&&(!state.contract||c.order>state.contract.order));
  const pick=available.length&&Math.random()<.28?available[Math.floor(Math.random()*available.length)]:null;
  if(pick){state.contract=pick;state.declaringTeam=team;state.multiplier=1;state.passes=0;}else state.passes++;
  addBidHistory(state.bidder,pick);advanceBid();
}
function chooseDeclaration(player, choice){
  state.announcementsByPlayer[player]=choice?.declarations||[];
  state.announcementDone[player]=true;
  const names=(choice?.declarations||[]).map(a=>a.type==="sequence"?(a.length>=5?"Квинта":a.length===4?"Кварта":"Терца"):`Каре ${a.rank}`);
  const text=settings.useHaveCall?(names.length?"ИМАМ":"Без анонс"):(names.length?names.join(" + "):"Без анонс");
  pushHistory(`${PLAYER_NAMES[player]}: ${text}`,player,"declaration");
  announce(text.toUpperCase(),PLAYER_NAMES[player],"bid",2600);
  if(state.announcementDone.every(Boolean)){
    const teams=[[],[]];
    state.announcementsByPlayer.forEach((list,p)=>teams[p%2].push(...list));
    const resolved=resolveAnnouncements(teams,state.contract);
    state.announcementPoints=resolved.points;
    const winners=[];
    resolved.winners.forEach((list,team)=>list.forEach(a=>{
      const accepted=(a.type==="sequence"?resolved.sequenceWinner:resolved.quadWinner)===team;
      if(accepted)winners.push(`${team===0?"Ти + партньор":"Противници"}: ${a.type==="sequence"?(a.length>=5?"Квинта":a.length===4?"Кварта":"Терца"):`Каре ${a.rank}`} (+${a.points})`);
    }));
    if(winners.length){pushHistory(`Спечелени анонси: ${winners.join("; ")}`,null,"declaration");announce("АНОНСИ",winners.join(" · "),"bid",3400);}
  }
}
function isValidBeloteAnnouncement(player,card){
  if(state.contract.mode==="no")return false;
  const hand=state.hands[player];
  if(!hand.some(c=>c.suit===card.suit&&c.rank===(card.rank==="Q"?"K":"Q")))return false;
  if(state.contract.mode==="trump"&&card.suit!==state.contract.suit)return false;
  if(!state.trick.length)return true;
  const lead=state.trick[0].card.suit;
  if(card.suit===lead)return true;
  if(state.contract.mode==="trump"&&card.suit===state.contract.suit&&!hand.some(c=>c.suit===lead))return true;
  if(state.contract.mode==="all"&&!hand.some(c=>c.suit===lead))return true;
  return false;
}
function handleBelote(player,card){
  const suit=card.suit;
  if(state.beloteDeclared[player].includes(suit)){
    const firstRank=state.beloteFirstRank?.[player]?.[suit];
    const isComplementary=(firstRank==="Q"&&card.rank==="K")||(firstRank==="K"&&card.rank==="Q");
    if(isComplementary&&!state.beloteRebelote[player].includes(suit)){
      state.beloteRebelote[player].push(suit);
      pushHistory(`${PLAYER_NAMES[player]}: РЕБЕЛОТ ${suit}`,player,"belote");
      announce("РЕБЕЛОТ!",PLAYER_NAMES[player],"bid",2800);
    }
    return;
  }
  if(isValidBeloteAnnouncement(player,card)){
    state.beloteDeclared[player].push(suit);
    if(!state.beloteFirstRank)state.beloteFirstRank=[{},{},{},{}];
    if(!state.beloteFirstRank[player])state.beloteFirstRank[player]={};
    state.beloteFirstRank[player][suit]=card.rank;
    state.belotePoints[player%2]+=20;
    pushHistory(`${PLAYER_NAMES[player]}: БЕЛОТ ${suit} (+20)`,player,"belote");
    announce("БЕЛОТ!",`${PLAYER_NAMES[player]} · ${suit} · +20 точки`,"bid",2800);
  }
}
function commitPlay(player,card,choice=null){
  if(!state.announcementDone[player]&&state.contract.mode!=="no")chooseDeclaration(player,choice||{declarations:[]});
  else if(!state.announcementDone[player])state.announcementDone[player]=true;
  handleBelote(player,card);
  state.hands[player]=state.hands[player].filter(c=>c.id!==card.id);
  state.trick.push({player,card});state.turn=(player+1)%4;playSound("card");
  pushHistory(`${PLAYER_NAMES[player]} изигра ${card.rank}${card.suit}`,player,"card");
  announce(`${PLAYER_NAMES[player]} изигра`,`${card.rank}${card.suit}`,"card",1900);render();
}
function play(card){
  if(state.phase!=="play"||state.turn!==0)return;
  const legal=legalCards(state.hands[0],state.trick,state.contract,0);
  if(!legal.some(c=>c.id===card.id))return;
  if(!state.announcementDone[0]&&state.contract.mode!=="no"){
    const choices=announcementChoices(state.hands[0]);
    if(choices.length>1){pendingHumanPlay=card;showDeclarationChoices(choices);return;}
    commitPlay(0,card,choices[0]||{declarations:[]});
  }else commitPlay(0,card,{declarations:[]});
  continuePlay();
}
function showDeclarationChoices(choices){
  const panel=$("declarationPanel"),buttons=$("declarationButtons");buttons.innerHTML="";
  const options=settings.useHaveCall?[
    [...choices].sort((a,b)=>b.points-a.points)[0],
    choices.find(c=>c.id==="none")
  ].filter(Boolean):choices;
  options.forEach(choice=>{const b=document.createElement("button");b.textContent=settings.useHaveCall?(choice.id==="none"?"Без анонс":"ИМАМ"):choice.label;b.onclick=()=>{const card=pendingHumanPlay;pendingHumanPlay=null;panel.classList.add("hidden");commitPlay(0,card,choice);continuePlay();};buttons.append(b);});
  panel.classList.remove("hidden");announce("ОБЯВИ АНОНС","Избери комбинацията, която искаш да обявиш.","bid",3000);
}
function continuePlay(){
  if(state.trick.length<4){if(state.turn!==0)setTimeout(botPlay,1750);return;}
  const idx=trickWinnerIndex(state.trick,state.contract),winner=state.trick[idx].player;
  state.tricks.push({cards:[...state.trick],winner});state.trick=[];state.turn=winner;playSound("trick");
  pushHistory(`${PLAYER_NAMES[winner]} печели взятка ${state.tricks.length}/8`,winner,"trick");
  announce(`${PLAYER_NAMES[winner]} печели взятката`,`${state.tricks.length} от 8 взятки`,"trick",2300);render();
  if(state.tricks.length===8){finish();return;}if(winner!==0)setTimeout(botPlay,1750);
}
function botPlay(){
  if(state.phase!=="play"||state.turn===0)return;
  const p=state.turn,card=chooseCard(state.hands[p],state.trick,state.contract);
  if(!state.announcementDone[p]&&state.contract.mode!=="no"){
    const choices=announcementChoices(state.hands[p]);
    const choice=[...choices].sort((a,b)=>b.points-a.points)[0]||{declarations:[]};
    commitPlay(p,card,choice);
  }else commitPlay(p,card,{declarations:[]});
  continuePlay();
}
function finish(){
  playSound("finish");
  const result=scoreDeal({tricks:state.tricks,contract:state.contract,declaringTeam:state.declaringTeam,multiplier:state.multiplier,announcementPoints:state.announcementPoints,belotePoints:state.belotePoints});
  const carry=Number(state.pendingCarry||0);
  if(result.winner!==null&&carry){result.points[result.winner]+=carry;state.pendingCarry=0;}
  else if(result.winner===null)state.pendingCarry=carry+Number(result.carryToNextWinner||0);
  state.scores[0]+=result.points[0];state.scores[1]+=result.points[1];
  state.lastResult={...result,points:[...result.points],pendingCarry:state.pendingCarry};
  const capotException=!!result.capot;
  const reached=state.scores.some(v=>v>=151) && state.scores[0]!==state.scores[1];
  state.phase=reached&&!capotException?"gameover":"finished";
  const resultText=`${result.points[0]} : ${result.points[1]} точки${result.capot?" · КАПО":""}${state.pendingCarry?` · Висящи: ${state.pendingCarry}`:""}`;
  $("status").textContent=`Раздаването приключи. ${resultText}.`;
  announce(state.phase==="gameover"?"КРАЙ НА ИГРАТА":"КРАЙ НА РАЗДАВАНЕТО",resultText,"finish",3500);
  pushHistory(`Резултат от раздаването: ${resultText}`,null,"finish");render();
  $("turnActions").innerHTML=state.phase==="gameover"?'<strong>Играта приключи!</strong><button id="newMatch">Нова игра</button>':'<button id="next">Следващо раздаване</button>';
  $("turnActions").classList.remove("hidden");
  const next=$(state.phase==="gameover"?"newMatch":"next");next.onclick=()=>{if(state.phase==="gameover")state=null;start();};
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
function render(){if(!state)return;saveGame();document.querySelectorAll(".seat,.player-label").forEach(el=>el.classList.remove("active-seat"));const activeSeat=state.phase==="bidding"?state.bidder:state.phase==="play"?state.turn:-1;const seatId=activeSeat===0?".player-label":activeSeat===1?".seat-left":activeSeat===2?".seat-top":activeSeat===3?".seat-right":null;if(seatId)document.querySelector(seatId)?.classList.add("active-seat");$("score0").textContent=state.scores[0];$("score1").textContent=state.scores[1];$("roundInfo").textContent=`РАЗДАВАНЕ ${state.round}`;$("phase").textContent=(state.phase==="dealing3"||state.phase==="dealing2"||state.phase==="dealingFinal")?"РАЗДАВАНЕ":state.phase==="bidding"?"НАДДАВАНЕ":state.phase==="play"?"РАЗИГРАВАНЕ":"КРАЙ";$("contract").textContent=state.contract?.label||"—";for(let p=0;p<4;p++){const h=$("hand"+p);h.innerHTML="";if(p===0){state.hands[p].forEach(c=>{const el=cardEl(c);const isMyTurn=state.phase==="play"&&state.turn===0;const legal=isMyTurn&&legalCards(state.hands[0],state.trick,state.contract,0).some(x=>x.id===c.id);if(isMyTurn&&!legal){el.classList.add("unplayable");el.setAttribute("aria-disabled","true");el.tabIndex=-1;el.onclick=null;}else if(isMyTurn){el.setAttribute("role","button");el.tabIndex=0;el.onclick=()=>play(c);el.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();play(c);}};}else{el.style.opacity="1";el.onclick=null;}h.append(el);});}else{h.innerHTML=Array.from({length:state.hands[p].length},()=>'<div class="back"></div>').join("");}}
$("deckVisual").style.opacity=state.phase==="bidding"?".32":".12";for(let p=0;p<4;p++){$("play"+p).innerHTML="";const item=state.trick.find(x=>x.player===p);if(item)$("play"+p).append(cardEl(item.card));}
const log=$("biddingLog"),entries=$("biddingEntries");
log.classList.toggle("hidden",!state.bidHistory?.length);
entries.innerHTML="";
(state.bidHistory||[]).forEach(entry=>{const li=document.createElement("li");li.innerHTML=`<span>${PLAYER_NAMES[entry.player]}</span><b class="${entry.type}">${entry.text}</b>`;entries.append(li);});
const history=$("tableHistoryEntries");if(history){history.innerHTML="";(state.actionHistory||[]).slice(-6).forEach(entry=>{const li=document.createElement("li");li.textContent=entry.text;li.dataset.kind=entry.kind;history.append(li);});$("tableHistory").classList.toggle("hidden",!(state.actionHistory||[]).length);}
$("bidding").classList.toggle("hidden",state.phase!=="bidding"||state.bidder!==0);$("turnActions").classList.toggle("hidden",state.phase!=="play"||state.turn!==0);if(state.phase==="bidding"&&state.bidder===0){$("status").textContent="Твой ред за наддаване.";const box=$("bidButtons");box.innerHTML="";CONTRACTS.forEach(c=>{const b=document.createElement("button");b.textContent=c.label;b.disabled=state.multiplier>1||(!!state.contract&&c.order<=state.contract.order);b.title=b.disabled?"Трябва да избереш по-висок договор.":"Избери този договор.";b.onclick=()=>bid(c);box.append(b);});const pass=document.createElement("button");pass.textContent="Пас";pass.className="ghost";pass.onclick=()=>bid(null);box.append(pass);if(state.contract&&state.multiplier===1&&state.declaringTeam!==0){const contra=document.createElement("button");contra.textContent="Контра";contra.onclick=()=>specialBid("contra");box.append(contra);}if(state.contract&&state.multiplier===2&&state.declaringTeam===0){const recontra=document.createElement("button");recontra.textContent="Реконтра";recontra.onclick=()=>specialBid("recontra");box.append(recontra);}}else if(state.phase==="dealing3"||state.phase==="dealing2"||state.phase==="dealingFinal"){ $("status").textContent="Картите се раздават…"; }else if(state.phase==="play"&&state.turn===0){$("status").textContent="Твой ред. Избери карта."; }else if(state.phase==="play")$("status").textContent="Компютърът мисли…";else if(state.phase==="finished"){$("turnActions").innerHTML='<button id="next">Следващо раздаване</button>';$("turnActions").classList.remove("hidden");$("next").onclick=start;}}
function cardEl(c){const el=document.createElement("div");el.className="card"+(["♥","♦"].includes(c.suit)?" red":"");el.innerHTML=`<span class="corner">${c.rank}<br>${c.suit}</span><span>${c.rank}</span><span class="suit">${c.suit}</span>`;return el;}
async function startNewGame(event){
  event?.preventDefault?.();
  const button=$("homeNewGame");
  if(button.dataset.starting==="1")return;
  button.dataset.starting="1";
  button.disabled=true;
  try{
    // Reset only the previous deal; keep match score and dealer rotation deterministic.
    const previous=loadSavedGame();
    state=previous&&Array.isArray(previous.scores)
      ? {scores:previous.scores,pendingCarry:Number(previous.pendingCarry||0),round:Number(previous.round||0),dealer:Number.isInteger(previous.dealer)?previous.dealer:3}
      : {scores:[0,0],pendingCarry:0,round:0,dealer:3};
    try{localStorage.removeItem(GAME_STORAGE_KEY);}catch{}
    await start();
  }catch(error){
    console.error("Неуспешно стартиране на нова игра:",error);
    showHome();
    const message=error?.message||"Неизвестна грешка";
    window.alert(`Неуспешно стартиране на играта: ${message}`);
  }finally{
    button.dataset.starting="0";
    button.disabled=false;
  }
}
$("homeNewGame").type="button";
$("homeNewGame").addEventListener("click",startNewGame);
// Delegated fallback keeps the New Game action available if the button is re-rendered.
$("homeScreen").addEventListener("click",event=>{
  if(event.target.closest("#homeNewGame"))startNewGame(event);
});
$("continueGame").addEventListener("click",()=>{const saved=loadSavedGame();if(!saved)return;state=saved;showGame();render();if(state.phase==="bidding"&&state.bidder!==0)setTimeout(botBid,2500);else if(state.phase==="play"&&state.turn!==0)setTimeout(botPlay,1800);else if(state.phase==="dealing3"||state.phase==="dealing2")start();else if(state.phase==="dealingFinal"){state.phase="play";render();if(state.turn!==0)setTimeout(botPlay,1800);}});
$("multiplayerButton").addEventListener("click",()=>alert("Мултиплейър режимът ще бъде добавен в следваща версия."));
$("mainMenuButton").addEventListener("click",showHome);
showHome();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) { navigator.serviceWorker.register("./service-worker.js").catch(()=>{}); }
