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
