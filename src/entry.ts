import './style.css';
import { copyText, decodeInvite } from './invite';
import { goLandscape, isTouch } from './touch';
import { updateView } from './view';
import { report } from './report';
addEventListener('error', e => { if (e.error) report('실행', e.error); }); addEventListener('unhandledrejection', e => report('비동기', e.reason)); updateView();
const start = () => import('./main');
if (!isTouch) void start();
else {
  // 휴대폰: 먼저 가벼운 첫 화면을 보여 주고, 눌렀을 때 전체화면·가로 고정 후 게임을 받는다
  document.body.classList.add('touch'); const load = document.querySelector<HTMLElement>('#load')!, menu = document.querySelector<HTMLElement>('#menu')!, c = decodeInvite(location.hash); load.hidden = true; menu.className = 'mob';
  menu.innerHTML = `<img src="./load-2.jpg" alt="불타는 도로에서 덮쳐오는 감염자들" width="1920" height="1080"><div class="pane"><h1>세종행</h1><p class="tag">멈추면 털린다</p><p class="duel win" id="mc" hidden></p><p class="lead">화면을 가로로 잡고 즐기는 게임입니다. 처음 한 번 약 12MB를 내려받으니 와이파이를 권합니다.</p><div class="row"><button class="go" id="mg">게임 시작</button><button id="ms">PC로 링크 보내기</button></div><p class="note" id="mn" role="status"></p></div>`;
  const $ = (s: string) => menu.querySelector<HTMLElement>(s)!, copy = async () => { $('#mn').textContent = await copyText(location.href) ? '링크를 복사했습니다. 카카오톡 "나와의 채팅"에 붙여넣으면 PC에서 열 수 있습니다.' : `이 주소를 PC에서 열어주세요: ${location.href}`; };
  if (c) { $('#mc').hidden = false; $('#mc').textContent = c.result ? `${c.name}의 도전장: ${c.result.score.toLocaleString()}점을 넘어보세요` : `${c.name}의 초대가 왔습니다`; }
  $('#ms').onclick = async () => { if (!navigator.share) return copy(); try { await navigator.share({ title: '세종행', url: location.href }); } catch (e) { if ((e as Error).name !== 'AbortError') await copy(); } };
  $('#mg').onclick = () => { void goLandscape(); menu.replaceChildren(); menu.className = ''; load.hidden = false; void start(); };
}
