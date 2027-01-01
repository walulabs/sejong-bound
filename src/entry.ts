import './style.css';
import { copyText, decodeInvite } from './invite';
/** 휴대폰·태블릿에서는 게임(약 12MB)을 받기 전에 PC로 안내한다 */
const touchOnly = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches, start = () => import('./main');
if (!touchOnly) void start();
else {
  const load = document.querySelector<HTMLElement>('#load')!, menu = document.querySelector<HTMLElement>('#menu')!, c = decodeInvite(location.hash); load.hidden = true; menu.className = 'mob';
  menu.innerHTML = `<img src="./og.jpg" alt="불타는 도로에서 감염자들에게 둘러싸인 현금수송 트럭" width="1200" height="630"><div class="pane"><p class="duel win" id="mc" hidden></p><h2>PC에서 열어주세요</h2><p class="lead">세종행은 키보드나 게임패드로 운전하는 게임이라 휴대폰에서는 할 수 없습니다. 링크를 나에게 보내두고 컴퓨터에서 이어가세요.</p><div class="row"><button class="go" id="ms">PC로 링크 보내기</button><button id="mk">링크 복사</button></div><p class="note" id="mn" role="status"></p><details><summary>게임패드를 연결했나요?</summary><p class="note">약 12MB를 내려받습니다. 기기에 따라 느리거나 실행되지 않을 수 있습니다.</p><button id="mg">그래도 열기</button></details></div>`;
  const $ = (s: string) => menu.querySelector<HTMLElement>(s)!, note = (t: string) => { $('#mn').textContent = t; }, copy = async () => note(await copyText(location.href) ? '복사했습니다. 카카오톡 "나와의 채팅"에 붙여넣으면 PC에서 열 수 있습니다.' : `복사가 막혀 있습니다. 이 주소를 PC에서 열어주세요: ${location.href}`);
  if (c) { $('#mc').hidden = false; $('#mc').textContent = c.result ? `${c.name}의 도전장: ${c.result.score.toLocaleString()}점을 넘어보세요` : `${c.name}의 초대가 왔습니다`; }
  $('#mk').onclick = () => { void copy(); }; $('#ms').onclick = async () => { if (!navigator.share) return copy(); try { await navigator.share({ title: '세종행', url: location.href }); } catch (e) { if ((e as Error).name !== 'AbortError') await copy(); } };
  $('#mg').onclick = () => { menu.replaceChildren(); menu.className = ''; load.hidden = false; void start(); };
}
