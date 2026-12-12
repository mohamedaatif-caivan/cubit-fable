// Renders the PNG app icons from the SVG mark. Run with: node scripts/make-icons.cjs
// (needs Playwright with Chromium available on this machine).
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');

const mark = (inset, radius) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
  <rect width="64" height="64" rx="${radius}" fill="#FFC629"/>
  <g transform="translate(32 32) scale(${1 - inset * 2}) translate(-32 -32)">
    <g stroke="#15171A" stroke-width="3.4" stroke-linecap="round">
      <path d="M12 8v14M22 8v8M32 8v11M42 8v8M52 8v14"/>
    </g>
    <path d="M45 33.5a13.5 13.5 0 1 0 0 15" fill="none" stroke="#15171A" stroke-width="7" stroke-linecap="round"/>
  </g>
</svg>`;

const jobs = [
  ['public/icons/icon-192.png', 192, mark(0, 14)],
  ['public/icons/icon-512.png', 512, mark(0, 14)],
  // Maskable and Apple icons are full-bleed; the system applies its own shape.
  ['public/icons/icon-maskable-512.png', 512, mark(0.14, 0)],
  ['public/icons/apple-touch-icon.png', 180, mark(0.06, 0)],
];

(async () => {
  const browser = await chromium.launch();
  for (const [file, size, svg] of jobs) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
    writeFileSync(file, await page.screenshot({ omitBackground: true }));
    await page.close();
  }
  await browser.close();
  console.log('icons written');
})();
