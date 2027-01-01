import { isTouch } from './touch';
/** 게임 화면의 논리 크기. 휴대폰이 세로 상태면(회전 잠금, 카톡 내부 브라우저 등) 화면 전체를 90도 돌려 항상 가로로 쓴다 */
export const view = { w: innerWidth, h: innerHeight, rot: false, playing: false };
export function updateView() {
  view.rot = isTouch && view.playing && innerHeight > innerWidth; view.w = view.rot ? innerHeight : innerWidth; view.h = view.rot ? innerWidth : innerHeight;
  const s = document.documentElement.style; s.setProperty('--W', view.w + 'px'); s.setProperty('--H', view.h + 'px'); document.body.classList.toggle('rot', view.rot);
}
/** 화면 좌표 사각형 -> 게임 화면 좌표 */
export function localRect(e: Element) { const r = e.getBoundingClientRect(); return view.rot ? { left: r.top, top: innerWidth - r.right, width: r.height, height: r.width } : { left: r.left, top: r.top, width: r.width, height: r.height }; }
