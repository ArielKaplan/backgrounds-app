// node shot.js NAME out.png [cols] ev:time ev:time ... : contact sheet; "-" = no event; opts via OPT, size via SIZE=1512x982
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [name, out, colsS, ...shots] = process.argv.slice(2), cols = +colsS, [w, h] = (process.env.SIZE || '1200x780').split('x').map(Number), N = 4;
  const imgs = []; const groups = Array.from({ length: N }, (_, i) => shots.map((s, k) => [s, k]).filter(([, k]) => k % N === i));
  await Promise.all(groups.map(async g => { if (!g.length) return; const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    for (const [s, k] of g) { const [ev, t] = s.split(':'), p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => console.log(s, 'ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log(s, m.text()));
      await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
      await p.goto('file://' + encodeURI(require('path').join(__dirname, '..') + '/Wallpaper - ' + name + '/index.html') + '#' + (process.env.OPT || ''));
      const r = await p.evaluate(([ev, t]) => { director.cool = 1e9; for (let i = 0; i < 150; i++) update(1 / 30); if (ev !== '-') { director.name = ev; director.cur = director.run[ev](); director.cur.next(0); } for (let i = 0; i < t * 30; i++) update(1 / 30); const a = performance.now(); render(1 / 30); return director.name || (ev !== '-' ? 'ENDED' : ''); }, [ev, +t]).catch(e => console.log(s, 'EVAL', e.message.split('\n')[0]));
      if (r === 'ENDED') console.log(s, 'already ended'); imgs[k] = (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64'); await p.close(); }
    await b.close(); }));
  const b = await chromium.launch(), cw = Math.floor(1800 / cols), p = await b.newPage({ viewport: { width: 1800, height: 100 } });
  await p.setContent('<body style="margin:0;background:#333;display:flex;flex-wrap:wrap;gap:0">' + imgs.map((d, i) => `<div style="position:relative;width:${cw}px"><img style="width:${cw}px;display:block" src="data:image/jpeg;base64,${d}"><b style="position:absolute;left:4px;top:2px;color:#ff0;font:13px sans-serif">${shots[i]}</b></div>`).join(''));
  await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 85 }); await b.close();
})();
