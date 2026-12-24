import assert from "node:assert/strict";
const store = new Map();
globalThis.localStorage = {
  getItem: key => store.has(key) ? store.get(key) : null,
  setItem: (key, value) => store.set(key, value)
};
const { DEFAULT_SETTINGS, loadSettings, saveSettings } = await import("./settings.js");
assert.equal(DEFAULT_SETTINGS.forbidAllTrumpAfterContra, false);
assert.equal(loadSettings().forbidAllTrumpAfterContra, false);
saveSettings({ ...DEFAULT_SETTINGS, forbidAllTrumpAfterContra: true });
assert.equal(loadSettings().forbidAllTrumpAfterContra, true);
saveSettings({ ...DEFAULT_SETTINGS, forbidAllTrumpAfterContra: false });
assert.equal(loadSettings().forbidAllTrumpAfterContra, false);
console.log("Settings persistence tests passed.");
