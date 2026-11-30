// অবস্থা-যাচাইয়ের পাতার ছবি (৩৯০ আর ১২৮০): আগে রিপোর মাথায় `python3 -m http.server 8765`, তারপর
// node tools/diag/shots.mjs <ছবির ফোল্ডার>  — শুরু, প্রশ্ন, ফল, ব্যাখ্যা; কনসোলের ভুল, পাশে গড়ানো, চাপার জিনিস গোনে।
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '/tmp/diag-shots', B = 'http://127.0.0.1:8765/plan/check/';
import fs from 'node:fs'; fs.mkdirSync(OUT, { recursive: true });
const br = await chromium.launch();
async function check(p, name) {
  const m = await p.evaluate(() => {
    const vis = [...document.querySelectorAll('a,button,select,input,summary,label')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && r.top < innerHeight && r.bottom > 0 && getComputedStyle(e).visibility !== 'hidden' && !(e.tagName === 'INPUT' && e.closest('label')); });
    return { over: document.documentElement.scrollWidth > innerWidth, taps: vis.length, small: vis.filter(e => e.getBoundingClientRect().height < 44 && e.tagName !== 'INPUT').map(e => e.textContent.trim().slice(0, 20)) };
  });
  console.log(name, JSON.stringify(m));
}
for (const W of [390, 1280]) {
  const p = await br.newPage({ viewport: { width: W, height: W === 390 ? 844 : 900 } });
  const errs = []; p.on('console', m => { if (m.type() === 'error' && !/qstat|404|Failed to load resource/.test(m.text())) errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(B + '?g=bcs'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/${W}-1-start.png`, fullPage: W === 390 }); await check(p, W + ' শুরু');
  await p.click('#go'); await p.waitForSelector('#o'); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/${W}-2-q.png` }); await check(p, W + ' প্রশ্ন');
  for (let i = 0; i < 15; i++) { // পালা করে ঠিক, ভুল, জানি না
    await p.waitForSelector('#o:not(.lock)');
    const k = i % 3 === 2 ? -1 : i % 3; await p.click(`#o button[data-k="${k}"]`); await p.waitForTimeout(420);
  }
  await p.waitForSelector('.res'); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/${W}-3-result.png`, fullPage: true }); await check(p, W + ' ফল');
  await p.click('summary'); await p.waitForSelector('.ex'); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/${W}-4-explain.png` });
  // মাঝপথে থামা: নতুন পরীক্ষা ৩টা উত্তর দিয়ে পাতা আবার খোলা
  await p.click('#ag'); await p.click('#go'); await p.waitForSelector('#o');
  for (let i = 0; i < 3; i++) { await p.waitForSelector('#o:not(.lock)'); await p.click('#o button[data-k="0"]'); await p.waitForTimeout(420); }
  await p.reload(); await p.waitForTimeout(300);
  const resume = await p.locator('#res').count(); console.log(W, 'মাঝপথ মনে আছে:', resume === 1);
  console.log(W, 'কনসোলের ভুল:', errs.length, errs.slice(0, 3));
  await p.close();
}
await br.close();
