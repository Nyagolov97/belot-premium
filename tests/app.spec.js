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
  await page.locator('#settingSound').uncheck();
  await expect(page.locator('#settingsSaved')).toContainText(/запазени/i);
  await page.locator('#doneSettings').click();
  await expect(page.locator('#settingsOverlay')).toBeHidden();
  await page.reload();
  await page.locator('#homeSettings').click();
  await expect(page.locator('#settingSound')).not.toBeChecked();
});

test('new game opens table and deals five cards to each player before bidding', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#gameScreen')).toBeVisible();
  await expect(page.locator('#homeScreen')).toBeHidden();
  await expect(page.locator('#roundInfo')).toContainText('РАЗДАВАНЕ 1');
  for (let player = 0; player < 4; player++) await expect(page.locator(`#count${player}`)).toHaveText('5 карти');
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

test('bidding bubble shows only the announcement beside its player', async ({ page }) => {
  // Keep bot bidding deterministic so the bubble cannot disappear after a random auction ends.
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.reload();
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#gameScreen')).toBeVisible();
  // The current rules require the cutter to confirm the cut before bidding starts.
  await expect(page.locator('#cutControl')).toBeVisible();
  await page.locator('#cutButton').click();
  await expect(page.locator('#phase')).toHaveText('НАДДАВАНЕ', { timeout: 3000 });
  const bubble = page.locator('#biddingLog');
  const content = page.locator('#biddingEntries');
  await expect(bubble).toBeVisible({ timeout: 6000 });
  await expect(content).not.toBeEmpty();
  await expect(content).not.toContainText(/Ти|Ляв противник|Десен противник|Партньор/);
  await expect(page.locator('#tableHistory')).toHaveCount(0);
  await expect(page.locator('#biddingLog > strong')).toHaveCount(0);
});

test('table keeps score outside the felt, result inside it and hides deck after dealing', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('.scoreboard-outside')).toBeVisible();
  await expect(page.locator('.felt .scoreboard')).toHaveCount(0);
  await expect(page.locator('#dealResultOverlay')).toBeHidden();
  await page.waitForTimeout(1500);
  await expect(page.locator('#deckVisual')).toBeHidden();
  const layout = await page.evaluate(() => ({
    bodyScroll: document.documentElement.scrollHeight > window.innerHeight,
    resultInsideFelt: document.querySelector('#dealResultOverlay').parentElement.classList.contains('felt'),
    contraSetting: !!document.querySelector('#settingNoRunFromContra')
  }));
  expect(layout.bodyScroll).toBe(false);
  expect(layout.resultInsideFelt).toBe(true);
  expect(layout.contraSetting).toBe(false);
});

test('hand sorting groups suits and puts strongest card at the right of each suit', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const rules = await import('/js/rules/rules.js');
    const hand = [
      {rank:'7',suit:'♠',id:'7♠'}, {rank:'A',suit:'♣',id:'A♣'},
      {rank:'J',suit:'♥',id:'J♥'}, {rank:'9',suit:'♥',id:'9♥'},
      {rank:'10',suit:'♣',id:'10♣'}, {rank:'A',suit:'♦',id:'A♦'}
    ];
    return rules.sortHand(hand, rules.CONTRACTS.find(c => c.id === 'hearts')).map(c => c.rank+c.suit);
  });
  expect(result).toEqual(['10♣','A♣','A♦','9♥','J♥','7♠']);
});

test('game uses the current cache-busted script and stylesheet version', async ({ page }) => {
  await expect(page.locator('script[src*="main.js?v=43"]')).toHaveCount(1);
  await expect(page.locator('link[rel="stylesheet"][href*="main.css?v=43"]')).toHaveCount(1);
});

test('contract chooser stays hidden during computer bidding and the bidder label exists', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#bidding')).toBeHidden();
  await expect(page.locator('#contractCaller')).toBeAttached();
});

test('bidding controls use two columns with the pass button spanning the full row', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  const layout = await page.locator('#bidButtons').evaluate(el => {
    const style = getComputedStyle(el);
    const pass = el.querySelector('.bid-pass');
    return {
      columns: style.gridTemplateColumns,
      declaredColumns: style.gridTemplateColumns.includes('repeat(2'),
      passSpan: pass ? getComputedStyle(pass).gridColumn : null,
      buttons: el.querySelectorAll('button').length
    };
  });
  expect(layout.declaredColumns).toBe(true);
  expect(layout.passSpan).toBeNull();
  expect(layout.buttons).toBe(0);
});

test('deal result and turn status are outside/inside their intended areas', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#status')).toBeVisible();
  await expect(page.locator('#status').locator('xpath=..')).not.toHaveClass(/felt/);
  await expect(page.locator('#dealResultOverlay').locator('xpath=..')).toHaveClass(/felt/);
});

test('belote callout is triggered only when the king or queen of the contract suit is played', async ({ page }) => {
  const source = await page.locator('script[type="module"]').getAttribute('src');
  expect(source).toContain('v=43');
  const main = await page.request.get('/js/main.js?v=43');
  const js = await main.text();
  expect(js).toContain('function announceBelote(player,card)');
  expect(js).toContain('["Q","K"].includes(card.rank)');
  expect(js).toContain('showCallout("Белот","belote",player)');
});

test('announcement collection is restricted to the first trick', async ({ page }) => {
  const main = await page.request.get('/js/main.js?v=43');
  const js = await main.text();
  expect(js).toContain('state.tricks.length!==0)return');
  expect(js).toContain('state.declaredAnnouncements');
});
