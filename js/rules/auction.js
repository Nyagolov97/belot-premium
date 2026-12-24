import { nextSeat } from "../core/deck.js";

/** Start the declaring team's response after an opponent announces contra. */
export function beginContraResponse(state, contraPlayer) {
  if (!state?.contract || !Number.isInteger(state.declaringTeam) || !Number.isInteger(contraPlayer)) {
    throw new TypeError("A valid contract, declaring team and contra player are required.");
  }
  if (contraPlayer < 0 || contraPlayer > 3 || contraPlayer % 2 === state.declaringTeam) {
    throw new Error("Contra must be announced by a player on the defending team.");
  }
  let responder = nextSeat(contraPlayer);
  while (responder % 2 !== state.declaringTeam) responder = nextSeat(responder);
  return {
    ...state,
    phase: "counter",
    counterStage: "recontra",
    counterResponses: 0,
    counterTurn: responder,
    multiplier: 2
  };
}

/** Resolve the single response available to the declaring team after contra. */
export function resolveContraResponse(state, action, player, options = {}) {
  if (state?.phase !== "counter" || state.counterStage !== "recontra" || state.counterTurn !== player) {
    return { accepted: false, reason: "not-your-counter-turn", state };
  }
  if (player % 2 !== state.declaringTeam) {
    return { accepted: false, reason: "wrong-team", state };
  }
  if (action === "pass" || action === "recontra") {
    return {
      accepted: true,
      state: {
        ...state,
        phase: "counter-resolved",
        counterStage: null,
        counterTurn: null,
        multiplier: action === "recontra" ? 4 : 2
      }
    };
  }
  if (action === "overcall") {
    const contract = options.contract;
    if (options.forbidOvercall) return { accepted: false, reason: "overcall-forbidden", state };
    if (!contract || !state.contract || contract.order <= state.contract.order) {
      return { accepted: false, reason: "contract-not-higher", state };
    }
    return {
      accepted: true,
      state: {
        ...state,
        phase: "bidding",
        contract,
        contractCaller: player,
        declaringTeam: player % 2,
        multiplier: 1,
        counterStage: null,
        counterTurn: null,
        counterResponses: 0,
        passes: 0,
        bidder: nextSeat(player)
      }
    };
  }
  return { accepted: false, reason: "invalid-action", state };
}

/** The auction closes after three passes over a live contract, or four initial passes. */
export function shouldCloseAuction(consecutivePasses, hasContract) {
  return Number.isInteger(consecutivePasses) && consecutivePasses >= (hasContract ? 3 : 4);
}
