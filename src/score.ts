import { clamp } from './util';
/** 달리는 동안 계속 쌓이는 점수. 좀비를 들이받는 것으로는 점수를 주지 않는다 */
export class Score {
  bonus = 0; combo = 0; comboT = 0; mult = 1; last = ''; lastT = 0;
  reset(bonus: number, mult: number) { this.bonus = bonus; this.mult = mult; this.combo = 0; this.comboT = 0; this.last = ''; this.lastT = 0; }
  /** 9초 안에 이어지면 콤보 배수(최대 5배) */
  add(n: number, label: string) { this.combo = Math.min(5, this.combo + 1); this.comboT = 9; const p = Math.round(n * this.combo * this.mult); this.bonus += p; this.last = `${label} +${p.toLocaleString()}${this.combo > 1 ? ` (콤보 ×${this.combo})` : ''}`; this.lastT = 3; return p; }
  tick(dt: number) { this.lastT -= dt; if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0; }
  live(km: number) { return Math.round(Math.max(0, km) * 3000 * this.mult + this.bonus); }
  arrival(km: number, vault: number, hp: number, par: number, time: number) { return Math.round(this.live(km) + this.mult * (vault * 5000 + hp * 1500 + clamp((par * 1.35 - time) / par, 0, .6) * 300000)); }
}
