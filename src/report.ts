import { copyText } from './invite';
let shown = false;
/** 휴대폰에서는 개발자 도구를 볼 수 없으므로, 치명적 오류를 화면에 띄우고 복사할 수 있게 한다 */
export function report(where: string, e: unknown) {
  if (shown) return; shown = true; const t = `[세종행] ${where}: ${e instanceof Error ? `${e.message}\n${e.stack?.split('\n').slice(0, 3).join('\n')}` : String(e).slice(0, 600)}\n${navigator.userAgent}\n${innerWidth}x${innerHeight} @${devicePixelRatio}`;
  const d = document.createElement('div'), p = document.createElement('pre'), b = document.createElement('button'), x = document.createElement('button'); d.id = 'err'; p.textContent = t; b.textContent = '오류 내용 복사'; x.textContent = '닫기'; b.onclick = async () => { b.textContent = await copyText(t) ? '복사했습니다' : '길게 눌러 복사해 주세요'; }; x.onclick = () => d.remove(); d.append(p, b, x); document.body.append(d);
}
