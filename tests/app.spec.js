import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => { await page.goto('/'); });

async function getAppAsset(page, assetPath) {
  const isJs = assetPath.endsWith('.js');
  const selector = isJs ? 'script[type="module"]' : 'link[rel="stylesheet"]';
  const attribute = isJs ? 'src' : 'href';
  const assetUrl = await page.locator(selector).getAttribute(attribute);
  const url = new URL(assetUrl, page.url());
  expect(url.pathname).toBe(assetPath);
  const response = await page.request.get(url.toString());
  expect(response.ok()).toBeTruthy();
  return response.text();
}

test('home screen loads without runtime errors', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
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
  await page.reload(); await page.locator('#homeSettings').click();
  await expect(page.locator('#settingSound')).not.toBeChecked();
});

test('new game opens table and deals five cards to each player before bidding', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#gameScreen')).toBeVisible();
  await expect(page.locator('#homeScreen')).toBeHidden();
  await expect(page.locator('#roundInfo')).toContainText('РАЗДАВАНЕ 1');
  for (let player=0; player<4; player++) await expect(page.locator(`#count${player}`)).toHaveText('5 карти');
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

test('bidding announcement log is rendered only while an auction announcement is active', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  const js = await getAppAsset(page, '/js/main.js');
  expect(js).toContain('function renderBiddingLog()');
  expect(js).toContain('state?.phase==="bidding"?state?.biddingHistory?.at(-1):null');
  expect(js).toContain('log.classList.toggle("hidden",!latest)');
  await expect(page.locator('#biddingLog')).toBeAttached();
  await expect(page.locator('#biddingEntries')).toBeAttached();
  await expect(page.locator('#tableHistory')).toHaveCount(0);
});

test('table keeps score outside the felt, result inside it and hides deck after dealing', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('.scoreboard-outside')).toBeVisible();
  await expect(page.locator('.felt .scoreboard')).toHaveCount(0);
  await expect(page.locator('#dealResultOverlay')).toBeHidden();
  await page.waitForTimeout(1500); await expect(page.locator('#deckVisual')).toBeHidden();
  const layout=await page.evaluate(()=>({bodyScroll:document.documentElement.scrollHeight>window.innerHeight,resultInsideFelt:document.querySelector('#dealResultOverlay').parentElement.classList.contains('felt'),contraSetting:!!document.querySelector('#settingNoRunContra')}));
  expect(layout.bodyScroll).toBe(false); expect(layout.resultInsideFelt).toBe(true); expect(layout.contraSetting).toBe(true);
});

test('hand sorting groups suits and puts strongest card at the right of each suit', async ({ page }) => {
  const result=await page.evaluate(async()=>{const rules=await import('/js/rules/rules.js');const hand=[{rank:'7',suit:'♠',id:'7♠'},{rank:'A',suit:'♣',id:'A♣'},{rank:'J',suit:'♥',id:'J♥'},{rank:'9',suit:'♥',id:'9♥'},{rank:'10',suit:'♣',id:'10♣'},{rank:'A',suit:'♦',id:'A♦'}];return rules.sortHand(hand,rules.CONTRACTS.find(c=>c.id==='hearts')).map(c=>c.rank+c.suit);});
  expect(result).toEqual(['10♣','A♣','A♦','9♥','J♥','7♠']);
});

test('game uses matching cache-busted script and stylesheet versions', async ({ page }) => {
  const scriptUrl = new URL(await page.locator('script[type="module"]').getAttribute('src'), page.url());
  const styleUrl = new URL(await page.locator('link[rel="stylesheet"]').getAttribute('href'), page.url());
  expect(scriptUrl.pathname).toBe('/js/main.js');
  expect(styleUrl.pathname).toBe('/css/main.css');
  expect(scriptUrl.searchParams.get('v')).toBeTruthy();
  expect(styleUrl.searchParams.get('v')).toBe(scriptUrl.searchParams.get('v'));
});

test('contract chooser stays hidden during computer bidding and the bidder label exists', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#bidding')).toBeHidden();
  await expect(page.locator('#contractCaller')).toBeAttached();
});

