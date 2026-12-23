const STORAGE_KEY = "belot-premium-settings-v1";
export const DEFAULT_SETTINGS = Object.freeze({
  sound: true,
  music: true,
  useHaveCall: false,
  forbidAllTrumpAfterContra: false,
  difficulty: "normal",
  targetScore: 151
});

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      sound: saved.sound ?? DEFAULT_SETTINGS.sound,
      music: saved.music ?? DEFAULT_SETTINGS.music,
      useHaveCall: saved.useHaveCall ?? false,
      forbidAllTrumpAfterContra: saved.forbidAllTrumpAfterContra ?? saved.noRunFromContra ?? false,
      difficulty: ["easy", "normal", "hard", "expert"].includes(saved.difficulty) ? saved.difficulty : "normal",
      targetScore: 151
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
