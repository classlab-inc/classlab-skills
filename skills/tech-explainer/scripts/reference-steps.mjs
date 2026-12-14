// algomaster.io のアニメーションを 1 ステップずつ進め、字幕と画面を記録する（読むだけ）
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadPuppeteer, launchOptions } from './lib/browser.mjs';
const [url, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const CONTROLS = new Set(['Reset', 'Play', 'Pause', 'Previous step', 'Next step', 'Enter fullscreen', 'Add bookmark', 'Expand animation list']);
const puppeteer = await loadPuppeteer();
const browser = await puppeteer.launch(launchOptions({ headless: true, defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 1 } }));
const page = await browser.newPage();
await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 3000));
const labels = () => page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 0)
  .map(b => (b.getAttribute('aria-label') || b.innerText || '').trim()));
const all = await labels();
const start = all.indexOf('Add bookmark'), end = all.indexOf('Reset');
const scenarios = start >= 0 && end > start ? all.slice(start + 1, end).filter(l => l && !CONTROLS.has(l)) : [];
const click = label => page.evaluate(l => { const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || x.innerText || '').trim() === l); if (b) b.click(); return !!b; }, label);
const state = () => page.evaluate(() => {
  const t = (document.querySelector('main') || document.body).innerText;
  const lines = t.split('\n').map(s => s.trim()).filter(Boolean);
  const i = lines.findIndex(l => /^\d+ \/ \d+$/.test(l));
  return { counter: i >= 0 ? lines[i] : null, caption: i > 0 ? lines[i - 1] : null, text: t };
});
const out = { url, scenarios: [] };
for (const [si, sc] of (scenarios.length ? scenarios : [null]).entries()) {
  if (sc) { await click(sc); await new Promise(r => setTimeout(r, 800)); }
  await click('Reset'); await new Promise(r => setTimeout(r, 800));
  const steps = [];
  let s = await state();
  const total = s.counter ? +s.counter.split('/')[1] : 0;
  steps.push({ step: 0, caption: s.caption, text: s.text });
  await page.screenshot({ path: `${outDir}/s${si}-00.png` });
  for (let k = 1; k <= total; k++) {
    await click('Next step'); await new Promise(r => setTimeout(r, 1500));
    s = await state();
    steps.push({ step: k, counter: s.counter, caption: s.caption, text: s.text });
    await page.screenshot({ path: `${outDir}/s${si}-${String(k).padStart(2, '0')}.png` });
  }
  out.scenarios.push({ name: sc, total, steps });
}
writeFileSync(`${outDir}/steps.json`, JSON.stringify(out, null, 2));
console.log(url, 'scenarios:', out.scenarios.map(s => `${s.name}(${s.total})`).join(', '));
await browser.close();
