// Render a Direction D build, walk screens in both themes, report errors.
//
//   node check.js                              -> spero-c.html, every screen
//   node check.js out-s1.html home,map         -> that build, those screens
//   node check.js out-s1.html home,map  mytag  -> shots named shots/<tag>-<theme>-<key>.png
//
// Pass your own build file when several agents work at once.
const {chromium} = require('playwright');
const path = require('path');

(async () => {
  const file = process.argv[2] || 'spero-c.html';
  const only = process.argv[3] ? process.argv[3].split(',') : null;
  const tag  = process.argv[4] || '';
  const abs  = path.isAbsolute(file) ? file : path.join('/home/claude/spero2/', file);

  const b = await chromium.launch({executablePath: '/opt/pw-browsers/chromium'});
  const p = await b.newPage({viewport: {width: 1500, height: 1150}, deviceScaleFactor: 2});
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });

  await p.goto('file://' + abs, {waitUntil: 'domcontentloaded'});
  await p.waitForTimeout(1800);

  for (const v of ['found', 'comp', 'proto', 'gal']) {
    const el = await p.$(`[data-view="${v}"]`);
    if (!el) { console.log(v, 'TAB MISSING'); continue; }
    await el.click(); await p.waitForTimeout(700);
    const h = await p.evaluate(id => { const n = document.getElementById(id); return n ? n.scrollHeight : -1; }, 'v-' + v);
    console.log(v, 'height', h);
  }

  await (await p.$('[data-view="proto"]')).click(); await p.waitForTimeout(500);
  const keys = await p.$$eval('#rail button[data-key]', e => e.map(x => x.dataset.key));
  console.log('screens:', keys.join(','));

  for (const theme of ['light', 'dark']) {
    const t = await p.$(`[data-app-theme="${theme}"]`);
    if (t) { await t.click(); await p.waitForTimeout(500); }
    for (const k of (only || keys)) {
      const btn = await p.$(`#rail button[data-key="${k}"]`);
      if (!btn) { console.log('missing screen', k); continue; }
      await btn.click(); await p.waitForTimeout(420);
      const dev = await p.$('.device');
      if (!dev) { console.log('no .device for', k); continue; }
      await dev.screenshot({path: `/home/claude/spero2/shots/${tag ? tag + '-' : ''}${theme[0]}-${k}.png`});
      // anything taller than the frame is a scroll, not an overflow — report real overflow only
      const over = await p.evaluate(() => {
        const s = document.querySelector('.screen');
        return s ? s.scrollWidth - s.clientWidth : 0;
      });
      if (over > 1) console.log('H-OVERFLOW', theme, k, over + 'px');
    }
  }
  console.log('ERRORS:', errs.length ? errs.join(' | ') : 'none');
  await b.close();
})();
