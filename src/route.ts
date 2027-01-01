import { clamp, lerp, smooth } from './util';
interface Raw { ds: number; n: number; x: number[]; y: number[]; z: number[]; lanes: [number, number][]; speed: [number, number][]; tunnels: [number, number][]; bridges: [number, number][]; junctions: [number, string, string][]; tolls: [number, string][]; dem: { x0: number; z0: number; c: number; w: number; h: number } }
export type Building = [number, number, number, string, number[]];
export const LANE = 3.5;
/** 출발 지점(m). 데이터는 도심부터 있지만 게임은 남산터널을 지난 한남대로에서 시작한다 */
export const START = 3700;
export interface RP { x: number; y: number; z: number; hx: number; hz: number; yaw: number; hw: number; grade: number }
export interface Guide { s: number; dir: 'straight' | 'right' | 'left' | 'goal'; text: string }
export interface RestStop { s: number; name: string }
/** 부산방향(우측) 실제 휴게소·졸음쉼터 위치 (m) */
export const REST: RestStop[] = [[13300, '서울만남의광장휴게소'], [29600, '죽전 간이정비소'], [39900, '기흥휴게소'], [49450, '오산졸음쉼터'], [57200, '남사졸음쉼터'], [67000, '안성휴게소'], [78800, '입장졸음쉼터'], [85800, '망향휴게소'], [99900, '풍세졸음쉼터'], [115350, '정안 간이정비소'], [124500, '세종 진입 정비소']].map(([s, name]) => ({ s: s as number, name: name as string }));

