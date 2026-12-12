// Takes the screenshots in screenshots/ from a running build.
//   npm run build && npx vite preview --port 4173 &   then   npm run screenshots
const { chromium } = require('playwright');
const path = require('node:path');

const URL = process.env.CUBIT_URL || 'http://localhost:4173/';
const OUT = path.join(__dirname, '..', 'screenshots');

const PHONE = { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
const PHONE_LAND = { viewport: { width: 800, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

// A morning's work on a small job, so the tape and saved values look real.
const JOB = [
  `@wall = 8' 1 1/8"  # stud wall height`,
  `12' x 14'  # bedroom 2 floor`,
  `(12' + 14') x 2 x @wall  # bedroom 2 walls`,
  `24' x 30' x 4" to yd3  # garage slab`,
  `ans + 10%  # slab with waste`,
  `2440mm - 3 1/2" - 1 1/2"`,
];
const LIVE = `5'6 1/2" + 3'-2 3/4"`;

async function open(browser, device, scheme, job = JOB) {
  const ctx = await browser.newContext({ ...device, colorScheme: scheme, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(URL);
  await page.waitForSelector('.ta');
  for (const line of job) {
    await page.locator('.ta').fill(line);
    await page.keyboard.press('Enter');
  }
  await page.waitForTimeout(2800); // let the "saved" notice go away
  return { ctx, page };
}

async function shot(page, name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  console.log('  ' + name + '.png');
}

(async () => {
  const browser = await chromium.launch();

  for (const scheme of ['light', 'dark']) {
    const { ctx, page } = await open(browser, DESK, scheme);
    await page.locator('.ta').fill(LIVE);
    await page.locator('.entry-main').nth(3).click();
    await page.locator('.ta').focus();
    await shot(page, 'desktop-' + scheme);
    await ctx.close();
  }

  for (const scheme of ['light', 'dark']) {
    const { ctx, page } = await open(browser, PHONE, scheme);
    await page.locator('.ta').fill(LIVE);
    await shot(page, 'phone-portrait-' + scheme);
    await ctx.close();
  }

  for (const scheme of ['light', 'dark']) {
    const { ctx, page } = await open(browser, PHONE_LAND, scheme);
    await page.locator('.ta').fill(LIVE);
    await shot(page, 'phone-landscape-' + scheme);
    await ctx.close();
  }

  // A few more moments worth seeing.
  {
    const { ctx, page } = await open(browser, PHONE, 'light');
    await page.locator('.ta').fill(`5'6" + 3`);
    await shot(page, 'phone-unit-question');
    await page.locator('.ta').fill('2.4m + 1.2 + 0.6');
    await shot(page, 'phone-unit-assumed');
    await page.locator('.ta').fill(`sqrt(9'^2 + 12'^2) to mm`);
    await page.locator('.k-toggle').click();
    await shot(page, 'phone-more-keys');
    await page.locator('.k-toggle').click();
    await page.locator('.ta').fill(`3' 4`);
    await page.locator('.k-swap').click();
    await shot(page, 'phone-sixteenths');
    await page.locator('.k-swap').click();
    await page.locator('.ta').fill('');
    await page.locator('.bar-btn').first().click();
    await page.locator('.entry-main').nth(3).click();
    await shot(page, 'phone-tape');
    await page.goBack();
    await page.locator('.bar-btn[aria-label="Help"]').click();
    await shot(page, 'phone-help');
    await page.goBack();
    await page.locator('.bar-btn[aria-label="Settings"]').click();
    await page.locator('.sheet-body').evaluate((el) => el.scrollTo(0, 150));
    await shot(page, 'phone-settings');
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, PHONE, 'light', []);
    await shot(page, 'phone-first-run');
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, DESK, 'light');
    await page.locator('.bar-btn[aria-label="Settings"]').click();
    await page.locator('.sheet-body').evaluate((el) => el.scrollTo(0, 1150));
    await shot(page, 'desktop-settings');
    await page.keyboard.press('Escape');
    await page.keyboard.press('F1');
    await shot(page, 'desktop-help');
    await ctx.close();
  }
  {
    // Next to a spreadsheet: a narrow window with keyboard and mouse.
    const { ctx, page } = await open(browser, { viewport: { width: 460, height: 900 }, deviceScaleFactor: 2 }, 'light');
    await page.locator('.ta').fill(`148 sq ft - 5% to m2`);
    await shot(page, 'desktop-narrow');
    await ctx.close();
  }

  await browser.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
