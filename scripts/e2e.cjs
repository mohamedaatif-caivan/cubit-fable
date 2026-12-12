// End-to-end smoke test in real Chromium. Optional: not part of `npm run build`.
//   npm run build && npx vite preview --port 4173 &   then   node scripts/e2e.cjs
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const URL = process.env.CUBIT_URL || 'http://localhost:4173/';
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || !detail ? '' : '  → ' + detail));
};
const key = (page, id) => page.locator(`.key[data-key="${id}"]`).click();
const keys = async (page, ids) => { for (const id of ids.split(' ')) await key(page, id); };
const inputValue = (page) => page.locator('.ta').inputValue();
const text = async (page, sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();

async function phone(browser) {
  console.log('Phone (touch, portrait)');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForSelector('.pad');

  check('device keyboard is suppressed', (await page.locator('.ta').getAttribute('inputmode')) === 'none');
  await keys(page, 'd5 ft d6 f1_2 in add d3 ft d2 f3_4 in');
  check('keypad types a tape sum', (await inputValue(page)) === `5'6 1/2" + 3'2 3/4"`, await inputValue(page));
  check('live answer', (await text(page, '.lead-value .sr')) === `8' 9 1/4"`, await text(page, '.lead-value .sr'));
  check('lengths are underlined as one', (await page.locator('.hl .q-s').count()) === 2);
  await key(page, 'eq');
  check('= clears the input', (await inputValue(page)) === '');
  check('= adds to the tape', (await page.locator('.pline').count()) === 1);

  await keys(page, 'd6 f1_2 f3_4');
  check('a second fraction key corrects the first', (await inputValue(page)) === '6 3/4', await inputValue(page));
  await keys(page, 'in add bs');
  check('backspace removes a whole operator', (await inputValue(page)) === '6 3/4"', await inputValue(page));
  await key(page, 'clr');
  check('one fraction row by default', (await page.locator('.fr').count()) === 1 && (await page.locator('.fr .key').count()) === 8);
  await keys(page, 'd2');
  await page.locator('.k-swap').click();
  await key(page, 'f11_16');
  check('16ths key gives sixteenths for one entry', (await inputValue(page)) === '2 11/16' && (await page.locator('.key[data-key="f1_2"]').count()) === 1, await inputValue(page));
  await key(page, 'clr');
  await key(page, 'mul');
  check('an operator first carries on from ans', (await inputValue(page)) === 'ans × ', await inputValue(page));
  await key(page, 'd2');
  check('ans × 2', (await text(page, '.lead-value .sr')) === `17' 6 1/2"`, await text(page, '.lead-value .sr'));
  await key(page, 'clr');

  await keys(page, 'd1 d2 ft mul d1 d4 ft');
  await page.locator('.k-toggle').click();
  await key(page, 'to');
  await page.locator('.sheet .btn', { hasText: 'm²' }).click();
  check('convert picker writes "to m²"', (await inputValue(page)) === `12' × 14' to m²`, await inputValue(page));
  check('area in m²', (await text(page, '.lead-value .sr')) === 'about 15.608 m²', await text(page, '.lead-value .sr'));
  await key(page, 'eq');

  // Back closes whatever is open, one layer at a time.
  await page.locator('.bar-btn').first().click();
  await page.locator('.entry-main').first().click();
  await page.locator('.entry-actions .btn', { hasText: 'Save' }).click();
  check('two layers open', (await page.locator('.sheet').count()) === 2);
  await page.goBack();
  check('Back closes the top layer', (await page.locator('.sheet').count()) === 1);
  await page.goBack();
  check('Back closes the sheet', (await page.locator('.sheet').count()) === 0);

  // Bad input: shown where it is, with a reason.
  await page.locator('.ta').fill(`5'6" + 3`);
  check('error is one short phrase', (await text(page, '.reading .error')) === 'Unit needed: ft or in?', await text(page, '.reading .error'));
  await page.locator('.fix').nth(1).click();
  check('one tap settles the unit', (await inputValue(page)) === `5'6" + 3"`, await inputValue(page));
  await page.locator('.ta').fill(`5' +`);
  check('an unfinished sum is not called an error', (await page.locator('.reading .error').count()) === 0);
  await key(page, 'eq');
  check('until = is refused', (await text(page, '.reading .error')) === 'Nothing after “+”', await text(page, '.reading'));
  await page.locator('.ta').fill(`5'6" + 3`);
  check('error is marked in place', (await text(page, '.hl .err')) === '3');
  await page.locator('.ta').fill('1m + 1');
  check('assumed unit is flagged', (await text(page, '.reading .assume')) === 'Unit assumed: m' && (await text(page, '.hl .as')) === '1', await text(page, '.reading'));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('no sideways scrolling', overflow <= 0, String(overflow));

  // Settings: self-test and theme.
  await page.locator('.bar-btn[aria-label="Settings"]').click();
  await page.getByText('Run self-test').click();
  check('self-test passes on this device', /^\d+ passed/.test(await text(page, '.st-ok')), await text(page, '.st-ok'));
  await page.locator('.seg button', { hasText: 'Dark' }).click();
  const dark = await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 2000 }).then(() => true, () => false);
  check('dark theme applies', dark);
  await page.goBack();

  // Landscape: same app, keypad beside the display.
  await page.setViewportSize({ width: 780, height: 360 });
  await page.waitForSelector('.pad-land');
  const fits = await page.evaluate(() => {
    const pad = document.querySelector('.pad').getBoundingClientRect();
    const k = [...document.querySelectorAll('.key')].map((el) => el.getBoundingClientRect());
    return pad.bottom <= window.innerHeight + 1 && k.every((r) => r.width >= 36 && r.height >= 36 && r.bottom <= window.innerHeight + 1);
  });
  check('landscape keypad fits with usable keys', fits);

  await page.reload();
  await page.waitForSelector('.pline');
  check('tape survives a reload', (await page.locator('.pline').count()) === 2);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