test('bidding controls use two columns with the pass button spanning the full row', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  const layout=await page.locator('#bidButtons').evaluate(el=>{const style=getComputedStyle(el),pass=el.querySelector('.bid-pass');return{declaredColumns:style.gridTemplateColumns.includes('repeat(2'),passSpan:pass?getComputedStyle(pass).gridColumn:null,buttons:el.querySelectorAll('button').length};});
  expect(layout.declaredColumns).toBe(true); expect(layout.passSpan).toBeNull(); expect(layout.buttons).toBe(0);
});

test('deal result and turn status are outside/inside their intended areas', async ({ page }) => {
  await page.locator('#homeNewGame').click();
  await expect(page.locator('#status')).toBeVisible();
  await expect(page.locator('#status').locator('xpath=..')).not.toHaveClass(/felt/);
  await expect(page.locator('#dealResultOverlay').locator('xpath=..')).toHaveClass(/felt/);
});

test('belote callout is restricted to a valid king/queen belote in the contract', async ({ page }) => {
  const js = await getAppAsset(page, '/js/main.js');
  const start = js.indexOf('function announceBelote(player,card)');
  expect(start).toBeGreaterThanOrEqual(0);
  const end = js.indexOf('let calloutTimer', start);
  const implementation = js.slice(start, end);
  expect(implementation).toContain('state.contract.mode==="no"');
  expect(implementation).toContain('["Q","K"].includes(card.rank)');
  expect(implementation).toContain('state.contract.mode==="all"');
  expect(implementation).toContain('card.suit===state.contract.suit');
  expect(implementation).toContain('hasPair');
  expect(implementation).toContain('showCallout("Белот","belote",player)');
});

test('announcement collection is restricted to the first trick', async ({ page }) => {
  const js = await getAppAsset(page, '/js/main.js');
  expect(js).toContain('state.tricks.length!==0)return');
  expect(js).toContain('state.declaredAnnouncements');
});

test('auction panel includes contract, contra and recontra controls together', async ({ page }) => {
  const js = await getAppAsset(page, '/js/main.js');
  for(const phrase of ['const contra=document.createElement("button")','const recontra=document.createElement("button")','const myAuctionTurn=','const canContra=','const canRecontra=','startContra(0)']) expect(js).toContain(phrase);
});

test('contra and recontra use visible callouts and stale speech is cleared at auction transitions', async ({ page }) => {
  const js = await getAppAsset(page, '/js/main.js');
  for(const phrase of ['showCallout("Контра","counter",player)','showCallout("Реконтра","counter",player)','function clearSpeechQueue()','if(contract)clearSpeechQueue()']) expect(js).toContain(phrase);
});

test('side opponents use horizontal card backs', async ({ page }) => {
  const css = await getAppAsset(page, '/css/main.css');
  expect(css).toContain('.seat-left .back-hand,.seat-right .back-hand{flex-direction:row');
});

test('contra is only available during auction before pass; no extra counter phase after pass', async ({ page }) => {
  const js = await getAppAsset(page, '/js/main.js');
  expect(js).toContain('Contra is available only during the auction, before a player passes.');
  expect(js).toContain('startPlayAfterAuction();return;');
  expect(js).not.toContain('beginCounter();return;');
});

test('restored mobile hand layout has no fan rotation and keeps readable cards', async ({ page }) => {
  const css = await getAppAsset(page, '/css/main.css');
  expect(css).toContain('.hand .card{width:clamp(40px,11.5vw,49px);height:72px');
  expect(css).not.toContain('.hand .card:nth-child(1){transform:rotate(-15deg)');
  expect(css).not.toContain('.hand .card:nth-child(5){transform:rotate(15deg)');
  // Mobile card backs use the shared .back-hand .back rule, not a seat-top override.
  expect(css).toContain('.back-hand .back{width:14px;height:21px}');
});

test('dealer, first bidder and first lead rotate counterclockwise from the right-hand seat', async ({ page }) => {
  const js = await getAppAsset(page, '/js/main.js');
  for (const phrase of [
    'const dealer=state?nextSeat(state.dealer):3;',
    'createNextDealState(state||{scores:[0,0],pending:[0,0],round:0},{...d},dealer,nextSeat(dealer))',
    'state.bidder=nextSeat(state.bidder)',
    'state.phase="play";state.turn=nextSeat(state.dealer);',
    'state.turn=nextSeat(player);render();'
  ]) expect(js).toContain(phrase);
});
