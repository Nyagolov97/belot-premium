# BELOT Premium — Prototype v0.4

Offline-first Bulgarian Belot prototype. Rules reference: https://belot.bg/belot/rules/

## Run locally
Use a local static server (ES modules and service workers do not run reliably from `file://`). With Node installed, run `npx serve .` from this folder, or publish the folder to GitHub Pages.

## Included in this increment
- Premium-style main menu with Continue Game, New Game, Multiplayer and Settings entries.
- Current game state is saved locally so Continue Game can restore the last saved deal.
- Multiplayer is a clearly marked placeholder; online play is not implemented.
- Match target is fixed at 151 points; the 101/301 choices have been removed.
- Classic Bulgarian Belot remains the default ruleset. Optional rule toggles remain separate and off by default.
- Sound/music preferences and AI difficulty selection remain in Settings.
- Existing core rules and targeted unit tests retained.

## Not yet complete / not certified
- The optional “Имам” and “Без Всичко коз при контра” settings are not yet connected to the gameplay rules.
- Sound and music controls are preferences only; audio assets/playback are not implemented.
- Difficulty selection is saved, but the AI strategy does not yet vary by difficulty.
- Full announcement timing/integration, full contra/recontra bidding, carry-over scoring and all special rounding cases still need implementation and reference-based tests.
- Multiplayer backend is not implemented.
- UI has not been browser/device tested.

This is a development prototype, not yet a complete or rules-certified Belot game.


## v0.5 — Refined main menu
- Refined responsive premium home screen for mobile and desktop.
- Continue Game is highlighted only when a valid saved game exists; otherwise New Game is highlighted.
- Fixed match target remains 151 points.
- Classic Belot.BG rules remain unchanged; optional house rules remain off by default.
- Multiplayer remains a clearly marked future feature.
