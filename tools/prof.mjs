// CPU 프로파일: node tools/prof.mjs <km>
import { chromium } from 'playwright'; import os from 'node:os'; import fs from 'node:fs';
const km = +(process.argv[2] || 30), cached = os.homedir() + '/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const b = await chromium.launch({ headless: true, executablePath: fs.existsSync(cached) ? cached : undefined, args: ['--use-angle=metal', '--enable-gpu'] }), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.goto('http://localhost:5199/?auto&q=high'); await p.waitForFunction(() => window.G, null, { timeout: 45000 });
await p.evaluate(async km => { await G.begin(null, km * 1000, false); G.truck.v = 24; G.auto(i => { i.throttle = 1; G.truck.hp = G.truck.vault = 100; }); }, km);
const c = await p.context().newCDPSession(p); await c.send('Profiler.enable'); await c.send('Profiler.start');
const frames = await p.evaluate(() => new Promise(r => { const t0 = performance.now(), d = []; let l = t0; const f = n => { d.push(Math.round(n - l)); l = n; n - t0 < 9000 ? requestAnimationFrame(f) : r({ n: d.length, slow: d.filter(x => x > 25).length, max: Math.max(...d) }); }; requestAnimationFrame(f); }));
const { profile } = await c.send('Profiler.stop'); const self = {}, dt = profile.timeDeltas, by = new Map(profile.nodes.map(n => [n.id, n])); profile.samples.forEach((s, i) => { const f = by.get(s).callFrame, k = (f.functionName || '(anon)') + ' ' + f.url.split('/').pop().split('?')[0]; self[k] = (self[k] || 0) + dt[i] / 1000; });
console.log(JSON.stringify(frames)); for (const [k, v] of Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(v.toFixed(0) + 'ms', k); await b.close();