export class Route {
  ds: number; n: number; x: Float64Array; y: Float64Array; z: Float64Array; hx: Float64Array; hz: Float64Array; yaw: Float64Array; curv: Float64Array; hw: Float64Array;
  length: number; raw: Raw; dem: Int16Array; buildings: Building[]; places: [number, string][]; guides: Guide[] = []; private bIdx = new Map<number, Building[]>();
  private hash = new Map<number, number[]>(); private tun: Uint8Array; private bri: Uint8Array;
  constructor(raw: Raw, dem: Int16Array, b: Building[], places: [number, string][]) { this.places = places;
    this.raw = raw; this.dem = dem; this.buildings = b; const n = this.n = raw.n; this.ds = raw.ds; this.length = (n - 1) * raw.ds;
    const f = (a: number[]) => Float64Array.from(a); this.x = f(raw.x); this.y = f(raw.y); this.z = f(raw.z);
    this.hx = new Float64Array(n); this.hz = new Float64Array(n); this.yaw = new Float64Array(n); this.curv = new Float64Array(n); this.hw = new Float64Array(n); this.tun = new Uint8Array(n); this.bri = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1), dx = this.x[c] - this.x[a], dz = this.z[c] - this.z[a], l = Math.hypot(dx, dz); this.hx[i] = dx / l; this.hz[i] = dz / l; this.yaw[i] = Math.atan2(dx, -dz); }
    for (let i = 1; i < n - 1; i++) { let d = this.yaw[i + 1] - this.yaw[i - 1]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.curv[i] = d / (2 * this.ds); }
    const L = new Float64Array(n); let k = 0; for (let i = 0; i < n; i++) { while (k + 1 < raw.lanes.length && raw.lanes[k + 1][0] <= i) k++; L[i] = raw.lanes[k][1]; }
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = -6; j <= 6; j++) { s += L[clamp(i + j, 0, n - 1)]; c++; } this.hw[i] = (s / c) * LANE / 2; }
    for (const [a, c] of raw.tunnels) this.tun.fill(1, a, c + 1); for (const [a, c] of raw.bridges) this.bri.fill(1, a, c + 1);
    for (let i = 0; i < n; i += 4) { const key = this.key(this.x[i], this.z[i]); (this.hash.get(key) ?? this.hash.set(key, []).get(key)!).push(i); }
    this.buildGuides(); for (const q of b) { const c = Math.floor(q[0] * this.ds / 200); (this.bIdx.get(c) ?? this.bIdx.set(c, []).get(c)!).push(q); }
  }
  /** 내비 안내 지점: 나들목·분기점·회전·도착 */
  private buildGuides() {
    const G: Guide[] = [{ s: 6250, dir: 'right', text: '경부고속도로 진입' }]; for (const [i, name] of this.raw.junctions) { const s = i * this.ds; if (/휴게소|쉼터/.test(name) || s < 7000) continue; const nm = name.replace(/\(.*\)/, ''), ic = /분기점|IC$/.test(nm) ? nm : nm + 'IC'; if (G.some(g => g.text.includes(ic) && Math.abs(g.s - s) < 2500)) continue; G.push(/천안분기점/.test(nm) ? { s, dir: 'right', text: '천안분기점 논산 방면' } : nm === '정안' ? { s, dir: 'right', text: '정안IC 세종 방면' } : { s, dir: 'straight', text: ic }); }
    for (let i = Math.round(131000 / this.ds); i < this.n - 8; i++) { const k = this.curv[i], a = Math.abs(k); if (a < 1 / 60) continue; let top = true; for (let j = i - 12; j <= i + 12; j++) if (Math.abs(this.curv[j] ?? 0) > a) top = false; if (!top) continue; const s = i * this.ds; G.push({ s, dir: k > 0 ? 'right' : 'left', text: `${this.roadName(Math.min(this.length, s + 60))} ${k > 0 ? '우회전' : '좌회전'}` }); }
    G.push({ s: this.length - 70, dir: 'goal', text: '세종 보관소 도착' }); this.guides = G.sort((a, b) => a.s - b.s);
  }
  nextGuide(s: number) { return this.guides.find(g => g.s > s) ?? this.guides[this.guides.length - 1]; }
  /** 현재 행정구역 */
  placeAt(s: number) { let v = this.places[0]?.[1] ?? ''; for (const p of this.places) { if (p[0] > s) break; v = p[1]; } return v; }
  static async load(progress: (p: number) => void) {
    const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} 로드 실패 (${r.status})`); return r; };
    let done = 0; const tick = <T>(v: T) => { progress(++done / 4); return v; };
    const [a, b, c, p] = await Promise.all([get('./data/route.json').then(r => r.json()).then(tick), get('./data/dem.json').then(r => r.json()).then((j: [string]) => Uint8Array.from(atob(j[0]), c => c.charCodeAt(0)).buffer).then(tick), get('./data/buildings.json').then(r => r.json()).then(tick), get('./data/places.json').then(r => r.json()).then(tick)]);
    return new Route(a, new Int16Array(b), c, p);
  }
  private key(x: number, z: number) { return Math.floor(x / 120) * 100003 + Math.floor(z / 120); }
  buildingsIn(chunk: number) { return this.bIdx.get(chunk) ?? []; }
  lanesAt(s: number) { return Math.max(2, Math.round(this.at(s).hw * 2 / LANE)); }
  laneL(s: number, lane: number, hw = this.at(s).hw) { return -hw + LANE * (lane + 0.5); }
  speedAt(s: number) { const i = s / this.ds, a = this.raw.speed; let v = a[0][1]; for (const q of a) { if (q[0] > i) break; v = q[1]; } let k = 0; for (let j = Math.max(0, Math.round(i) - 5); j <= Math.min(this.n - 1, Math.round(i) + 12); j++) k = Math.max(k, Math.abs(this.curv[j])); return k > .004 ? Math.min(v, Math.max(20, Math.floor(Math.sqrt(2.6 / k) * .36) * 10)) : v; }
  inTunnel(s: number) { return !!this.tun[clamp(Math.round(s / this.ds), 0, this.n - 1)]; }
  onBridge(s: number) { return !!this.bri[clamp(Math.round(s / this.ds), 0, this.n - 1)]; }
  highway(s: number) { return s > 6300 && s < 131000; }
  expressway(s: number) { return s > 6300 && s < 114600; }
  lit(s: number) { return s < 8500 || s > 130500 || (s > 20000 && s < 37000) || this.raw.junctions.some(j => Math.abs(j[0] * this.ds - s) < 500); }
  roadName(s: number) { const k = s / 1000; return k < 0.3 ? '소공로' : k < 0.8 ? '퇴계로' : k < 1.5 ? '삼일대로' : k < 3.2 ? '남산1호터널' : k < 5.8 ? '한남대로' : k < 94.9 ? '경부고속도로' : k < 114.2 ? '논산천안고속도로' : k < 131.5 ? '정안세종로' : k < 132.8 ? '미리내로' : k < 134.6 ? '한누리대로' : '도움8로'; }
  /** 휴게소 진입 확폭 비율 0~1 */
  rest(s: number) { for (const r of REST) { const d = Math.abs(s - r.s); if (d < 190) return 1 - smooth(110, 190, d); } return 0; }
  /** 오른쪽 길어깨 폭 */
  shoulder(s: number) { return this.inTunnel(s) ? 1 : this.highway(s) ? 3 + this.rest(s) * 9 : 0.5; }
  /** 중앙분리 간격 */
  med(s: number) { return this.highway(s) ? 3 : 0.5; }
  curvAt(s: number) { return this.curv[clamp(Math.round(s / this.ds), 0, this.n - 1)]; }
  at(s: number, o: RP = {} as RP): RP {
    const f = clamp(s / this.ds, 0, this.n - 1.001), i = Math.floor(f), t = f - i, j = i + 1;
    // 에르미트 보간: 10m 점 사이도 매끈하게
    const t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2, D = this.ds;
    o.x = a * this.x[i] + b * D * this.hx[i] + c * this.x[j] + d * D * this.hx[j]; o.z = a * this.z[i] + b * D * this.hz[i] + c * this.z[j] + d * D * this.hz[j];
    const gi = (this.y[j] - this.y[Math.max(0, i - 1)]) / (i ? 2 : 1), gj = (this.y[Math.min(this.n - 1, j + 1)] - this.y[i]) / 2;
    o.y = a * this.y[i] + b * gi + c * this.y[j] + d * gj;
    const hx = lerp(this.hx[i], this.hx[j], t), hz = lerp(this.hz[i], this.hz[j], t), l = Math.hypot(hx, hz); o.hx = hx / l; o.hz = hz / l; o.yaw = Math.atan2(o.hx, -o.hz);
    o.hw = lerp(this.hw[i], this.hw[j], t); o.grade = (this.y[j] - this.y[i]) / D; return o;
  }
  private _p = {} as RP;
  /** 경로 좌표(s, l) -> 월드. l은 진행방향 오른쪽이 + */
  pos(s: number, l: number, o = { x: 0, y: 0, z: 0, yaw: 0 }) { const p = this.at(s, this._p); o.x = p.x - p.hz * l; o.z = p.z + p.hx * l; o.y = p.y; o.yaw = p.yaw; return o; }
  /** 월드 -> (s, l). hint 근처만 탐색 */
  project(x: number, z: number, hint: number) {
    let best = 1e18, bi = 0; const c = Math.round(hint / this.ds);
    for (let i = Math.max(0, c - 8); i <= Math.min(this.n - 1, c + 8); i++) { const d = (x - this.x[i]) ** 2 + (z - this.z[i]) ** 2; if (d < best) { best = d; bi = i; } }
    let s = bi * this.ds; const p = this._p;
    for (let k = 0; k < 4; k++) { this.at(s, p); s = clamp(s + (x - p.x) * p.hx + (z - p.z) * p.hz, 0, this.length); }
    this.at(s, p); return { s, l: -(x - p.x) * p.hz + (z - p.z) * p.hx, y: p.y };
  }
  /** 전역 최근접 (약 120m 이내만) */
  near(x: number, z: number): { i: number; d: number } | null {
    let b = 1e9, bi = -1; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const l = this.hash.get(this.key(x + a * 120, z + c * 120)); if (l) for (const i of l) { const d = (x - this.x[i]) ** 2 + (z - this.z[i]) ** 2; if (d < b) { b = d; bi = i; } } }
    if (bi < 0) return null; const c = bi; for (let i = Math.max(0, c - 4); i <= Math.min(this.n - 1, c + 4); i++) { const d = (x - this.x[i]) ** 2 + (z - this.z[i]) ** 2; if (d < b) { b = d; bi = i; } }
    return { i: bi, d: Math.sqrt(b) };
  }
  demAt(x: number, z: number) {
    const D = this.raw.dem, u = clamp((x - D.x0) / D.c, 0, D.w - 1.01), v = clamp((z - D.z0) / D.c, 0, D.h - 1.01), i = u | 0, j = v | 0; let fu = u - i, fv = v - j; fu = fu * fu * (3 - 2 * fu) * 0.5 + fu * 0.5; fv = fv * fv * (3 - 2 * fv) * 0.5 + fv * 0.5;
    const k = j * D.w + i, a = this.dem; return lerp(lerp(a[k], a[k + 1], fu), lerp(a[k + D.w], a[k + D.w + 1], fu), fv) / 10;
  }
  /** 경로 좌표 기준 지면 높이 (도로면 옆 사면 포함) */
  ground(i: number, l: number, x: number, z: number, kind?: 'plain' | 'tunnel' | 'bridge') {
    const s = i * this.ds, y = this.y[i], base = this.demAt(x, z), hw = this.hw[i], R = hw + 4.5 + this.rest(s) * 46, Lf = hw * 3 + this.med(s) + 2.5, d = l > 0 ? l - R : -l - Lf;
    if (kind ? kind === 'tunnel' : this.tun[i]) return lerp(Math.max(base, y + 10.5), base, smooth(25, 75, d));
    if (kind ? kind === 'bridge' : this.bri[i]) return Math.min(base, lerp(y - 5, base, smooth(30, 75, d)));
    return d < 0 ? y - 0.06 : lerp(y - 0.06, base, smooth(this.highway(s) ? 1 : 12, 60, d));
  }
}
