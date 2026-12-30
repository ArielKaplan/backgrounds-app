// node stress.js NAME: every event to its end in several shapes, then long sessions with the real director. Runs in parallel.
const { chromium } = require('playwright'); const name = process.argv[2], url = 'file://' + encodeURI(require('path').join(__dirname, '..') + '/Wallpaper - ' + name + '/index.html');
const only = process.argv[3];
(async () => {
  const jobs = [['1512x982', '', 'ev'], ['2560x1080', '', 'ev'], ['900x1500', '', 'ev'], ['420x300', '', 'ev'], ['1280x800', 'messages=' + encodeURIComponent('Hé Zoë ♥|A considerably longer message that somebody typed without thinking of us|x|Ångström & Søn “ok”') + '&only&bright=0.5', 'ev'], ['1512x982', '', 'dir'], ['1280x800', 'events=busy', 'dir']];
  await Promise.all([0, 1, 2, 3].map(async w => { const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    for (let j = w; j < jobs.length; j += 4) { const [size, opt, kind] = jobs[j], [W0, H0] = size.split('x').map(Number), p = await b.newPage({ viewport: { width: W0, height: H0 } }), err = new Set(); p.on('pageerror', e => err.add('PAGE ' + e.message)); p.on('console', m => m.type() === 'error' && err.add(m.text()));
      await p.addInitScript(() => { window.requestAnimationFrame = () => 0; }); await p.goto(url + '#' + opt);
      const r = await p.evaluate(([kind, only, j]) => { const out = [], step = 1 / 30; director.cool = 1e9; let n = 0, tu = 0, worst = ['', 0];
        const st = () => { const a = performance.now(); update(step); const d = performance.now() - a; tu += d; n++; return d; };
        if (kind === 'ev') { for (let i = 0; i < 60; i++) st(); for (const e of Object.keys(director.run)) { if (only && e !== only) continue; for (let r = 0; r < (only ? 5 : j ? 1 : 2); r++) { director.name = e; director.cur = director.run[e](); director.cur.next(0); let i = 0, s = 0; while (director.cur && i++ < 30 * 90) { s += st(); if (i % 150 === 0) render(step); } if (s / i > worst[1]) worst = [e, s / i]; if (director.cur) { out.push(e + ' did not end'); director.cur = null; director.calm(); } if (i < 60) out.push(e + ' short ' + i); director.cool = 1e9; } } }
        else { director.cool = 0; const seen = {}; let last = '', c = 0; for (let i = 0; i < 30 * 60 * 9; i++) { st(); if (i % 1800 === 0) render(step); if (director.name && director.name !== last) { seen[director.name] = (seen[director.name] || 0) + 1; c++; } last = director.name; } out.push(c + ' events, ' + Object.keys(seen).length + ' kinds'); }
        return [out, (tu / n).toFixed(2) + ' ms/update, heaviest ' + worst[0] + ' ' + worst[1].toFixed(1)]; }, [kind, only, j]).catch(e => ['EVAL ' + e.message.split('\n')[0]]);
      console.log(size, kind, opt.slice(0, 20), JSON.stringify(r), [...err].slice(0, 6)); await p.close(); }
    await b.close(); }));
})();
