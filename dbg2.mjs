import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(process.env.URL || 'http://127.0.0.1:3099/index.html');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.getByTestId('btn-start-game').tap();
await page.waitForSelector('[data-testid="classroom-screen"]');
const info = () => page.evaluate(() => {
  const el = document.querySelector('.class-screen');
  const cs = getComputedStyle(el);
  const st = document.querySelector('.app-stage');
  return {
    y: el.getBoundingClientRect().y,
    transform: cs.transform, marginTop: cs.marginTop, top: cs.top, position: cs.position,
    anim: cs.animationName, height: cs.height,
    stageScroll: st.scrollTop, stage: st.getBoundingClientRect().toJSON(), stageOverflow: getComputedStyle(st).overflow,
    anims: el.getAnimations().map(a => `${a.animationName} ${a.playState}`),
    overlay: document.querySelector('[data-testid="tutorial-layer"]')?.getBoundingClientRect().y,
    tutClass: el.className,
  };
});
console.log('WITH', JSON.stringify(await info()));
await page.getByTestId('btn-lookback').tap();
for (let i = 0; i < 6; i++) { const n = page.getByTestId('tutorial-next'); if (await n.isVisible()) await n.tap(); await page.waitForTimeout(100); }
const sk = page.getByTestId('tutorial-beat-skip'); if (await sk.isVisible().catch(() => false)) await sk.tap();
await page.waitForTimeout(400);
console.log('AFTER', JSON.stringify(await info()));
await b.close();
