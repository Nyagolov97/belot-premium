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
  await expect(page.locator('#settingsSaved')).toContainText('запазени');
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

test('bidding callout keeps the latest player announcement until the next bid', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#gameScreen')).toBeVisible();
  const callout = page.locator('#biddingEntries li.current-bid');
  await expect(callout).toHaveCount(1, { timeout: 5000 });
  const firstAnnouncement = await callout.textContent();
  await expect(callout).toContainText(/Ти|противник|Партньор/);
  await expect.poll(async () => (await callout.textContent())?.trim()).not.toBe(firstAnnouncement?.trim(), { timeout: 8000 });
  await expect(callout).toHaveCount(1);
  await expect(callout).toContainText(/Ти|противник|Партньор/);
});

test('hand sorting groups suits and orders trump strength correctly', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const rules = await import('/js/rules/rules.js');
    const hand = [
      {rank:'7',suit:'♠',id:'7♠'}, {rank:'A',suit:'♣',id:'A♣'},
      {rank:'J',suit:'♥',id:'J♥'}, {rank:'9',suit:'♥',id:'9♥'},
      {rank:'10',suit:'♣',id:'10♣'}, {rank:'A',suit:'♦',id:'A♦'}
    ];
    return rules.sortHand(hand, rules.CONTRACTS.find(c => c.id === 'hearts')).map(c => c.rank+c.suit);
  });
  expect(result).toEqual(['A♣','10♣','A♦','J♥','9♥','7♠']);
});

test('game uses a fresh cache-busted script and stylesheet version', async ({ page }) => {
  await expect(page.locator('script[src*="main.js?v=36"]')).toHaveCount(1);
  await expect(page.locator('link[rel="stylesheet"][href*="main.css?v=36"]')).toHaveCount(1);
});
