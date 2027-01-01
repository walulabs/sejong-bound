// 헤드리스 장면 점검: node tools/shot.mjs "이름|km|시각|날씨|시점(0-3)|시뮬초|추가JS" ...   (개발 서버 5199 필요)
import { chromium } from 'playwright';
import os from 'node:os'; import fs from 'node:fs';
const cached = os.homedir() + '/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const b = await chromium.launch({ headless: true, executablePath: fs.existsSync(cached) ? cached : undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let n = 0; fs.mkdirSync('.shots', { recursive: true });
p.on('console', m => { if (['error', 'warning'].includes(m.type()) && n++ < 12) console.log(`[${m.type()}]`, m.text().slice(0, 700)); }); p.on('pageerror', e => console.log('PAGEERR', e.stack?.slice(0, 600)));
await p.goto('http://localhost:5199/?auto&q=' + (process.env.Q || 'high')); await p.waitForFunction(() => window.G || /못했/.test(document.querySelector('#load p')?.textContent || ''), null, { timeout: 45000 });
if (!await p.evaluate(() => !!window.G)) { console.log(await p.textContent('#load p')); await b.close(); process.exit(1); }
for (const a of process.argv.slice(2)) {
  const [nm, km, h, w, c, ss, ev] = a.split('|');
  if (km) console.log(nm, JSON.stringify(await p.evaluate(async ([km, h, w, c, ss, ev]) => { const G = window.G; await G.begin(null, km * 1000, false); G.setHour(+h, w); G.setCam(+c); G.auto(i => { i.throttle = 1; }); if (+ss) { G.truck.v = Math.min(24, G.R.speedAt(km * 1000) / 3.6); G.sim(ss * 120); } if (ev) await eval(ev); return { s: G.truck.s | 0, l: +G.truck.l.toFixed(2), v: +(G.truck.v * 3.6).toFixed(1), hp: +G.truck.hp.toFixed(1), vault: +G.truck.vault.toFixed(1), state: G.state, feet: G.enemies.feet.length, clings: G.enemies.clings.length, gangs: G.enemies.gangs.length, cars: G.traffic.cars.length }; }, [+km, h, w, c, ss, ev])));
  await p.waitForTimeout(+(process.env.WAIT || 700)); await p.screenshot({ path: `.shots/${nm}.jpg`, type: 'jpeg', quality: 82 });
}
await b.close();
