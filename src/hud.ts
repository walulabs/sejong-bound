import { REST, START, type Route } from './route';
import type { Truck } from './truck';
import type { Enemies } from './enemies';
import type { Traffic } from './traffic';
import { clamp, U } from './util';
import type { Score } from './score';
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
export const fmtTime = (t: number) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(Math.floor(t) % 60).padStart(2, '0')}`;
export class Hud {
  private el = { hud: $('#hud'), road: $('#road'), loc: $('#loc'), sv: $('#scv'), sd: $('#cd'), sw: $('#cw'), sr: $('#scr'), sp: $('#scp'), km: $('#km b'), eta: $('#eta'), bar: $('#bar i'), next: $('#nextp'), spd: $('#spd b'), lim: $('#lim'), tach: $('#tach i'), alarm: $('#alarm'), radio: $('#radio'), vig: $('#vig') }; private map = $<HTMLCanvasElement>('#map').getContext('2d')!; private n = 0; private avg = 20; private cache = new WeakMap<Element, string>();
  constructor(private R: Route) { }
  show(v: boolean) { this.el.hud.hidden = !v; }
  private set(e: HTMLElement, t: string) { if (this.cache.get(e) !== t) { this.cache.set(e, t); e.textContent = t; } }
  radio(m: string, k = 'info') { const p = document.createElement('p'); p.className = k; p.textContent = m; this.el.radio.append(p); while (this.el.radio.children.length > 3) this.el.radio.firstElementChild!.remove(); setTimeout(() => p.remove(), 5200); }
  clear() { this.el.radio.replaceChildren(); this.el.vig.style.opacity = '0'; }
  hurt(v: number) { this.el.vig.style.opacity = String(clamp(v, 0, .8)); setTimeout(() => this.el.vig.style.opacity = '0', 160); }
  private gauge(id: string, v: number, low: boolean) { const g = $(id); (g.querySelector('i') as HTMLElement).style.width = clamp(v, 0, 100) + '%'; this.set(g.querySelector('b')!, Math.ceil(v) + '%'); g.classList.toggle('low', low); }
  update(T: Truck, E: Enemies, tr: Traffic, time: number, hour: number, dt: number) {
    this.avg += (Math.max(8, Math.abs(T.v)) - this.avg) * Math.min(1, dt * .05); if (this.n++ % 4) return; const R = this.R, left = R.length - 70 - T.s, e = this.el; const hh = Math.floor(hour) % 24, mm = Math.floor(hour % 1 * 60); this.set(e.road, R.roadName(T.s)); this.set(e.loc, R.placeAt(T.s)); this.set(e.km, Math.max(0, left / 1000).toFixed(1)); this.set(e.eta, `남은 시간 약 ${Math.ceil(left / this.avg / 60)}분 · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`); e.bar.style.width = Math.max(0, T.s - START) / (R.length - START) * 100 + '%'; const r = REST.find(q => q.s > T.s - 60); this.set(e.next, r ? `${r.name} ${Math.max(0, (r.s - T.s) / 1000).toFixed(1)}km (정비)` : '마지막 구간입니다'); this.set(e.spd, String(Math.round(Math.abs(T.v) * 3.6))); this.set(e.lim, String(R.speedAt(T.s))); e.tach.style.width = T.rpm / 2300 * 100 + '%';
    this.gauge('#gv', T.vault, T.vault < 35); this.gauge('#gh', T.hp, T.hp < 35); this.gauge('#gt', T.temp * 100, T.hot || T.temp > .8); const tag = (k: string, on: boolean, t?: string) => { const q = $(`#tags [data-k=${k}]`); q.classList.toggle('on', on); if (t) this.set(q, t); }; tag('gear', false, T.v < -.1 ? 'R' : T.v < .3 ? 'N' : 'D' + (T.gear + 1)); tag('cc', !!T.cruise, T.cruise ? `크루즈 ${Math.round(T.cruise * 3.6)}` : '크루즈'); tag('la', T.laneAssist); tag('bo', T.boost, T.hot ? '엔진 과열' : T.nitro > 0 ? `부스트 ${Math.ceil(T.nitro)}` : '리미터 해제');
    const c = E.clings.length; e.alarm.hidden = !c; if (c) { const key = `${c}`; if (this.cache.get(e.alarm) !== key) { this.cache.set(e.alarm, key); e.alarm.innerHTML = `금고 공격 중 ${c}명<small>급제동, 지그재그, 가드레일 긁기로 떨쳐내세요</small>`; } } this.mini(T, E, tr); void time;
  }
  private shown = 0;
  status(s: Score, km: number, level: string, weather: string, rival: { name: string; score: number } | null, ranked: boolean) {
    const v = s.live(km), e = this.el; this.shown = Math.abs(v - this.shown) < 30 || v < this.shown ? v : this.shown + (v - this.shown) * .18; this.set(e.sv, Math.round(this.shown).toLocaleString()); this.set(e.sd, level); this.set(e.sw, weather); this.set(e.sr, !ranked ? '구간 연습' : rival ? (v > rival.score ? `${rival.name} 추월!` : `${rival.name}까지 ${(rival.score - v).toLocaleString()}점`) : ''); this.set(e.sp, s.lastT > 0 ? s.last : s.combo > 1 ? `콤보 ×${s.combo}` : '');
  }
  /** 티맵처럼 진행 방향이 위인 지도: 건물, 도로, 경로, 다음 안내, 현재 주소 */
  private mini(T: Truck, E: Enemies, tr: Traffic) {
    const c = this.map, R = this.R, W = 440, CY = W * .7, k = .95, cs = Math.cos(-T.yaw), sn = Math.sin(-T.yaw), X = (x: number, z: number) => W / 2 + ((x - T.x) * cs - (z - T.z) * sn) * k, Y = (x: number, z: number) => CY + ((x - T.x) * sn + (z - T.z) * cs) * k, dark = U.uNight.value > .5 || R.inTunnel(T.s), q = { x: 0, y: 0, z: 0, yaw: 0 };
    c.fillStyle = dark ? '#232a33' : '#e9ece4'; c.fillRect(0, 0, W, W); c.lineCap = c.lineJoin = 'round';
    if (!R.inTunnel(T.s)) { c.fillStyle = dark ? '#36404c' : '#d3d7cf'; c.strokeStyle = dark ? '#47525f' : '#bfc4ba'; c.lineWidth = 1; for (let id = Math.floor(T.s / 200) - 1; id <= Math.floor(T.s / 200) + 2; id++) for (const b of R.buildingsIn(id)) { const p = b[4], x = X(p[0], p[1]), y = Y(p[0], p[1]); if (x < -60 || x > W + 60 || y < -60 || y > W + 60) continue; c.beginPath(); c.moveTo(x, y); for (let i = 2; i < p.length; i += 2) c.lineTo(X(p[i], p[i + 1]), Y(p[i], p[i + 1])); c.closePath(); c.fill(); c.stroke(); } }
    const a = Math.max(0, T.s - 160), z = Math.min(R.length, T.s + 380), line = (off: number, w: number, col: string, from = a) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let s = from, f = true; s <= z; s += 10, f = false) { R.pos(s, off, q); f ? c.moveTo(X(q.x, q.z), Y(q.x, q.z)) : c.lineTo(X(q.x, q.z), Y(q.x, q.z)); } c.stroke(); }, hw = R.at(T.s).hw, op = -(2 * hw + R.med(T.s)), rw = hw * 2 * k;
    line(op, rw + 7, dark ? '#4c5866' : '#b9beb4'); line(0, rw + 7, dark ? '#4c5866' : '#b9beb4'); line(op, rw + 2, dark ? '#5d6a79' : '#ffffff'); line(0, rw + 2, dark ? '#5d6a79' : '#ffffff'); line(0, Math.min(rw, 13), '#2f7df6', Math.max(a, T.s));
    const dot = (s: number, l: number, r: number, col: string) => { R.pos(s, l, q); c.fillStyle = col; c.beginPath(); c.arc(X(q.x, q.z), Y(q.x, q.z), r, 0, 7); c.fill(); }; for (const v of tr.cars) if (v.s > a && v.s < z) dot(v.s, v.l, v.hostile ? 9 : v.type === 'wreck' ? 7 : 4, v.hostile ? '#e5311d' : v.type === 'wreck' ? '#f08a1c' : dark ? '#c3ccd4' : '#7f8a92'); for (const f of E.feet) if (!f.dead && f.s > a && f.s < z) dot(f.s, f.l, 4.5, '#e5311d'); for (const i of E.items) if (i.s > a && i.s < z) dot(i.s, i.l, 7, { repair: '#18a957', vault: '#e59a00', nitro: '#1684e0', points: '#d63ba0' }[i.kind]);
    c.save(); c.translate(W / 2, CY); c.fillStyle = 'rgba(47,125,246,.22)'; c.beginPath(); c.arc(0, 0, 34, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 21, 0, 7); c.fill(); c.fillStyle = '#2f7df6'; c.beginPath(); c.moveTo(0, -15); c.lineTo(11, 11); c.lineTo(0, 5); c.lineTo(-11, 11); c.closePath(); c.fill(); c.restore();
    // 다음 안내
    const g = R.nextGuide(T.s), d = g.s - T.s, font = '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif'; c.fillStyle = '#0b5b3a'; c.fillRect(0, 0, W, 84); c.strokeStyle = '#fff'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); const s1 = g.dir === 'left' ? -1 : 1; if (g.dir === 'straight') { c.moveTo(42, 64); c.lineTo(42, 22); c.moveTo(28, 36); c.lineTo(42, 20); c.lineTo(56, 36); } else if (g.dir === 'goal') { c.moveTo(30, 66); c.lineTo(30, 18); c.lineTo(58, 30); c.lineTo(30, 42); } else { c.moveTo(42 - 14 * s1, 66); c.lineTo(42 - 14 * s1, 36); c.lineTo(42 + 16 * s1, 36); c.moveTo(42 + 4 * s1, 22); c.lineTo(42 + 18 * s1, 36); c.lineTo(42 + 4 * s1, 50); } c.stroke();
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `800 34px ${font}`; c.fillText(d >= 1000 ? `${(d / 1000).toFixed(1)}km` : `${Math.max(0, Math.round(d / 10) * 10)}m`, 82, 28); c.font = `700 26px ${font}`; c.fillText(g.text, 82, 62, W - 96);
    // 현재 위치
    c.fillStyle = dark ? 'rgba(14,18,22,.92)' : 'rgba(255,255,255,.94)'; c.fillRect(0, W - 58, W, 58); c.fillStyle = '#e5311d'; c.beginPath(); c.arc(28, W - 34, 9, 0, 7); c.fill(); c.beginPath(); c.moveTo(20, W - 30); c.lineTo(28, W - 14); c.lineTo(36, W - 30); c.fill(); c.fillStyle = dark ? '#f2f5f7' : '#16201b'; c.font = `700 27px ${font}`; c.fillText(R.placeAt(T.s), 50, W - 28, W - 62);
  }
}
