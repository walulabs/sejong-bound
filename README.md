# 세종행

가상의 '중앙금고'에서 현금을 싣고 서울 한남대로에서 세종까지 실제 도로 131.5km를 달리는 3D 웹 게임. 좀비와 감염 폭주족을 피해 금고를 지킨다.

이 게임은 허구이며, 등장하는 기관, 단체, 인물, 사건은 실제와 관련이 없다.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ (정적 파일, 아무 웹서버에나 배포 가능)
```

`?q=low|medium|high|ultra`로 그래픽 품질을, `?km=50`으로 연습 시작 지점을 지정할 수 있다.

초대 링크는 지금 열린 주소로 만들어진다. 다른 주소로 고정하려면 `VITE_SHARE_URL=https://... npm run build`.

`main`에 올리면 GitHub Actions가 GitHub Pages로 자동 배포한다: https://walulabs.github.io/sejong-bound/

## 구조

| 파일 | 역할 |
|---|---|
| `src/route.ts` | 경로·차로·터널·휴게소, 경로 좌표(s, l) 변환, 지면 높이 |
| `src/world.ts` `materials.ts` `trees.ts` | 200m 단위 스트리밍 월드, 셰이더, 수목 |
| `src/truck.ts` `vehicles.ts` | 트레일러 연결 차량 물리, 차량 모델 |
| `src/enemies.ts` `humans.ts` | 습격 디렉터와 AI, 인체 모델과 애니메이션 |
| `src/traffic.ts` `env.ts` `audio.ts` `hud.ts` | 교통, 시간·날씨, 합성 사운드, HUD |
| `src/config.ts` | 난이도 프리셋, 점수 배율, 그래픽 설정, 저장 |
| `src/entry.ts` `touch.ts` | 휴대폰 첫 화면, 터치 조작, 가로 고정 |
| `src/score.ts` | 실시간 점수와 콤보 |
| `src/invite.ts` | 친구 초대·도전장 링크. 서버 없이 주소의 `#해시`에 조건과 기록을 담는다 |
| `src/mirrors.ts` | 화면 고정 사이드미러·후방 거울 |

## 점검 도구 (개발 서버를 5199 포트로 띄운 상태)

`node tools/bot.mjs normal` 봇 완주 시뮬레이션, `node tools/ui.mjs` UI 흐름, `node tools/hitch.mjs 27 high` 프레임 시간, `node tools/shot.mjs` 장면 캡처, `node tools/mobile.mjs` 휴대폰 터치, `node tools/webkit.mjs` 사파리 엔진.

## 데이터 출처와 라이선스

전문은 [`public/THIRD_PARTY_LICENSES.txt`](public/THIRD_PARTY_LICENSES.txt)에 있고 게임 메뉴에서도 볼 수 있다. `public/data`는 OpenStreetMap에서 파생된 데이터베이스라 코드와 별개로 ODbL 1.0을 따른다.

- 경로: OSRM, 도로·터널·교량·건물: © OpenStreetMap contributors (ODbL 1.0)
- 고도: AWS Terrain Tiles (Mapzen / SRTM)
- 질감: Poly Haven (CC0), 수목: EZ-Tree (MIT)

`public/data`는 `tools/build_data.py`와 `tools/fetch_places.py`(행정구역 이름)로 만든 결과물이다. 원본 응답 파일은 저장소에 포함하지 않았다.
실측이 아닌 것: 건물 높이 일부(태그가 없으면 추정), OSM 건물이 비어 있는 시가지의 보충 아파트, "간이정비소" 3곳, 출발지와 도착지 건물(가상).
