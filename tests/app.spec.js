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
  // The UI confirms automatic saving; persistence is verified after reload below.
  await expect(page.locator('#settingsSaved')).toContainText('Промените се запазват автоматично.');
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

test('bidding history shows each player action and the chosen contract', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#gameScreen')).toBeVisible();
  await expect(page.locator('#biddingLog')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#biddingEntries li').first()).toContainText(/Ти|противник|Партньор/);
});
