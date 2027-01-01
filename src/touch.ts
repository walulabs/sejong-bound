import type { Input } from './truck';
import { view } from './view';
/** 휴대폰·태블릿. S펜이 있는 갤럭시는 any-pointer: fine으로 잡히므로 기기 종류를 먼저 본다 */
const ua = navigator.userAgent, uad = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
export const isTouch = /Android|iPhone|iPad|iPod|Mobile|KAKAOTALK/i.test(ua) || !!uad?.mobile || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua)) || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);
/** 전체화면과 가로 고정. 지원하지 않는 브라우저(아이폰 등)에서는 조용히 넘어간다. 반드시 터치 직후에 호출 */
export async function goLandscape() { try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch { /* 미지원 */ } try { await (screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.('landscape'); } catch { /* 미지원 */ } }
export const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* 미지원 */ } };
export class TouchPad {
  auto = true; private steer = 0; private brake = false; private gas = false; private boost = false; private horn = false; private brakeFrom = 0; private speed = 0;
  constructor(on: { pause(): void; view(): void }) {
    const el = document.createElement('div'); el.id = 'touch'; el.innerHTML = '<div id="tsteer" role="slider" aria-label="조향"><span>밀어서 조향</span><i></i></div><button id="thorn">경적</button><button id="tboost">리미터<br>해제</button><button id="tgas">가속</button><button id="tbrake">제동</button><div id="ttop"><button id="tauto" class="on" aria-pressed="true">자동 가속</button><button id="tview">시점</button><button id="tpause">멈춤</button></div>';
    document.querySelector('#hud')!.append(el); const $ = (s: string) => el.querySelector<HTMLElement>(s)!, pad = $('#tsteer'), knob = pad.querySelector('i')!; el.addEventListener('contextmenu', e => e.preventDefault());
    let id = -1, x0 = 0; const move = (e: PointerEvent) => { if (e.pointerId !== id) return; const d = Math.max(-1, Math.min(1, ((view.rot ? e.clientY : e.clientX) - x0) / 64)); this.steer = Math.sign(d) * Math.pow(Math.abs(d), 1.35); knob.style.transform = `translateX(${d * 64}px)`; }, end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; this.steer = 0; knob.style.transform = ''; pad.classList.remove('on'); };
    pad.onpointerdown = e => { if (id >= 0) return; id = e.pointerId; x0 = view.rot ? e.clientY : e.clientX; try { pad.setPointerCapture(id); } catch { /* 합성 이벤트 */ } pad.classList.add('on'); }; pad.onpointermove = move; pad.onpointerup = pad.onpointercancel = end;
    const hold = (s: string, f: (v: boolean) => void) => { const b = $(s); b.onpointerdown = e => { try { b.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ } b.classList.add('on'); f(true); }; b.onpointerup = b.onpointercancel = () => { b.classList.remove('on'); f(false); }; };
    hold('#tbrake', v => { this.brake = v; this.brakeFrom = this.speed; }); hold('#tgas', v => { this.gas = v; }); hold('#tboost', v => { this.boost = v; }); hold('#thorn', v => { this.horn = v; });
    const mode = () => { $('#tauto').classList.toggle('on', this.auto); $('#tauto').setAttribute('aria-pressed', String(this.auto)); $('#tgas').hidden = this.auto; }; mode(); $('#tauto').onclick = () => { this.auto = !this.auto; mode(); }; $('#tview').onclick = on.view; $('#tpause').onclick = on.pause;
  }
  release() { this.steer = 0; this.brake = this.gas = this.boost = this.horn = false; document.querySelectorAll('#touch .on:not(#tauto)').forEach(e => e.classList.remove('on')); }
  /** safe: 앞 커브까지 고려한 안전 속도(m/s), hold: 휴게소에서 정차 중 */
  apply(i: Input, v: number, safe: number, hold: boolean) {
    this.speed = v; if (this.steer) i.steer = this.steer; i.boost ||= this.boost; i.horn ||= this.horn; if (this.gas) i.throttle = 1;
    // 달리다가 밟은 제동은 멈출 때까지만. 멈춘 뒤 다시 누르면 후진
    if (this.brake) { i.throttle = 0; i.brake = this.brakeFrom > 1 && v < .5 ? .4 : 1; return; }
    if (this.auto && !hold) { if (v > safe + 1) { i.throttle = 0; i.brake = Math.max(i.brake, Math.min(.7, (v - safe) * .12)); } else i.throttle = v > safe ? 0 : 1; } else if (this.auto && hold) i.brake = Math.max(i.brake, .4);
  }
}
