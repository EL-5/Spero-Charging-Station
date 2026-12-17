// Walk SPERO Control v2: every destination, every tab, as every role.
//   node adm2-check.js                                  -> spero-control.html, all roles
//   node adm2-check.js out-x.html operations today,money -> that build, that role, those dests
const {chromium} = require('playwright');
const path = require('path');

const ROLES = ['operations', 'technician', 'operator', 'finance', 'host', 'owner'];

(async () => {
  const file = process.argv[2] || 'spero-control.html';
  const onlyRole = process.argv[3] ? process.argv[3].split(',') : ROLES;
  const onlyDest = process.argv[4] ? process.argv[4].split(',') : null;
  const abs = path.isAbsolute(file) ? file : path.join('/home/claude/spero2/', file);

  const b = await chromium.launch({executablePath: '/opt/pw-browsers/chromium'});
  const p = await b.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 2});
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });

  await p.goto('file://' + abs, {waitUntil: 'domcontentloaded'});
  await p.waitForTimeout(1500);

  for (const r of onlyRole) {
    const i = await p.evaluate(rr => TEAM.findIndex(t => t.role === rr), r);
    if (i < 0) { console.log('no such role', r); continue; }
    await p.evaluate(n => beSomeoneElse(n), i);
    await p.waitForTimeout(350);
    const rail = await p.$$eval('#rail .rnav button', e => e.map(x => x.dataset.scr));
    console.log(`\n${r.padEnd(11)} rail(${rail.length}): ${rail.join(' ')}`);

    for (const k of (onlyDest || rail)) {
      if (!rail.includes(k)) continue;
      await p.evaluate(kk => go(kk), k);
      await p.waitForTimeout(260);
      const tabs = await p.$$eval('#view [data-tab]', e => e.map(x => x.dataset.tab));
      const list = tabs.length ? tabs : [null];
      for (const t of list) {
        if (t) { await p.evaluate(tt => { const el = document.querySelector(`#view [data-tab="${tt}"]`); if (el) el.click(); }, t); await p.waitForTimeout(240); }
        const h = await p.evaluate(() => Math.max(document.documentElement.scrollHeight,
          document.getElementById('view').scrollHeight + 120));
        await p.setViewportSize({width: 1440, height: Math.min(Math.max(h, 900), 5000)});
        await p.waitForTimeout(200);
        await p.screenshot({path: `/home/claude/spero2/shots2/${r}-${k}${t ? '-' + t : ''}.png`});
        await p.setViewportSize({width: 1440, height: 900});
        await p.waitForTimeout(140);
        const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 1) console.log('  H-OVERFLOW', k, t || '', over + 'px');
        // a destination that renders nothing is a dead screen
        const empty = await p.evaluate(() => document.getElementById('view').textContent.trim().length < 40);
        if (empty) console.log('  EMPTY', k, t || '');
      }
    }
  }
  console.log('\nERRORS:', errs.length ? errs.join(' | ') : 'none');
  await b.close();
})();
