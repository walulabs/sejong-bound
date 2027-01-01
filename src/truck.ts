import * as THREE from 'three';
import type { Route } from './route';
import { LANE } from './route';
import { angDiff, clamp, damp, lerp } from './util';
import { makeTruck, type TruckModel } from './vehicles';
export interface Input { throttle: number; brake: number; steer: number; boost: boolean; horn: boolean }
export const WB = 3.8, FRONT = 5.3, KING = 0.1, TL = 8.5, TAIL = 12, HALF = 1.27;
const GEARS = [11, 7.6, 5.4, 3.9, 2.85, 2.1, 1.55, 1.18, 0.9, 0.72];
export class Truck {
  m: TruckModel; x = 0; z = 0; y = 0; yaw = 0; tyaw = 0; v = 0; steer = 0; s = 0; l = 0; hp = 100; vault = 100; odo = 0; temp = 0; hot = false; gear = 0; rpm = 600; shift = 0; lat = 0; lon = 0; boost = false; cruise = 0; laneAssist = true; scrape = 0; scrapeSide = 0; assistLane = -1; fire = 0; nitro = 0;
  private roll = 0; private rollV = 0; private pitch = 0; private bump = 0; private prevSteer = 0; private spin = 0; private reverse = false; private mercy = 0;
  constructor(public R: Route) { this.m = makeTruck(); }
  /** 원인별 누적 피해 (밸런스 측정용) */
  dmg: Record<string, number> = {};
  hurt(src: string, v: number) { v *= .3; if (v > 1) { if (this.mercy > 0) v *= .3; this.mercy = 1.3; } this.hp -= v; this.dmg[src] = (this.dmg[src] ?? 0) + v; }
  reset(s: number) { const R = this.R, l = R.laneL(s, Math.min(1, R.lanesAt(s) - 1)), p = R.pos(s, l); this.x = p.x; this.z = p.z; this.y = p.y; this.yaw = this.tyaw = p.yaw; this.v = 0; this.steer = 0; this.s = s; this.l = l; this.cruise = 0; this.lat = this.lon = 0; this.assistLane = -1; }
  /** 충돌 판정용 (s,l) 점들. part 0 트랙터, 1 트레일러 */
  points: { s: number; l: number; part: number }[] = [];
  private refreshPoints() {
    const r = this.R.at(this.s), a = angDiff(this.yaw, r.yaw), b = angDiff(this.tyaw, r.yaw), P = this.points; P.length = 0; const k = 1 / Math.max(.3, 1 - this.l * this.R.curvAt(this.s));
    for (const d of [4.2, 2.2, .2]) P.push({ s: this.s + Math.cos(a) * d * k, l: this.l + Math.sin(a) * d, part: 0 }); for (const d of [0, -2.4, -4.8, -7.2, -9.4, -11]) P.push({ s: this.s + Math.cos(b) * d * k, l: this.l + Math.sin(b) * d, part: 1 });
    // 커브에서 뒤쪽 점은 도로 곡률만큼 보정
    const c = this.R.curvAt(this.s - 5); for (const p of P) { const d = p.s - this.s; p.l -= .5 * c * d * d * 1; }
  }
  update(dt: number, inp: Input, wet: number, events: { scrape(v: number): void; gear(): void }) {
    this.mercy -= dt; const R = this.R, M = 26000, g = 9.81, rd = R.at(this.s); let thr = inp.throttle, brk = inp.brake;
    if (brk > .1 || inp.throttle > .2 && this.cruise && this.v > this.cruise + 1) { if (brk > .1) this.cruise = 0; }
    if (this.cruise && !thr && !brk) { const e = this.cruise - this.v; thr = clamp(e * .7 + .25, 0, 1); brk = e < -2 ? clamp(-e * .06, 0, .3) : 0; }
    this.nitro = Math.max(0, this.nitro - dt); this.boost = (inp.boost && !this.hot || this.nitro > 0) && thr > .2; this.temp = clamp(this.temp + dt * (this.nitro > 0 ? -.05 : this.boost ? .027 : -.028), 0, 1); if (this.temp >= 1) this.hot = true; if (this.hot && this.temp < .45) this.hot = false;
    const lim = (this.nitro > 0 ? 145 : this.boost ? 130 : 90) / 3.6, pow = 400e3 * (this.nitro > 0 ? 2.6 : this.boost ? 1.8 : 1) * (this.hot ? .55 : 1) * lerp(.55, 1, this.hp / 100); this.shift = Math.max(0, this.shift - dt);
    if (this.v < .4 && brk > .5 && !thr) this.reverse = true; if (thr > .1 || this.v > .5) this.reverse = false;
    let F = 0; if (this.reverse) F = this.v > -3.5 ? -45e3 : 0; else if (this.v < lim) F = Math.min(56e3, pow / Math.max(2, Math.abs(this.v))) * thr * (this.shift > 0 ? .25 : 1) * clamp((lim - this.v) * .8, 0, 1);
    if (this.v > lim + .3) F -= M * .35; if (!thr && !this.reverse && this.v > 1) F -= M * .16;
    const drag = 3.7 * this.v * Math.abs(this.v) + Math.sign(this.v) * .006 * M * g * (Math.abs(this.v) > .1 ? 1 : 0); const br = this.reverse ? 0 : brk * (6.4 - 1.9 * wet) * M; const v0 = this.v;
    this.v += (F - drag - M * g * rd.grade) / M * dt; if (br) this.v = this.v > 0 ? Math.max(0, this.v - br / M * dt) : Math.min(0, this.v + br / M * dt); if (!thr && !this.reverse && Math.abs(this.v) < .25) this.v = 0;
    if (!this.reverse && this.v < 0) this.v = Math.min(0, this.v + 6 * dt);
    this.lon = damp(this.lon, (this.v - v0) / dt, 9, dt);
    // 변속
    const wr = Math.abs(this.v) / .52 * 9.549 * 2.9, want = wr * GEARS[this.gear]; if (!this.shift) { if (want > 1750 && this.gear < 9) { this.gear++; this.shift = .45; events.gear(); } else if (want < 950 && this.gear > 0) { this.gear--; this.shift = .3; } } this.rpm = damp(this.rpm, this.shift > .1 ? 1000 : clamp(Math.max(600 + thr * 500 * (this.v < 2 ? 1 : 0), wr * GEARS[this.gear]), 600, 2300), 8, dt);
    // 조향
    const sp = Math.max(1, Math.abs(this.v)), aMax = 3.9 - 1.3 * wet, dMax = Math.min(.66, Math.atan(WB * aMax / (sp * sp))); let tgt = inp.steer * dMax; const kap = R.curvAt(this.s + 3 + this.v * .25);
    if (this.laneAssist && Math.abs(inp.steer) < .05 && this.v > 3) { const n = R.lanesAt(this.s + 20); if (this.assistLane < 0) this.assistLane = Math.round((this.l + rd.hw) / LANE - .5 + clamp(angDiff(this.yaw, rd.yaw) * 7, -.6, .6)); this.assistLane = clamp(this.assistLane, 0, n - 1); const e = this.l - R.laneL(this.s, this.assistLane, rd.hw); const psi = angDiff(this.yaw, rd.yaw), pd = clamp(-e * .055, -.075, .075); tgt = clamp(Math.atan(WB * kap / (1 - this.l * kap)) + .95 * (pd - psi), -dMax * 1.5, dMax * 1.5); } else { this.assistLane = -1; if (Math.abs(inp.steer) < .05 && Math.abs(kap) < .004) tgt = Math.atan(WB * kap) * .7; }
    const rate = lerp(1.3, .35, clamp(sp / 25, 0, 1)); this.steer += clamp(tgt - this.steer, -rate * dt, rate * dt);
    let yr = this.v * Math.tan(this.steer) / WB; const am = 4.6 - 1.4 * wet; if (Math.abs(yr * this.v) > am) yr = Math.sign(yr) * am / Math.abs(this.v); this.lat = damp(this.lat, yr * this.v - (this.laneAssist && !inp.steer ? 0 : 0), 8, dt);
    this.yaw += yr * dt; this.x += Math.sin(this.yaw) * this.v * dt; this.z -= Math.cos(this.yaw) * this.v * dt; this.tyaw += this.v / TL * Math.sin(angDiff(this.yaw, this.tyaw)) * dt; const j = angDiff(this.yaw, this.tyaw); if (Math.abs(j) > 1.35) this.tyaw = this.yaw - Math.sign(j) * 1.35;
    const q = R.project(this.x, this.z, this.s); this.odo += Math.abs(this.v) * dt; this.s = q.s; this.l = q.l; this.refreshPoints();
    // 가드레일/벽
    const hwy = R.highway(this.s) || R.inTunnel(this.s), lo = hwy ? -rd.hw - (R.inTunnel(this.s) ? .5 : R.med(this.s) / 2 - .45) : -(3 * rd.hw + R.med(this.s) + 4), hi = hwy ? rd.hw + R.shoulder(this.s) - .1 : rd.hw + 4.2; this.scrape = 0; this.scrapeSide = 0;
    const ends: [number, number][] = [[this.l + Math.sin(angDiff(this.yaw, rd.yaw)) * FRONT, 1], [this.l, .5], [this.points[this.points.length - 1].l, 0]]; for (const [l, w] of ends) { const over = l + HALF > hi ? l + HALF - hi : l - HALF < lo ? l - HALF - lo : 0; if (!over) continue; const r = R.at(this.s), vl = Math.abs(Math.sin(angDiff(this.yaw, r.yaw)) * this.v); this.x += r.hz * over * .9; this.z -= r.hx * over * .9; const psi = angDiff(this.yaw, r.yaw); if (w && Math.sign(psi) === Math.sign(over)) this.yaw -= psi * Math.min(1, w * (.3 + dt * 6)); if (!w) this.tyaw += Math.sign(over) * Math.min(.02, Math.abs(over) * .1); this.v *= 1 - Math.min(.3, dt * .35 + vl * .01); this.scrape = Math.max(this.scrape, .3 + vl * .35); this.scrapeSide = Math.sign(over); if (vl > 1.2) events.scrape(vl); }
    // 차체 거동
    const curb = !hwy && (this.l > rd.hw + .2); this.bump = damp(this.bump, curb ? 1 : 0, 4, dt); this.rollV += (-this.roll * 26 - this.rollV * 5 + this.lat * .55) * dt; this.roll += this.rollV * dt; this.pitch = damp(this.pitch, clamp(this.lon * .006, -.035, .02), 5, dt); this.spin += this.v / .52 * dt; this.prevSteer = this.steer;
    if (this.fire > 0) this.fire = Math.max(0, this.fire - dt);
  }
  /** 트레일러 로컬(x 오른쪽, y, z 뒤쪽) -> 월드 */
  trailerPoint(lx: number, ly: number, lz: number, o: { x: number; y: number; z: number }) { const c = Math.cos(this.tyaw), s = Math.sin(this.tyaw), kx = this.x - Math.sin(this.yaw) * -KING, kz = this.z + Math.cos(this.yaw) * -KING; o.x = kx + c * lx - s * lz; o.z = kz + s * lx + c * lz; o.y = this.y + ly + lz * -Math.sin(this.m.trailer.rotation.x); return o; }
  render(o: THREE.Vector3, t: number) {
    const R = this.R, m = this.m, h = (x: number, z: number) => R.project(x, z, this.s).y, sx = Math.sin(this.yaw), cz = -Math.cos(this.yaw), y0 = h(this.x, this.z), y1 = h(this.x + sx * WB, this.z + cz * WB), vib = Math.min(1, Math.abs(this.v) / 20), b = (Math.sin(t * 31) * .0016 + Math.sin(t * 17.3) * .003) * vib + Math.sin(t * 23) * .012 * this.bump * vib; this.y = y0;
    m.tractor.position.set(this.x - o.x, y0 - o.y + b, this.z - o.z); m.tractor.rotation.set(Math.atan2(y1 - y0, WB), -this.yaw, 0, 'YXZ'); m.cabBody.rotation.set(this.pitch * 1.3 + b * .4, 0, this.roll * .045); m.cabin.rotation.copy(m.cabBody.rotation);
    const kx = this.x + sx * KING, kz = this.z + cz * KING, tx = Math.sin(this.tyaw), tz = -Math.cos(this.tyaw), ay = h(kx - tx * TL, kz - tz * TL); m.trailer.position.set(kx - o.x, y0 - o.y + b * .6, kz - o.z); m.trailer.rotation.set(Math.atan2(y0 - ay, TL), -this.tyaw, this.roll * .055, 'YXZ');
    for (const w of m.spin) w.rotation.x = -this.spin; for (const w of m.frontWheels) w.rotation.y = -this.steer; m.wheelObj.rotation.z = -this.steer * 7;
  }
}
