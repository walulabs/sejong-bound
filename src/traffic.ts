import * as THREE from 'three';
import { Route, LANE } from './route';
import { clamp, damp, uberMaterial } from './util';
import { CAR, carGeometry, type CarType } from './vehicles';
import type { Truck } from './truck';
export interface Car { type: CarType; s: number; l: number; lane: number; v: number; vt: number; dir: 1 | -1; yawOff: number; spin: number; vl: number; color: THREE.Color; crashed: number; hostile: boolean; hp: number; hit: number; burn: boolean; keep?: boolean; roll: number; near?: boolean }
const COL = [0xf2f2f0, 0xf2f2f0, 0x111315, 0x111315, 0x8d9297, 0x54585d, 0x1f3357, 0x6d1518, 0xc9cbcc, 0x2f3a33];
export class Traffic {
  group = new THREE.Group(); cars: Car[] = []; private mesh = {} as Record<CarType, THREE.InstancedMesh>; private cap = 60; density = 1;
  constructor(private R: Route) { const mat = uberMaterial({ envMapIntensity: 1.2 }); for (const t of Object.keys(CAR) as CarType[]) { const m = new THREE.InstancedMesh(carGeometry(t), mat, this.cap); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh[t] = m; this.group.add(m); } }
  make(type: CarType, s: number, lane: number, v: number, dir: 1 | -1 = 1): Car { const hw = this.R.at(s).hw, l = dir > 0 ? this.R.laneL(s, lane, hw) : -(2 * hw + this.R.med(s)) - this.R.laneL(s, lane, hw); const c: Car = { type, s, l, lane, v, vt: v, dir, yawOff: 0, spin: 0, vl: 0, color: new THREE.Color(type === 'bus' ? [0x2463b8, 0x2f8a3b, 0xc32a22][Math.floor(Math.random() * 3)] : COL[Math.floor(Math.random() * COL.length)]), crashed: 0, hostile: false, hp: 1, hit: 0, burn: false, roll: 0 }; this.cars.push(c); return c; }
  reset() { this.cars = []; }
  private spawn(T: Truck) {
    const R = this.R, D = this.density; if (D <= 0) return; const same = this.cars.filter(c => c.dir > 0 && !c.hostile && c.type !== 'wreck').length, opp = this.cars.filter(c => c.dir < 0).length, n = R.lanesAt(T.s);
    const pick = (): CarType => { const r = Math.random(); return r < .5 ? 'sedan' : r < .78 ? 'suv' : r < .93 ? 'van' : 'bus'; };
    if (same < Math.min(42, n * 5.5 * D)) { const back = T.v > 8 && Math.random() < .3, s = T.s + (back ? -130 - Math.random() * 60 : 380 + Math.random() * 600), lane = Math.floor(Math.random() * R.lanesAt(s)); if (s > 40 && s < R.length - 60 && !this.cars.some(c => c.dir > 0 && c.lane === lane && Math.abs(c.s - s) < 26)) { const lim = R.speedAt(s) / 3.6; const bus = s > 12600 && s < 94800 && lane === 0; this.make(bus ? 'bus' : pick(), s, lane, back ? Math.max(T.v + 5, lim) : lim * (.78 + Math.random() * .3) * (bus ? 1.05 : 1)); } }
    if (opp < Math.min(38, n * 5 * D)) { const s = T.s + 500 + Math.random() * 500, lane = Math.floor(Math.random() * R.lanesAt(s)); if (s < R.length - 20 && !R.inTunnel(s) && !this.cars.some(c => c.dir < 0 && c.lane === lane && Math.abs(c.s - s) < 24)) this.make(pick(), s, lane, R.speedAt(s) / 3.6 * (.85 + Math.random() * .3), -1); }
  }
  update(dt: number, T: Truck, horn: boolean, onHit: (c: Car, rel: number, part: number, side: number) => void, onNear: () => void) {
    const R = this.R; for (let k = 0; k < 2; k++) this.spawn(T); this.cars = this.cars.filter(c => c.keep || !(c.crashed > 14 && Math.abs(c.s - T.s) > 45) &&  (c.s > T.s - 260 && c.s < T.s + 1300 && c.s < R.length - 5 && c.s > 2)); const front = T.points[0], tail = T.points[T.points.length - 1];
    for (const c of this.cars) {
      const C = CAR[c.type], hw = R.at(c.s).hw; c.hit = Math.max(0, c.hit - dt);
      if (c.crashed > 0) { c.crashed += dt; c.v = Math.max(0, c.v - 7 * dt); c.yawOff += c.spin * dt; c.spin *= Math.exp(-2 * dt); c.l += c.vl * dt; c.vl *= Math.exp(-1.6 * dt); if (c.v > 1.5 && c.dir > 0) c.l += clamp(hw + 1.6 - c.l, -1, 1) * dt * 2.2; c.l = clamp(c.l, -3 * hw - 3, hw + R.shoulder(c.s) - 1); }
      else if (!c.hostile && c.type !== 'wreck') {
        // IDM 추종
        let gap = 1e9, lv = c.vt; if (c.dir > 0) { for (const o of this.cars) { if (o === c || o.dir !== c.dir && !o.crashed) continue; const d = o.s - c.s; if (d > 0 && d < 160 && Math.abs(o.l - c.l) < (C.w + CAR[o.type].w) / 2 + .2) { const q = d - (C.l + CAR[o.type].l) / 2; if (q < gap) { gap = q; lv = o.v; } } } const d = tail.s - 1 - c.s - C.l / 2; for (const p of T.points) if (Math.abs(p.l - c.l) < C.w / 2 + 1.5 && p.s > c.s) { const q = Math.min(p.s - 1 - c.s - C.l / 2, d > 0 ? d : 1e9); if (q < gap) { gap = q; lv = T.v; } } }
        const sS = 3 + Math.max(0, c.v * 1.2 + c.v * (c.v - lv) / 5), a = 1.8 * (1 - (c.v / Math.max(1, c.vt)) ** 4 - (gap < 900 ? (sS / Math.max(.6, gap)) ** 2 : 0)); c.v = Math.max(0, c.v + clamp(a, -8, 2) * dt);
        const n = R.lanesAt(c.s); if (c.lane >= n) c.lane = n - 1; const hk = horn && c.dir > 0 && c.s > front.s && c.s < front.s + 70 && Math.abs(c.l - T.l) < 2.2;
        if (c.dir > 0 && ((gap < 30 && c.v < c.vt * .85 && Math.random() < dt * .6) || (hk && Math.random() < dt * 3))) for (const d of Math.random() < .5 ? [1, -1] : [-1, 1]) { const nl = c.lane + d; if (nl < 0 || nl >= n) continue; const L = R.laneL(c.s, nl, hw); if (this.cars.some(o => o !== c && o.dir > 0 && Math.abs(o.s - c.s) < 13 && Math.abs(o.l - L) < 2.4) || T.points.some(p => Math.abs(p.s - c.s) < 12 && Math.abs(p.l - L) < 2.8)) continue; c.lane = nl; break; }
        const tl = c.dir > 0 ? R.laneL(c.s, c.lane, hw) : -(2 * hw + R.med(c.s)) - R.laneL(c.s, c.lane, hw); const nv = clamp((tl - c.l) * .9, -1.5, 1.5) * clamp(c.v / 6, 0, 1); c.vl = damp(c.vl, nv, 3, dt); c.l += c.vl * dt; c.yawOff = c.v > 2 ? Math.atan2(c.vl, c.v) : c.yawOff;
      }
      c.s += c.v * c.dir * dt;
      if (c.dir > 0 && !c.hostile && !c.near && c.type !== 'wreck' && T.v > 14 && T.v - c.v > 2.5 && c.s < front.s && c.s > front.s - 3) { c.near = true; if (!c.crashed && c.hit <= 0 && Math.abs(c.l - T.l) - C.w / 2 - 1.27 < 1.15) onNear(); }
      // 트럭과 충돌
      if (c.hit <= 0) for (const p of T.points) { const ds = c.s - p.s, dl = c.l - p.l, L = C.l / 2 + 1.15, W = C.w / 2 + 1.25; if (Math.abs(ds) < L && Math.abs(dl) < W) { const side = L - Math.abs(ds) > W - Math.abs(dl); const rel = Math.abs(T.v - c.v * c.dir); onHit(c, rel, p.part, side ? Math.sign(dl) || 1 : 0); if (side) c.l = p.l + Math.sign(dl || 1) * (W + .03); else c.s = p.s + Math.sign(ds) * (L + .05); break; } }
    }
    // 차끼리 간단 충돌 (사고차량)
    for (const a of this.cars) if (a.crashed && a.v > 3) for (const b of this.cars) if (b !== a && !b.crashed && b.type !== 'wreck' && Math.abs(a.s - b.s) < 4 && Math.abs(a.l - b.l) < 1.8) { b.crashed = .01; b.spin = (Math.random() - .5) * 2; }
  }
  render(o: THREE.Vector3) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), n = {} as Record<string, number>, q = { x: 0, y: 0, z: 0, yaw: 0 };
    for (const c of this.cars) { const k = n[c.type] ?? 0; if (k >= this.cap) continue; n[c.type] = k + 1; const r = this.R.pos(c.s, c.l, q); const g = this.R.at(c.s).grade; E.set(Math.atan(g) * c.dir, -(r.yaw + (c.dir < 0 ? Math.PI : 0) + c.yawOff), c.roll, 'YXZ'); M.compose(P.set(r.x - o.x, r.y - o.y, r.z - o.z), Q.setFromEuler(E), S); this.mesh[c.type].setMatrixAt(k, M); this.mesh[c.type].setColorAt(k, c.color); }
    for (const t of Object.keys(CAR) as CarType[]) { const m = this.mesh[t]; m.count = n[t] ?? 0; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }
}