async function desktop(browser) {
  console.log('Desktop (keyboard)');
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 840 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForSelector('.tapecol');
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

  check('no keypad with a mouse', (await page.locator('.pad').count()) === 0);
  check('the input has the keyboard', await page.evaluate(() => document.activeElement.classList.contains('ta')));
  await page.keyboard.type(`5'6 1/2" + 3'-2 3/4"`);
  await page.keyboard.press(`${mod}+c`);
  check('Ctrl+C copies the answer', (await clip()) === `8' 9 1/4"`, await clip());
  await page.keyboard.press('Alt+3');
  check('Alt+3 copies the third unit', (await clip()) === '8.771 ft', await clip());
  await page.keyboard.press('Alt+Shift+2');
  check('Alt+Shift copies the bare number', (await clip()) === '105.25', await clip());
  await page.keyboard.press('Enter');
  check('Enter adds to the tape', (await page.locator('.entry').count()) === 1);

  await page.keyboard.type(`12' x 14' # bedroom 2`);
  await page.keyboard.press('Enter');
  check('# adds a note', (await text(page, '.entry-note')) === 'bedroom 2');
  await page.keyboard.type(`@wall = 8' 1 1/8"`);
  await page.keyboard.press('Enter');
  check('@name = saves a value', (await text(page, '.val .name')) === '@wall');
  await page.keyboard.type('@wall x 2');
  await page.keyboard.press('Enter');
  await page.locator('.entry-main').first().click();
  check('tape records the saved value used', (await text(page, '.entry-refs')).includes(`@wall = 8' 1 1/8"`), await text(page, '.entry-refs'));
  await page.locator('.ta').click();

  await page.keyboard.press('ArrowUp');
  check('↑ recalls the last line', (await inputValue(page)) === '@wall x 2', await inputValue(page));
  await page.keyboard.press('Escape');
  check('Esc clears', (await inputValue(page)) === '');

  await page.keyboard.press(`${mod}+s`);
  await page.waitForSelector('.save-form');
  await page.keyboard.type('run');
  await page.keyboard.press('Enter');
  check('Ctrl+S saves the answer under a name', (await page.locator('.val .name', { hasText: '@run' }).count()) === 1);
  await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('ta'));
  await page.keyboard.press(`${mod}+z`);
  check('Ctrl+Z undoes it', (await page.locator('.val .name', { hasText: '@run' }).count()) === 0);

  await page.keyboard.press('F1');
  check('F1 opens help', (await page.locator('.sheet[aria-label="How to type it"]').count()) === 1);
  await page.keyboard.press('Escape');
  check('Esc closes help', (await page.locator('.sheet').count()) === 0);

  // Copy formats
  await page.keyboard.type(`5'6 1/2"`);
  await page.locator('.bar-btn[aria-label="Settings"]').click();
  await page.getByRole('radio', { name: 'CAD' }).click();
  await page.keyboard.press('Escape');
  await page.locator('.lead-value').click();
  check('CAD copy format', (await clip()) === `5'6-1/2"`, await clip());
  await page.locator('.lead-value').click({ modifiers: ['Shift'] });
  check('Shift+click copies the number', (await clip()) === '66.5', await clip());
  await page.keyboard.press('Escape');

  // Export, backup, erase, restore
  const [csv] = await Promise.all([page.waitForEvent('download'), page.keyboard.press(`${mod}+e`)]);
  const csvText = fs.readFileSync(await csv.path(), 'utf8');
  check('CSV has every line', csvText.trim().split('\r\n').length === 5 && csvText.includes('bedroom 2'), csvText.slice(0, 200));
  check('CSV quotes inch marks safely', csvText.includes('"5\'6 1/2"" + 3\'-2 3/4"""'));
  check('CSV cells cannot run as formulas', csvText.includes('" @wall = 8\' 1 1/8"""'));

  await page.locator('.bar-btn[aria-label="Settings"]').click();
  const [bk] = await Promise.all([page.waitForEvent('download'), page.getByText('Back up').click()]);
  const bkPath = path.join(path.dirname(await bk.path()), 'cubit-backup.json');
  await bk.saveAs(bkPath);
  await page.getByText('Erase all').click();
  await page.locator('.sheet .btn.solid', { hasText: 'Erase' }).click();
  check('erase empties the tape', (await page.locator('.entry').count()) === 0);
  await page.locator('input[type=file]').setInputFiles(bkPath);
  await page.locator('.sheet .btn.solid', { hasText: 'Restore' }).click();
  await page.waitForSelector('.entry');
  check('restore brings the tape back', (await page.locator('.entry').count()) === 4);
  check('restore brings saved values back', (await page.locator('.val .name', { hasText: '@wall' }).count()) === 1);
  await page.keyboard.press('Escape');

  check('no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

async function offline(browser) {
  console.log('Installed app (service worker)');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } });
  const page = await ctx.newPage();
  await page.goto(URL);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  check('manifest uses relative paths', manifest.start_url === './' && manifest.scope === './' && manifest.icons.length >= 3);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.ta');
  await page.locator('.ta').fill(`1' / 3`);
  check('works offline after first load', (await text(page, '.lead-value .sr')) === '4"', await text(page, '.lead-value .sr'));
  await ctx.setOffline(false);

  // Pretend a new version was deployed: the worker file changes.
  const sw = path.join(__dirname, '..', 'dist', 'sw.js');
  if (fs.existsSync(sw) && URL.includes('localhost')) {
    const original = fs.readFileSync(sw, 'utf8');
    try {
      fs.writeFileSync(sw, original.replace(/const VERSION = '([^']+)'/, "const VERSION = '$1-next'"));
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
      await page.waitForSelector('.toast-act', { timeout: 10000 });
      check('an update is announced, not forced', (await text(page, '.toast')).includes('Update ready'));
      await Promise.all([page.waitForEvent('load'), page.locator('.toast-act').click()]);
      await page.waitForSelector('.ta');
      const cachesNow = await page.evaluate(() => caches.keys());
      check('accepting the update reloads onto it', cachesNow.length === 1 && cachesNow[0].endsWith('-next'), cachesNow.join(','));
    } finally {
      fs.writeFileSync(sw, original);
    }
  }
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await phone(browser);
    await desktop(browser);
    await offline(browser);
  } finally {
    await browser.close();
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
