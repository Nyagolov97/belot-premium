import { legalCards, rankPower } from "../rules/rules.js";
export function chooseCard(hand, trick, contract) {
  const legal = legalCards(hand, trick, contract, (trick.length ? (trick[trick.length-1].player+1)%4 : null));
  if (legal.length === 1) return legal[0];
  if (!trick.length) return [...legal].sort((a,b)=>rankPower(b,contract)-rankPower(a,contract))[0];
  const winner = currentWinner(trick, contract);
  const winningCards = legal.filter(card => beats(card, winner.card, contract, trick[0].card.suit));
  if (winningCards.length) return winningCards.sort((a,b)=>rankPower(a,contract)-rankPower(b,contract))[0];
  return [...legal].sort((a,b)=>rankPower(b,contract)-rankPower(a,contract))[0];
}
function currentWinner(trick, contract) {
  let best=trick[0];
  for(const item of trick.slice(1)) if(beats(item.card,best.card,contract,trick[0].card.suit)) best=item;
  return best;
}
function beats(a,b,contract,leadSuit) {
  if(contract.mode==="trump") {
    if(a.suit===contract.suit&&b.suit!==contract.suit)return true;
    if(a.suit===b.suit)return rankPower(a,contract)>rankPower(b,contract);
    return false;
  }
  return a.suit===leadSuit&&b.suit===leadSuit&&rankPower(a,contract)>rankPower(b,contract);
}
