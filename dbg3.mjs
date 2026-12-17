import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(process.env.URL || 'http://127.0.0.1:3099/index.html');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.getByTestId('btn-start-game').tap();
await page.waitForSelector('[data-testid="classroom-screen"]');
console.log(JSON.stringify(await page.evaluate(() => {
  const st = document.querySelector('.app-stage');
  const cs = document.querySelector('.class-screen');
  const out = { stage: { sh: st.scrollHeight, ch: st.clientHeight }, cls: { sh: cs.scrollHeight, ch: cs.clientHeight }, kids: [] };
  for (const k of cs.children) {
    const r = k.getBoundingClientRect();
    out.kids.push(`${k.className.toString().slice(0, 40)} y=${r.y.toFixed(0)} b=${r.bottom.toFixed(0)} h=${r.height.toFixed(0)}`);
  }
  // deepest overflowing elements
  const all = [...cs.querySelectorAll('*')];
  out.deep = all.map(e => ({ c: e.className.toString().slice(0, 36), b: e.getBoundingClientRect().bottom }))
    .filter(o => o.b > 846).slice(0, 12);
  return out;
}), null, 1));
await b.close();
