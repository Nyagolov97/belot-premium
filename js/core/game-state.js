/** Recover a deal saved during the visual collection phase of a completed trick. */
export function recoverInterruptedTrick(savedState) {
  if (!savedState || savedState.phase !== "play" || savedState.trickResolving !== true || !Array.isArray(savedState.trick) || savedState.trick.length !== 4) {
    return { state: savedState, recovered: false };
  }
  return {
    recovered: true,
    state: { ...savedState, trick: [], trickResolving: false }
  };
}

/** Return the winner once a team reaches the target; a tied threshold continues. */
export function getGameWinner(scores, target = 151) {
  if (!Array.isArray(scores) || scores.length !== 2 || !scores.every(Number.isFinite) || !Number.isFinite(target) || target <= 0) return null;
  const [a, b] = scores;
  if (a < target && b < target) return null;
  if (a === b) return null;
  return a > b ? 0 : 1;
}

/** Create a clean next-deal state while preserving match totals and carry. */
export function createNextDealState(previous, deal, dealer, firstBidder) {
  if (!previous || !deal || !Array.isArray(deal.hands) || deal.hands.length !== 4 || !Array.isArray(deal.deck)) throw new TypeError("Previous state and a valid deal are required.");
  return {
    dealer, hands: deal.hands, initialHands: deal.hands.map(hand => [...hand]), deck: deal.deck,
    phase: "cutting", bidder: firstBidder, passes: 0, contract: null, contractCaller: null,
    declaringTeam: null, multiplier: 1, counterStage: null, counterTurn: null, trick: [], tricks: [],
    scores: [...(previous.scores || [0,0])], pending: [...(previous.pending || [0,0])],
    turn: firstBidder, round: (previous.round || 0) + 1, biddingHistory: [],
    announcements: [0,0], declaredAnnouncements: [[],[],[],[]], belote: [0,0], belotePlayers: []
  };
}
