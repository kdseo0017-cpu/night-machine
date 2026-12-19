# 구 저장소 건강 검진 — pocket-rim main `77409c6` (2026-12-19)

> 대상: 구판 콜로니 심 Pocket Rim(저장소 `pocket-rim`), main = `77409c6` (PR #69 머지 커밋, 부모 `0c7f38f`).
> 성격: **읽기와 실행만 한 분석**이다. 구 저장소에는 커밋·푸시·PR·이슈·댓글을 하나도 만들지 않았다. 고친 것은 없고, 발견만 기록했다.
> 줄 번호는 모두 `77409c6` 기준이다. "(해석)"이라고 쓴 것은 분석 세션이 내린 판단이다. 디렉터 결정이 필요한 것은 [`README.md`](README.md)의 "디렉터에게 물을 것"에 모았다.
> 시스템별 상세 근거는 [`evidence/`](evidence/)에 있다. 이식 판정은 [`EXTRACTION_MAP.md`](EXTRACTION_MAP.md)에 있다.

## 0. 결론 (요약)
- **전체 결론: 구판 코드는 건강하다(대부분 B, 일부 A).** 테스트 2,636개가 3회 연속 모두 통과했고, typecheck도 통과했다. 결정성 위반·`Math.random`·전역 가변 상태·sim→UI import는 0건이다.
- **PR #69(Antigravity 독립 검수 REV-07은 디렉터 지시로 생략, 세션 안 검수·CI는 거침)**에서 수정된 테스트 21개 + 헬퍼 1개 가운데 **약화 0, 의심 1(경미), 정상 21**이다. 테스트를 느슨하게 만들어 통과시킨 흔적은 없다.
- 다만 아래 다섯 가지는 기록해 둘 만하다.
  1. **지금도 살아 있는 교착 1건**을 직접 재현했다. 배고픈 정착민이 배전반 레버 담당이 되면, 레버 작업과 식사가 매 틱 서로를 취소해 전투 전력 전환이 끝나지 않는다([§6-1](#6-1-실제-결함-직접-확인한-것)).
  2. **'35일 배치' 판정이 실제로는 약 5일만 지킨다.** 10개 시드 모두 4~6일차에 패배로 끝나는데도 판정은 PASS다([§2-3](#2-3-결정성과-배치-시뮬)).
  3. **실제 효과 경로에 테스트가 비어 있다.** 사기 배율, 침실·의무실 보상, 병원 침대 회복, PR #69의 상자 부패 규칙이 그렇다.
  4. **작업 배정 계층(`jobCandidates.ts` 1,081줄)이 C다.** 11개 시스템과 변동 구역이 한 파일에 얽혀 있다.
  5. **상태 안에 typed array가 10곳 넘게 있다.** 새 엔진의 JSON-plain 저장 규칙과 정면으로 부딪힌다(이식 장벽이지 구판 결함은 아니다).

## 1. 방법
- 메인 세션이 직접 한 것:
  - 설치·전체 테스트 3회·typecheck·배치 시뮬(짧게 2회 + 전체 1회).
  - PR #69 수치 재계산.
  - 테스트 삭제 줄(−82줄) 전수 확인.
  - 아래 표의 '직접 확인' 항목 교차 확인.
  - 레버 교착 재현.
- 병렬 분석 에이전트 12개:
  - 맡은 것: 테스트 판정 1, PR #69 코드 1, 시스템 카드 9, 변동 구역 1.
  - 각자 [`evidence/`](evidence/)의 보고서를 썼다.
  - 메인 세션은 보고서마다 핵심 주장 2~4개를 코드로 다시 확인했다(§8). 어긋난 줄 번호 1건(`morale_rooms.md`의 새 엔진 `serialize.ts` 줄)은 고쳤다.
- 새 저장소 `night-machine`(main `e34500b`)에서 근거로 쓴 것은 엔진 규약뿐이다: 틱·두 시계·RNG·직렬화·명령/이벤트·위생. 게임 설계 문서는 근거로 쓰지 않았다.

## 2. 기본 검진 결과

### 2-1. 설치·테스트·타입
| 항목 | 결과 |
|---|---|
| 환경 | node v22.23.5, npm 10.9.9. 처음엔 `node_modules` 없음 |
| `npm ci` | 성공(exit 0) |
| `npm test` 1회차 | 134 파일 · **2,636 테스트 통과** · 27.7초 |
| `npm test` 2회차 | 134 · 2,636 통과 · 26.1초 |
| `npm test` 3회차 | 134 · 2,636 통과 · 25.9초 |
| 건너뛴(skip)·실패 | 0 / 0 |
| `npm run typecheck` (`tsconfig.sim` · 앱 · node 3개) | 통과, 약 2초 |
| 불안정한 테스트 | **관찰되지 않음**(3회 결과 동일) |

### 2-2. 저장소 전체 위생 (에이전트 스캔 + 메인 확인)
- `src/sim`·`src/data`의 `Math.random|Date.now|performance.now|setTimeout|setInterval|requestAnimationFrame|window.|document.` 결과는 주석·테스트 이름 속 단어 4건뿐이다. **실제 위반 0건**([`evidence/pr69_code.md`](evidence/pr69_code.md) "저장소 전체 위생 스캔").
- 모듈 수준 `let`/`var`: 0건. `new Date`·`crypto.`·`process.`·`require(`: sim·data에서 0건.
- `src/arch.test.ts`(29개)가 계층 경계·한글 문자열 위치·import 경계를 정적으로 지킨다. 전부 통과.
- `src/sim`이 `src/ui`·`src/render`를 import하는 곳: 0건. UI·렌더·앱이 월드를 직접 대입·push하는 곳: 0건([`evidence/ui_render.md`](evidence/ui_render.md) 요약 1).
- 테스트 전체에서 `skip`/`only`/`todo`: **0건**. `if` 안에 든 `expect`는 100곳이다. 그중 91곳은 PR #69 전부터 있었고, 9곳은 PR #69가 넣거나 고쳤다([`evidence/pr69_tests.md`](evidence/pr69_tests.md)).

### 2-3. 결정성과 배치 시뮬
- 구판에는 결정성 검사 전용 명령이 없다. 같은 시드·같은 결과 단언은 일반 테스트 20개 파일 안에 들어 있고, 모두 통과했다(`src/sim/world/world.test.ts`, `scenario.test.ts`, `src/sim/__bench__/act1Batch.test.ts` 등).
- 추가 확인(메인): `npm run sim:act1 -- --seeds 1 --days 3`을 두 번 돌렸다. 출력이 **벽시계 시간 한 줄 외에는 같았다**(12.7초 / 13.2초).
- 전체 `npm run sim:act1`(PR 기록용 기본 실행)은 1회 돌렸다(5분 56초). 결과 `PASS runs=10 deadlocks=0 cycleBlocks=0 relay=0/10 completed (policy) relayPath=10/10 completed (repel, gate)`.
  - **발견(중간, 직접 확인):** '35일 런' 10개가 **모두 `survived=no`이고, 4일 3시~6일 2시에 패배했다.** 소집은 `noCombatLocker`로 거부됐다. 기본 정책이 전투 사물함을 짓지 않아 첫 습격에서 전멸하는 것이다.
  - 그래서 WRP-33/34의 "35일 동안 아사 교착·전력 순환 차단 0건" 판정이 실제로 지켜 준 기간은 약 4~6일이다.
  - 디렉터가 '35일 런 기본 정책의 전투 사물함 미건설'을 알려진 항목으로 닫았다(`docs/spec/act1Wrap.md:69`). 그러니 결함 신고가 아니라 **판정 범위에 대한 사실 기록**이다.
  - 새 게임 교훈(해석): 배치 판정은 "목표 기간을 실제로 살아서 채운 런 수"를 함께 보고해야 한다.
- 새 엔진 기준선: night-machine `npm run check` 통과(테스트 15개, determinism 8시드 run/rerun/save-load/replay 해시 모두 일치).

## 3. PR #69 수치 재확인
운영 세션이 센 값과 **모두 같다.**

| 항목 | 운영 세션 | 재계산(`git diff 0c7f38f 77409c6`) |
|---|---|---|
| 파일 | 160 | 160 (추가 35 · 수정 125 · 삭제 0) |
| 줄 | +10,080 / −523 | +10,080 / −523 |
| 테스트 파일 추가 | 14 | 14 |
| 테스트 파일 수정 | 21 | 21 `.test.ts` + 헬퍼 `src/sim/world/testHelpers.ts` 1 |
| 테스트 파일 삭제 | 0 | 0 |
| 테스트 diff 전체 | — | 36파일 +3,837 / −82 |
| 문서 diff | — | 12파일 +347 / −28 (`act1Wrap.md` 신설, `world.md` +92 등) |

## 4. PR #69 수정 테스트 판정 (21개 + 헬퍼 1개, 전수)
판정 기준:
- **정상** = 바뀐 기대값이 같은 PR의 명세·설정 변경과 짝이 맞거나, 단언이 늘기만 했다.
- **의심** = 근거를 확인할 수 없거나, 헛통과할 수 있는 단언이 있다.
- **약화** = 근거 없이 단언이 느슨해졌거나 사라졌다.

전체 diff, `it`/`expect` 개수 전후, 명세 줄은 [`evidence/pr69_tests.md`](evidence/pr69_tests.md)에 있다. 메인 세션은 삭제 줄 82줄을 전부 다시 읽었다. 그중 큰 것 3건(구조물 체력 150 → 중계기만 400, `exitFlow` → `ensureExitFlow`, 스펠 카드 재작성)이 명세 변경과 짝이 맞는 것을 확인했다.

| # | 파일 | +/− | it 전→후 | expect 전→후 | 바뀐 것 (근거) | 판정 |
|---|---|---|---|---|---|---|
| 1 | `src/arch.test.ts` | +22/−0 | 34→38 | 34→39 | 새 정적 검사 3개(`sim/assist` import 경계, `assistSettings` 0건, `outsideCitadelMask`는 `sim/orders` 안에서만). `assist.md:258,268`, `orders.md:355` | 정상(강화) |
| 2 | `src/render/gl/glRenderer.test.ts` | +42/−0 | 50→52 | 244→250 | 방 조명 블롭 수, 레버 암전 효과 1개(WRP-20~22). `:1054`의 `if`는 `:1053` `toBeDefined` 뒤 타입 좁히기 | 정상(추가) |
| 3 | `src/render/look.test.ts` | +2/−1 | 41→41 | 188→188 | `BUILDING_KIND_IDS` 11→12(중계기, `map.md:458` MAP-127) | 정상 |
| 4 | `src/render/visuals.test.ts` | +5/−2 | 48→48 | 117→117 | 중계기 색·`FIXED_KINDS` 5→6, 모양 구분 검사에서 중계기 제외(MAP-127) | 정상 |
| 5 | `src/sim/combat/combatConfig.test.ts` | +17/−2 | 14→14 | 62→65 | `ramStrike`·`siegeRam` 추가. 공통 루프에서 뺀 대신 6필드를 따로 고정(`:92-99`, `:190-192`) | 정상 |
| 6 | `src/sim/combat/fsm.test.ts` | +14/−0 | 22→23 | 53→56 | 흐름장 끝 `approach` → 압박 규칙 (CMB-37 R8 정정, `combat.md:199`) | 정상(추가) |
| 7 | `src/sim/map/generate.test.ts` | +10/−1 | 44→44 | 226→229 | 중계기 크기·`maxPerBase`·래치·전력 −100 (MAP-127/128) | 정상 |
| 8 | `src/sim/map/structureHealth.test.ts` | +2/−1 | 19→19 | 113→113 | "건물 체력 모두 150" → "중계기만 400" (`map.md:458` `maxHp [T 400]`) | 정상 |
| 9 | `src/sim/storyteller/storyteller.test.ts` | +301/−33 | 47→63 | 135→186 | 설정 스펙 갱신(mtb 6→4.5, 예고 8→24h 등), STY-20 범위 단언 → **정확값**(`:333`), 새 it 16개(STY-70~79) | 정상(STY-20은 강화) |
| 10 | `src/sim/world/combatWorld.test.ts` | +90/−8 | 38→40 | 182→190 | 기존 단언 변경은 모두 명세 근거가 있다(WLD-247/249, WRP-44, CMB-103). 다만 새 사냥 흐름장 **캐시 테스트의 핵심 단언이 `if` 안**에 있다(`:978-980`). `huntFlow`가 `null`이거나 목표 집합이 바뀌면 아무것도 확인하지 않고 통과한다 | **의심(경미)** |
| 11 | `src/sim/world/fortWorld.test.ts` | +39/−2 | 27→29 | 104→108 | 성능 인라인과 원래 규칙 함수의 동치 테스트 2개(WRP-44 ③). −2는 import | 정상(강화) |
| 12 | `src/sim/world/gait.test.ts` | +2/−0 | 30→30 | 67→67 | `PlannedRaid` 필수 필드 `directions`·`relayWave` 추가(단언 변경 없음) | 정상 |
| 13 | `src/sim/world/lockerHub.test.ts` | +136/−0 | 70→76 | 224→243 | 작업 뒤집힘 교착 회귀 6개(WLD-202/205 R8 정정). 기존 단언 변경 없음 | 정상(추가) |
| 14 | `src/sim/world/raidPreset.test.ts` | +16/−0 | 17→18 | 109→112 | 회귀 1개. 같은 PR에서 웨이브 6→5명으로 줄인 뒤 통과(디렉터 승인 `act1Wrap.md:69`, WLD-168) | 정상 |
| 15 | `src/sim/world/save.test.ts` | +3/−0 | 17→17 | 83→84 | `fortCache`를 세이브하지 않음 단언 추가(WLD-230) | 정상(강화) |
| 16 | `src/sim/world/saveV1.test.ts` | +1/−1 | 21→21 | 69→69 | 픽스처에 새 필수 필드(검증기가 검사) | 정상 |
| 17 | `src/sim/world/structureWorld.test.ts` | +2/−2 | 17→17 | 72→72 | `buildCombatNav().exitFlow` → `ensureExitFlow(...)`. 기대값 `door` 같음(WRP-44 ①) | 정상 |
| 18 | `src/ui/catalog.test.ts` | +23/−0 | 43→43 | 144→144 | 카탈로그가 덮어야 할 거부 사유 13·이벤트 7 추가(검사 대상 확대) | 정상(강화) |
| 19 | `src/ui/combatHud.test.ts` | +52/−2 | 33→35 | 126→138 | 배너 위치 해치 중심 → 주공 칸(STY-74, WLD-248), 새 it 2개 | 정상 |
| 20 | `src/ui/combatScreen.test.ts` | +26/−24 | 40→40 | 139→141 | 임시 펄스 카드 → 실제 스펠 3종(CMB-80~82, 94). 잠긴 카드 `toEqual`이 3장 배열 단언으로 바뀜 | 정상 |
| 21 | `src/ui/needsFood.test.ts` | +1/−0 | 8→8 | 27→27 | 시트 픽스처에 `relay: null`(단언 변경 없음) | 정상 |
| 22 | `src/sim/world/testHelpers.ts` (헬퍼) | +7/−3 | — | — | `withBuilt`·`withBuildings`가 `fortCache`도 만든다(생산 코드 `create.ts:132`와 같게). 2단계 재계산이 캐시를 갱신하는지 직접 보는 테스트는 없다 | 정상(필요한 수정) |

- 추가 14개 파일: `skip`/`only`/`todo` 0건.
- 정상이지만 볼 만한 점([`evidence/pr69_tests.md`](evidence/pr69_tests.md) "참고"):
  - storyteller STY-62 테스트 3개가 생산값이 아닌 리드 1h 설정을 쓴다.
  - `ramStrike` 무기 행(피해·사이클·사거리·명중)은 어느 테스트도 고정하지 않는다.
  - `fortCache` 재계산을 직접 보는 테스트가 없다.

## 5. PR #69 테스트 외 코드 점검
- **등급 B.** ARCH 위반 0건. 틱 순서는 개정된 ARCH-06 본문과 맞다. 대상은 `.test.ts`를 뺀 sim·data·scripts 76파일(+4,680/−293)이다. `src/save`·`src/host`·`src/platform`은 PR #69에서 바뀌지 않았다([`evidence/pr69_code.md`](evidence/pr69_code.md)).
- 이 PR은 **변동 구역에 약 5,471줄**(스펠·엄폐·지혈·사냥·중계기·상단·합류·성채 안전 구역)을 넣었다. Antigravity 독립 검수(REV-07)는 디렉터의 명시 지시로 생략했고, 세션 안 검수(서브에이전트 교차 검수, 여러 차례 수정 커밋)·로컬 guard-check·CI는 거쳤다(PR #69 본문, [`evidence/volatile_zone.md`](evidence/volatile_zone.md) 요약 5).

| # | 심각도 | 종류 | 근거 | 내용 |
|---|---|---|---|---|
| P1 | 중간 | 세이브 문구 | WLD-228·280, `src/sim/world/saveEnvelope.ts` | PR 전 세이브는 `SAVE_FORMAT`과 `schemaVersion` 1이 그대로라 "예전 버전" 경로를 타지 않는다. 대신 `invalidSave`("깨진 저장 파일")로 클린 리셋된다. 명세대로인 동작이고, 문구만 오해를 부른다 |
| P2 | 낮음(변동) | 명세 어긋남 | `src/sim/map/hubs.ts:62-64` | WLD-242는 래치 뒤 `[이설]` 거부 사유를 `relayLatched`로 정했는데 코드는 `notRelocatable`을 낸다 |
| P3 | 낮음(변동) | 명세 어긋남 | `src/sim/world/combatStep.ts:254` | WLD-226 슬로우를 스펠별로 따지지 않고 두 값 중 큰 값을 쓴다. 지금은 두 값이 같아 동작 차이 없음 |
| P4 | 낮음 | 죽은 코드 | `src/sim/world/commandCombat.ts:471`, `saveValidateCombat.ts:131` | 저장 필드 `postureCovered`는 쓰고 검사만 하고 읽는 곳이 없다(직접 확인) |
| P5 | 낮음 | 죽은 코드 | `src/sim/assist/aim.ts`, `src/data/assistConfig.ts` | `applyHoldGrace`·`holdGraceMs`가 UI에 연결되지 않았다(AST-15) |
| P6 | 낮음 | 죽은 코드 | `listSupplyCrates`, `src/sim/power/grid.ts:197` `nearestPoweredRampartByTile`, 설정 키 `lineShares.siege` | 실제 코드에서 쓰이지 않는다(테스트만 사용) |
| P7 | 중간 | 규칙 복제 | WRP-44 인라인 4곳(`fortification.ts`, `shelter.ts`, `flowField.ts`, `grid.ts`) | 성능을 위해 기존 규칙 함수를 복제했다. 지금은 동치 테스트가 있지만, 한쪽만 고치면 어긋난다 |
| P8 | 낮음 | 내정 접촉 | `src/sim/world/act1World.ts:188-192` | 상단 교역으로 창고 수량이 0이 돼도 `storageFreshness[kind]`를 지우지 않는다. 다른 세 곳(`actionLogistics.ts:151-154`, `needsWorld.ts:230-233` 등)의 관례와 다르다 |
| P9 | 낮음(UI) | 문서 | `docs/UX_V1.md:268-269` | §B는 갱신했지만(REV-08 충족) `P1b-02`·`P1b-03` 행의 `PR` 열이 비어 있다([`evidence/ui_render.md`](evidence/ui_render.md)) |
| P10 | 중간(변동) | 벤치 분기 | `src/sim/combat/arenaRun.ts`(650줄) | 벤치용 전투 루프에 R6~R8 규칙(사냥·엄폐·자가 지혈·스펠·방벽)이 하나도 없다(검색 0건). 전투 벤치 결과가 실제 게임과 다를 수 있다 |

## 6. 주요 발견 (PR #69와 무관한 것 포함)

### 6-1. 실제 결함 (직접 확인한 것)
| # | 심각도 | 근거 | 내용 | 영역 |
|---|---|---|---|---|
| B1 | **높음** | `src/sim/world/jobNeeds.ts:126-132` · 재현 [`evidence/repro_lever_hunger.md`](evidence/repro_lever_hunger.md) | 욕구 선점이 `operateLever`를 건너뛰지 않는다. 배고픈 비징집 정착민이 레버 담당으로 뽑히면 레버와 식사가 매 틱 서로 취소된다. **400틱 동안 전투 전력 전환이 끝나지 않았다**(바닥에 식사 37개, 허기 10 → 5.3). 배부른 대조군은 42틱에 끝났다. R8에서 고친 '작업 뒤집힘' 5건과 같은 꼴이다 | 작업 배정 × 변동 구역 경계 |
| B2 | 중간 | `src/sim/power/balance.ts:552-577` | HUD 전력 요약 `getPowerSummary`가 건물과 방 조명만 합산한다. 칸 모듈(냉동 ⚡4·버섯 ⚡10/칸)은 빼고, 사물함 동적 부하는 `-powerDelta`=0으로 센다. `⚡ 사용/총`이 실제보다 작고, 전력 위기 칩은 칸 모듈만 차단된 정전을 못 잡는다. 이 경로를 지키는 테스트가 없다([`evidence/power_hvac.md`](evidence/power_hvac.md) ① 발견) | 전력 |
| B3 | 중간 | `src/data/healthConfig.ts:15,55` ↔ `docs/spec/health.md:114` | 뇌진탕 "사기 −10·수면 소진 +40%"를 명세가 'R4로 미룸'이라고 적었는데, R4가 머지된 뒤에도 `concussion: NO_EFFECT`다(잠금 Q5-2 규칙 누락). 사기 쪽 `bonuses.concussion −10`은 있다(`moodConfig`) | 건강 |
| B4 | 낮음(잠재) | `src/sim/world/create.ts:273-304` ↔ `saveValidateCombat.ts:106` | `removeColonist`가 진형·레버 참조를 지우지 않는다. 불리면 세이브 검증에서 거부될 수 있다. 지금은 호출처가 없다([`evidence/volatile_zone.md`](evidence/volatile_zone.md), [`evidence/core_tick_time_rng_commands.md`](evidence/core_tick_time_rng_commands.md) 카드 6) | 공용 / 변동 |

### 6-2. 테스트 공백 (실제 경로를 지키는 월드 단계 테스트가 없음)
| 근거 | 비어 있는 것 |
|---|---|
| `src/sim/world/realtime.ts:191-199`, `combatStep.ts:565-574` | 사기 → 작업 속도·사격·명중 배율([`evidence/morale_rooms.md`](evidence/morale_rooms.md)) |
| `src/sim/world/moodWorld.ts`, `medicine.ts` | 개인 침실 기억 +10, 의무실 회복 8 HP/h·사기 +6 |
| `src/sim/world/medicine.ts`, `bedWorld.ts` | 병원 침대 +5 / 의무실 +8 HP/h 회복 경로. 대피 구역 단위 테스트는 실제 코드에서 늘 `true`로 들어가는 값만 검사한다([`evidence/health_medical.md`](evidence/health_medical.md)) |
| PR #69 상자 규칙 | "보급 상자 묶음은 냉동 랙 위에서도 썩는다"를 지키는 테스트 없음([`evidence/food_needs.md`](evidence/food_needs.md) 3b) |
| 조리 | 주방(기능실)에서 호화식이 실제로 만들어지는 월드 테스트 없음 |
| 제작 | 자재 랙에서 제작 재료를 가져오는 경로 테스트 없음([`evidence/modules_logistics_craft.md`](evidence/modules_logistics_craft.md)) |
| 사냥 흐름장 캐시 | `combatWorld.test.ts:978-980` 조건부 단언(§4 #10) |
| 설정 이중 고정 | 전력 설정값이 `power.test.ts:159-185`와 `realtime.test.ts:55-97` 두 곳에 고정돼 있다("한 곳에서만" 규칙 위반) |

### 6-3. 죽은 코드 (실제 경로에서 쓰이지 않음)
- 사기: `advanceMoodHour`·`convergeMood`(`src/sim/mood/mood.ts`)와 `moraleCycleTicks`. 테스트만 이것들을 지킨다(직접 확인: `mood.ts`·`mood.test.ts`·`types.ts`·`autonomy.test.ts` 밖에서 쓰는 곳 없음). 실제 경로는 `advanceMorale`(`src/sim/world/moodWorld.ts`, `step.ts`)이다.
- 식량: `getStoveHygiene`(`src/sim/food/food.ts:165`, 직접 확인: `src/sim/food/` 밖 호출 0). `NeedsActivity`의 `clean`/`firefight`/`hunt`.
- 전력: `getShedOrder`(`balance.ts:85`)·`runPowerHour`(`balance.ts:178`)는 테스트·벤치만 쓴다. `PowerSlots.durability`(`power/types.ts:121`)는 쓰기만 한다. `hourlyOffsets.power`(`worldConfig.ts:44`)는 쓰는 곳이 없다.
- 작업: `addWorkedSkill`·`getJobSkill`([`evidence/work_skills_research_jobs.md`](evidence/work_skills_research_jobs.md)).
- RNG: `colonist` 스트림은 실제 sim 코드에서 쓰는 곳이 없다(직접 확인).
- PR #69 관련: §5 P4~P6.

### 6-4. 명세와 코드·문서의 어긋남
- `docs/spec/needs.md`가 R4 전 내용(오락·과식 버프·`feast`)으로 남아 있다.
- `docs/spec/power.md` §6 수치표·§9 수용 테스트 이름이 낡았다. 머리말이 R2 우선이라 판정 문제는 아니지만 SSOT 혼란이 있다.
- AI-23 하역(`unload`) 중 소프트 선점 보호가 빠졌다(`docs/spec/ai.md:140` ↔ `src/sim/ai/ai.ts:60-74`).
- 스킬 → 작업열 대응이 3곳에 중복된다. 그중 하나는 하드코딩이다(`src/sim/world/create.ts:216`).
- UI가 시뮬 규칙을 다시 쓴다. 하루 식량 공식(`src/ui/needsFoodStatus.ts:38`, 직접 확인), 작업 종류 ID 직접 기입(`src/ui/colonyHub.ts:108-109`, 직접 확인), 특송 가격(`src/ui/act1.ts:75`), 연구 잠금(`src/ui/selection.ts:162`)이 그렇다.
- 맵 생성이 `Math.cos`·`Math.hypot`을 쓴다(`src/sim/map/generate.ts:222,238,247`, 직접 확인). JS 엔진마다 결과가 미세하게 다를 수 있는데, 시드 고정 스냅샷 테스트가 없다.

### 6-5. 세이브
- 검증기가 일부 필드만 본다:
  - `storage`·`storageFreshness`·`items[].freshness`·`berryRegrowByTile` 미검사.
  - 작업은 22종 중 5종만 검사.
  - 전력 슬롯은 `restartTick`·`hvacCooldownUntilTick`만 검사.
- 불러오다 난 크래시를 `invalidSave`로 덮는다(`src/save/transfer.ts:7-12`).
- 상세: [`evidence/save_pathfinding_map.md`](evidence/save_pathfinding_map.md), [`evidence/food_needs.md`](evidence/food_needs.md), [`evidence/work_skills_research_jobs.md`](evidence/work_skills_research_jobs.md).

### 6-6. 구조 (이식에 영향)
- `src/sim/world/jobCandidates.ts`는 1,081줄이다. import 문 17개(서로 다른 모듈 15개), config 7구역, `WorldState` 최상위 필드 15개를 직접 읽는다. Job 유니언 22종으로 시스템 11개를 묶는다.
- `src/sim/world/combatStep.ts`는 912줄, import 25개다. 습격 결과 단계 안에서 스토리텔러 시간·합류·상단·중계기까지 돌린다.
- 전투 작업 4종(`operateLever`·`gearSwap`·`gearReturn`·`lockerCraft`)이 내정 `Job` 유니언 안에 있다.
- 문자열 결합:
  - 예약 키를 정규식으로 다시 읽는다(`src/sim/world/realtime.ts:92-99`).
  - 제작 슬롯을 `building.state['craft0Recipe']`에 담는다(`lockerWorld.ts:14-24`).
- 날씨가 습격과 같은 `storyteller` 난수 흐름을 쓴다(`src/sim/world/step.ts:263-267`, 직접 확인). 명세 사항이지만(`docs/spec/storyteller.md:39`), 도메인 격리 원칙(ARCH-05)과는 어긋난다. 날씨 추첨이 습격 추첨 순서를 바꾼다.
- 비용 위험(측정 안 함):
  - 의료 배정이 매 틱 정착민 전원 길찾기를 다시 돈다.
  - 선반 인덱스가 유휴 정착민마다 전 아이템 × 선반 칸을 훑는다.
- 상태 안 typed array: 맵 색인·`nav`·`powerGrid`·`hvacCoverage`·`roomIdByTile`, 저장되는 `thermalBuffer`·`coolingBuffer`(`Float32Array`) 등 10곳 이상([`evidence/save_pathfinding_map.md`](evidence/save_pathfinding_map.md) "JSON-plain 위반 목록").

## 7. 시스템별 건강 등급
판정과 이식 정보는 [`EXTRACTION_MAP.md`](EXTRACTION_MAP.md)에 있다.

| 시스템 | 등급 | 한 줄 근거 | 상세 |
|---|---|---|---|
| 전력과 우선순위 차단 | **B** | 차단 정렬·망별 단일 목록·재가동 잠금이 명세(PWR-41/50/60)와 맞고 테스트가 촘촘하다(`balance.ts:34-50`). HUD 요약 누락(B2), `balance()` 안에 변동 구역 분기가 섞여 있다(`balance.ts:223-289`) | [power_hvac](evidence/power_hvac.md) ① |
| 공조·잔열/보냉·기후 노출(+날씨) | **B** | 순수·명세 일치. 상태가 typed array이고 커버 갱신 순서가 미묘하다. 날씨가 `storyteller` 스트림 공유 | [power_hvac](evidence/power_hvac.md) ② |
| 식량 — 작물 | **A** | 순수·config 주입·표 기반, 경계 스냅까지 테스트로 고정 | [food_needs](evidence/food_needs.md) 3a |
| 식량 — 냉장·부패 | **B** | 명세대로·세이브 왕복 테스트 있음. typed array·검증 누락·PR #69 규칙 테스트 공백 | 3b |
| 식량 — 조리·레시피 4종 | **B** | 호화→일반→간편→보존 순서·목표 규칙 고정. 죽은 코드·거짓 주석·월드 테스트 공백 | 3c |
| 식량 정책·급식 | **B** | R4-01 문턱 65/25/20·23h 절식이 코드·테스트와 맞음. id 하드코딩, 호화 버프가 무드 기억 이름에 기댐 | 3d |
| 욕구(추가함) | **B** | 공식은 명세와 같음. R4 삭제 뒤 죽은 타입·명세 표류 | 3e |
| 사기 5단계 | **B** | R4-03 수치·래치·25틱 수렴 일치. 죽은 옛 함수를 테스트가 지키고, 실제 효과 경로 테스트가 없다 | [morale_rooms](evidence/morale_rooms.md) ④ |
| 전용방(기능실) 4종 | **B** | `computeRooms`·`classifyFunctionalRoom` 순수·결정적. 보상 연결 월드 테스트 없음. 방 캐시가 `Int32Array` | ⑤ |
| 1×1 모듈·물류 | **B** | MAP-110~112·WLD-190~192와 일치하고 불변식 테스트가 좋다. 파생 캐시 typed array, 공급 주장 불일치 | [modules_logistics_craft](evidence/modules_logistics_craft.md) ⑥ |
| 제작(범용 기제) | **B** | WLD-206·R4-05와 맞고 테스트가 좋다. 범용성 0(사물함 이름·`building.state` 키·전투 config에 묶임) | ⑩ |
| 건설·청사진·철거(추가함) | **B** | 명세 대조·테스트 밀도가 매우 높다. 일반 함수 안에 성채·허브 분기가 섞임 | 추가 카드 |
| 작업표 7열·기술 | **B** | `src/sim/ai` 순수. 죽은 코드·대응표 하드코딩·AI-23 어긋남 | [work_skills_research_jobs](evidence/work_skills_research_jobs.md) ⑦ |
| 연구(메커니즘) | **A** | 362줄 순수·JSON-plain·오라클 수준 테스트. 노드 12개 중 9개가 변동 구역 콘텐츠 해금 | ⑨ |
| 작업 배정·예약(추가함) | **C** | 예약표·결정적 정렬은 있지만 1천 줄 파일이 11개 시스템과 변동 구역에 결합. 교착 B1, 검증 공백, 반복 전체 탐색 | 추가 카드 |
| 건강 코어 | **A** | 단일 HP·출혈·중상·행동불능, 순수 234줄, 테스트 69개. 옛 5부위 코드 완전 삭제 | [health_medical](evidence/health_medical.md) ⑧-A |
| 치료·의료 작업 | **B** | R4 의료 순서·5계층·침대 배정 명세 일치. 월드 경로 테스트 공백·B3 누락 | ⑧-B |
| 틱 파이프라인(추가함) | **B** | 결정적·순서 고정. 전투와 내정이 한 함수에 섞이고 이벤트를 틱 안 통로로 씀 | [core_tick_time_rng_commands](evidence/core_tick_time_rng_commands.md) 1 |
| 시간·달력(추가함) | **B** | 매개변수화 양호. 죽은 키·틱 단위 키 약 170개 | 2 |
| 호스트 루프(추가함) | **A** | 순수 상태와 rAF 껍데기 분리, 테스트 47개 | 3 |
| RNG(추가함) | **B** | 알고리즘 A급. 스트림 배분 문제(`storyteller` 과적·`colonist` 미사용) | 4 |
| 명령·이벤트(추가함) | **B** | 명령 48종 처리·거부 사유 타입. 완전성을 컴파일러가 보장하지 않음 | 5 |
| 엔티티·상태 모양(추가함) | **B** | 정규화 테이블·단일 생성 헬퍼. 제거 헬퍼 빈틈(B4)·상태와 캐시 혼재 | 6 |
| 세이브(추가함) | **B** | 버전 표지·코덱·슬롯·포트는 단단함. 검증기 부분적·크래시 덮음 | [save_pathfinding_map](evidence/save_pathfinding_map.md) |
| 길찾기(추가함) | **A** | 순수 4파일 약 940줄, PTH-01~12 동률 처리 일치, 오라클 테스트 | 같은 파일 |
| 맵 격자·생성(추가함) | **B** | 결정적·불변식 10시드 테스트. 문서 낡음·`Math.cos` 위험 | 같은 파일 |
| UI·앱 | **B** | 계층 방향·카탈로그·포트 모범. UI 쪽 규칙 복제·복붙 컴포넌트 | [ui_render](evidence/ui_render.md) 1 |
| 렌더 | **B** | 읽기 전용·결정론. 렌더러 2벌·매 프레임 전체 순회 | 2 |
| (변동) 전투 코어 · 적 AI · 스토리텔러/습격/경보 · 방벽/구조물 · 전투 전력 전환 · 보조/스펠 · 소집/대피령 | **B** | 순수 도메인·수치 config 주입. 결합(`combatStep.ts`)·벤치 분기(P10) | [volatile_zone](evidence/volatile_zone.md) §1 |
| (변동) 조명·암전 sim 쪽 | **A** | `balance.ts:27-32,222-230`, `realtime.ts:190-199` | 같은 파일 |
| (변동) 사물함·무장 | **C** | 문자열 키 결합·내정 Job 유니언 침투·여러 파일 분산 | 같은 파일 §1-5 |
| (목록 밖) 1막 목표·상단·합류 | **B** | 순수·테스트 있음. 전투 결과 단계 안에서 돈다 | 같은 파일 §1-9 |

## 8. 메인 세션이 직접 교차 확인한 주장
| 보고서 | 확인한 주장 | 결과 |
|---|---|---|
| 테스트 판정 | 삭제 줄 82줄 전수, 구조물 체력·`exitFlow`·조건부 단언(`combatWorld.test.ts:978`) | 일치 |
| UI·렌더 | `needsFoodStatus.ts:38` 식량 공식, `colonyHub.ts:108-109` ID 기입, `terrainCache.ts:37-44` 참조 비교 캐시 | 일치 |
| 사기·방 | `advanceMoodHour`·`convergeMood` 사용처, `domesticMultiplier`(`realtime.ts:191-199`)가 사기 × 어둠 × 노출의 곱 | 일치 |
| 건강 | 뇌진탕의 수면 소진 +40% 미구현(`healthConfig.ts:55`). 사기 −10은 구현됨(`moodConfig.ts:13`) | 일치 |
| 식량 | `getStoveHygiene` 미사용, `coolingBuffer` 저장 변환 | 일치 |
| 모듈·제작 | `trial === world` 판정(`jobCandidates.ts:786-787`), 제작 레시피가 사물함 설정에만(`combatWorldConfig.ts:33-40`) | 일치 |
| 전력 | `getPowerSummary` 칸 모듈 누락(`balance.ts:552-577`), 날씨 = `storyteller` 스트림(`step.ts:263-267`) | 일치 |
| 세이브·맵 | 길찾기 구현의 import가 `./types`뿐, `generate.ts`의 `Math.cos`/`hypot` | 일치 |
| PR #69 코드 | `postureCovered` 미사용, `hubs.ts` 거부 사유 | 일치 |
| 작업 배정 | 레버 ↔ 식사 교착 재현, `jobNeeds.ts:126-132` 선점 예외 목록 | 일치(두 번 재현) |
| 엔진 기반 | `colonist` 스트림 미사용 | 일치 |
| 사기·방 보고서의 새 엔진 줄 번호 | `serialize.ts:145-148`(없는 줄) | **틀림 → `serialize.ts:12-38`로 고침** |

## 9. 조사하지 못한 것 (정직하게)
- 명세 전체를 규칙 하나하나 대조하지는 않았다. 시스템 카드 범위 안의 개편 절(R1~R8) 위주로 봤다.
- 화면 감사(viewport-audit)·브라우저 실행·GL 렌더 확인은 하지 않았다. 이번 임무 범위 밖이다.
- 성능(의료 배정 전원 길찾기, 선반 인덱스 스캔)은 측정하지 않고 코드로만 판단했다. `npm run bench:tick`은 돌리지 않았다.
- 발전기 코드와 변동 구역 명세는 건강 기록 수준까지만 봤다.
- 각 에이전트가 돌린 개별 테스트 파일 외에 추가 탐침은 레버 교착 하나뿐이다. 다른 '작업 뒤집힘' 조합(예: 대피 × 다른 작업)이 더 있는지는 확인하지 못했다.
- 판정 근거는 구 저장소의 코드·명세(`docs/spec/`)와 git 기록뿐이다.
