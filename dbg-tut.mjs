import { chromium } from 'playwright';
const url = process.env.URL || 'http://127.0.0.1:3099/index.html';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(url);
await page.evaluate(() => { localStorage.clear(); });
await page.reload();
await page.getByTestId('btn-start-game').tap();
await page.waitForSelector('[data-testid="classroom-screen"]');
const snap = () => page.evaluate(() => {
  const el = document.querySelector('[data-testid="btn-lookback"]');
  const r = el.getBoundingClientRect();
  const chain = [];
  let n = el;
  while (n && n !== document.documentElement) {
    const b = n.getBoundingClientRect();
    chain.push(`${n.tagName}.${n.className.toString().slice(0,30)} ${b.y.toFixed(1)} h${b.height.toFixed(1)}`);
    n = n.parentElement;
  }
  return { r: { x: r.x, y: r.y, w: r.width, h: r.height }, chain, body: getComputedStyle(document.body).height, html: document.documentElement.className, bcls: document.body.className, sh: document.documentElement.scrollHeight };
});
const a = await snap();
await page.getByTestId('btn-lookback').tap();
for (let i = 0; i < 6; i++) {
  const next = page.getByTestId('tutorial-next');
  if (await next.isVisible()) await next.tap();
  await page.waitForTimeout(120);
}
await page.waitForTimeout(300);
const beatSkip = page.getByTestId('tutorial-beat-skip');
if (await beatSkip.isVisible().catch(() => false)) await beatSkip.tap();
await page.waitForTimeout(250);
const c = await snap();
console.log(JSON.stringify({ a, c }, null, 1));
await b.close();
