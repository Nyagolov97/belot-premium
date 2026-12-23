import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('home screen loads without runtime errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await expect(page.locator('#homeScreen')).toBeVisible();
  await expect(page.locator('#homeNewGame')).toBeEnabled();
  await expect(page.locator('#homeSettings')).toBeEnabled();
  await expect(page.locator('#continueGame')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('settings open, change, persist and close', async ({ page }) => {
  await page.locator('#homeSettings').click();
  await expect(page.locator('#settingsOverlay')).toBeVisible();
  await page.locator('#settingSound').check();
  await expect(page.locator('#settingsSaved')).toContainText('автоматично');
  await page.locator('#doneSettings').click();
  await expect(page.locator('#settingsOverlay')).toBeHidden();
  await page.reload();
  await page.locator('#homeSettings').click();
  await expect(page.locator('#settingSound')).toBeChecked();
});

test('new game opens table and deals five cards to each player before bidding', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#gameScreen')).toBeVisible();
  await expect(page.locator('#homeScreen')).toBeHidden();
  await expect(page.locator('#roundInfo')).toContainText('РАЗДАВАНЕ 1');
  for (let player = 0; player < 4; player++) {
    await expect(page.locator(`#count${player}`)).toHaveText('5 карти');
  }
  await expect(page.locator('#hand0 .card')).toHaveCount(5);
  const displayedCards = await page.locator('#hand0 .card').evaluateAll(cards => cards.map(card => ({ rank: card.dataset.rank, suit: card.dataset.suit })));
  const suitOrder = ['♣', '♦', '♥', '♠'];
  const normalStrength = ['A', '10', 'K', 'Q', 'J', '9', '8', '7'];
  const trumpStrength = ['J', '9', 'A', '10', 'K', 'Q', '8', '7'];
  const savedState = await page.evaluate(() => JSON.parse(localStorage.getItem('belot-premium-current-game-v1')));
  expect(displayedCards.map(card => suitOrder.indexOf(card.suit))).toEqual([...displayedCards].map(card => suitOrder.indexOf(card.suit)).sort((a, b) => a - b));
  for (const suit of suitOrder) {
    const ranks = displayedCards.filter(card => card.suit === suit).map(card => card.rank);
    const isTrump = savedState.contract?.mode === 'all' || (savedState.contract?.mode === 'trump' && savedState.contract.suit === suit);
    const strength = isTrump ? trumpStrength : normalStrength;
    expect(ranks.map(rank => strength.indexOf(rank))).toEqual(ranks.map(rank => strength.indexOf(rank)).sort((a, b) => a - b));
  }
  await expect(page.locator('#mainMenuButton')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('main menu returns from game to home', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#gameScreen')).toBeVisible();
  await page.locator('#mainMenuButton').click();
  await expect(page.locator('#homeScreen')).toBeVisible();
  await expect(page.locator('#homeNewGame')).toBeEnabled();
});
