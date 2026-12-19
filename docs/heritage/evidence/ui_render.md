# S9 — UI·렌더·앱 계층 건강 + PR #69 UI 쪽 점검

기준: `pocket-rim` main `77409c6` (줄 번호는 이 체크아웃 기준). 읽기 전용 분석, 테스트 실행 없음.

## 요약 (5줄)
1. **계층 방향은 깨끗하다.** `src/sim`·`src/data` → `src/ui`/`src/render` import 0건. `src/ui`·`src/render`·`src/app`에서 월드 직접 대입·push·sort 0건이고, 모든 변경은 `runtime.dispatch(SimCommand)`로 간다. 예외는 세션 교체(`replaceWorld`) 6곳뿐이다. 정적 검사 `src/arch.test.ts`가 이 규칙들을 지킨다. 건강 등급: UI·앱 **B**, 렌더 **B**.
2. 문제는 위반보다 **UI가 시뮬 규칙을 복제한 곳**이다(특송 가격·수수료, 업그레이드 연구 잠금, 하루 식량 소비 공식, 활성 작업 종류에 박힌 ID 2개). 그리고 **모든 화면 코드가 "매 틱 새 월드 객체" 전제**(prev/curr 보간, 참조 동일성 캐시, React 스냅샷)에 묶여 있어서 새 엔진의 "제자리 mutate"와 맞지 않는다.
3. 판정: `src/render` 본체·`src/ui` React 화면·`src/app` 배선 = **버림/다시 씀**. 화면과 무관한 순수 뷰모델(`src/ui/*.ts` 내정 쪽) · 문자열/아이콘 카탈로그 구조 · `src/platform` · `src/host` 시계 = **옮길 가치가 있음**. 조명·어둠·전투 HUD = **변동 구역 — 보류**.
4. PR #69 UI 쪽: 명세 `WRP-01~04`·`WRP-20~22`와 구현이 맞고, `docs/UX_V1.md` §B도 갱신했다(REV-08 충족). 다만 표의 `PR` 열이 일부 빠졌고, 하드코딩 소수(`?? 20`, `99`), 규칙 복제(특송), 칩 컴포넌트 4벌 복붙, 큰 파일 증가가 있다. 독립 검수는 디렉터가 생략했다(커밋 메시지).
5. 가장 큰 위험: ① 렌더/호스트의 참조 동일성 캐시는 제자리 mutate에서 **조용히 갱신이 멈춘다**(지형 텍스처가 바뀌지 않음). ② UI가 규칙을 복제한 곳은 새 시뮬과 어긋날 수 있다. ③ 조준 결과를 UI가 계산해 명령에 싣는 구조(`AST-03`)는 봇·헤드리스도 UI 함수를 불러야 한다.

---

## 계층별 판정 한눈에

| 계층 | 크기(비테스트/테스트 줄) | 등급 | 판정 | 한 줄 이유 |
|---|---|---|---|---|
| `src/render/**` (2D 캔버스 + `visuals/` + `gl/` + 아틀라스) | 약 14.1k / 7.2k | B | **버림** (규약 ARCH-16만 다시 씀) | 옛 아트·옛 `WorldState` 모양·참조 동일성 캐시에 묶여 있다. 새 게임은 최소 그래픽으로 새로 만든다(전제) |
| └ `projection.ts`·`camera.ts`·`gestures.ts`·`gl/pacing.ts`·`interpolate.ts` | 약 630 | A~B | **손봐서 옮김** 후보 | 그림과 무관한 카메라·좌표·제스처·프레임 속도 기반. `WorldState` 의존이 적다 |
| └ 조명·어둠 (`gl/lighting.ts`, `drawList.ts` 방 조명, `juice.ts` 암전) | 약 300 | B | **변동 구역 — 보류** | 어둠과 조명 규칙은 재설계 중 |
| `src/ui/**/*.tsx` + `styles.css`·`panels.css` (React 화면) | 약 9k + CSS 3.3k | B | **버림** | 새 UI는 최소 그래픽으로 새로 만든다(전제) |
| `src/ui/*.ts` 내정 뷰모델 (월드 → 모델, 모델+동작 → `SimCommand[]`) | 약 2.5k | B+ | **손봐서 옮김** (도메인을 옮길 때 함께) | 순수하고 테스트가 있다. 다만 옛 `WorldState`·`SimCommand` 모양을 직접 읽는다 |
| `src/ui/combatHud.ts`·`combatScreen.ts`·`aimLabel.ts`·전투 시트 | 약 1.2k | B | **변동 구역 — 보류** | 전투 HUD·스펠 조준·습격 예고 |
| `src/ui/i18n/**` + `src/ui/icons.ts` (ARCH-17 카탈로그) | 1.9k + 633 | A | **손봐서 옮김** (구조), 문구 내용은 새로 | 키 타입 목록 + ko 카탈로그 + `formatTemplate` + 완전성 테스트 패턴 |
| `src/app/**` (App.tsx, hooks, GameCanvas) | 약 3.7k | B− | **다시 씀** | 옛 런타임·React 배선이다. 규약(명령만 보냄, 세션 교체만 `replaceWorld`)만 살린다 |
| `src/host/**` (고정 틱 시계·dispatch 큐·속도 가드·히트스톱) | 537 / 728 | A− | **손봐서 옮김** | 누산기 시계와 명령 큐는 범용이다. prev/curr 보간은 불변 step 전제라 고쳐야 한다 |
| `src/platform/**` (Storage/Audio/Haptic/Prefs 포트) | 673 / 594 | A | **그대로 옮김** | `src/sim` 의존 0, 의존은 `hostConfig`뿐(`src/platform/index.ts:3`, `webAudio.ts:1`). 효과음 ID 목록만 교체 |
| `src/arch.test.ts` (정적 계층 검사, 273줄) | — | A | **손봐서 옮김** | "한글은 i18n에만", "플랫폼 API는 포트 뒤에만", "stepWorld는 호스트만" 같은 UI 계층 검사를 새 저장소 위생 테스트에 더할 수 있다 |

---

## 카드 1 — UI·앱 계층 (화면 쪽 호스트·플랫폼 포함) — 구 저장소 이름: `src/ui`, `src/app`, `src/main.tsx`, `src/host`, `src/platform`, UX v1(`docs/UX_V1.md` `UX-xx`, `P*-xx`)
- 범위: 추가함(공용 기반) — 화면 계층. 전투 HUD 부분은 변동 구역
### 위치
- 파일 수·줄: `src/ui` 113파일 21,905줄(테스트 24파일 5,570줄) / `src/app` 15파일 4,021줄(테스트 308줄) / `src/host` 10파일 1,265줄 / `src/platform` 13파일 1,267줄 / `src/main.tsx` 12줄.
- 큰 파일: `src/app/hooks/useSelection.ts` (858), `src/ui/hud/CombatScreen.tsx` (820), `src/ui/sheets/TargetSheet.tsx` (801), `src/ui/icons.ts` (633), `src/app/hooks/useCombatHud.ts` (617), `src/ui/combatHud.ts` (583), `src/app/App.tsx` (550), `src/app/hooks/useGameSession.ts` (525), CSS `src/ui/styles.css` (2,000), `src/ui/panels.css` (1,336).
- 명령 진입: `GameRuntime.dispatch` (`src/host/types.ts:136`, 구현 `src/host/runtime.ts:149`). 세션 교체: `replaceWorld` (`src/host/types.ts:138`). 계약 주석: "UI code never changes a WorldState… Replacing the whole world (new map / load) is a host-level session change" (`src/host/types.ts:7-9`).
- 내정 뷰모델(순수): `src/ui/colonyHub.ts`(173), `needsFoodStatus.ts`(139), `researchMood.ts`(246), `powerTemp.ts`(365), `alerts.ts`(223), `selection.ts`(195), `buildEdit.ts`(301), `targets.ts`(177), `hudModel.ts`(104), `healthLine.ts`(42), `hub.ts`(21), `escape.ts`(16), `saveFailure.ts`(16), `startSetup.ts`(19), `tools.ts`(59), `act1.ts`(100).
- config: `src/data/viewConfig.ts` (425), `src/data/hostConfig.ts` (370). 예: 식량 위기 `alerts.foodCrisisMealsPerColonist` (`src/data/viewConfig.ts:279`, 값 2 `:387`), 줌 프리셋 `zoomPresets: { tactical: 32, base: 20, … }` (`:313`).
- 테스트: UI 24파일 / 앱 4 / 호스트 3 / 플랫폼 4 (it 개수: `catalog.test.ts` 42, `combatScreen.test.ts` 40, `combatHud.test.ts` 35, `selection.test.ts` 27, `host/clock.test.ts` 25, `researchMood.test.ts` 23, `powerTemp.test.ts` 22, `buildEdit.test.ts` 22, `colonyHub.test.ts` 21, `targets.test.ts` 20, `alerts.test.ts` 18 …). 입력 불변 검사가 있는 UI 테스트 8파일(`healthLine`, `targets`, `powerTemp`, `researchMood`, `hub`, `colonyHub`, `buildEdit`, `startSetup`).
- 정적 계층 검사: `src/arch.test.ts:178` (stepWorld는 호스트만), `:208` (한글은 `src/ui/i18n`에만), `:212` (SVG는 아이콘 카탈로그에만), `:217` (IndexedDB·Web Audio·진동·localStorage는 `src/platform` 뒤에만), `:269` (rAF는 호스트·앱 진입에만).
- 명세: `docs/UX_V1.md` §A(`UX-01`~`UX-16`)·§B 상태표, `docs/ARCHITECTURE.md` `ARCH-01`·`ARCH-12`·`ARCH-15`·`ARCH-17`·`ARCH-18`, `docs/spec/act1Wrap.md` `WRP-01`~`14`.
### 의존
- 시뮬 import(값, 비테스트): 읽기 전용 조회 함수만 쓴다. 예: `getPowerSummary` (`src/ui/alerts.ts:12`), `getFortDerived` (`src/ui/combatScreen.ts:17`), `getColonistMoodFactors` (`src/ui/researchMood.ts:24`), `placeBlueprints`·`designate` (`src/ui/selection.ts:9-16`, 결과 맵은 버리고 유효 칸만 읽는 미리보기).
- 시뮬 상태를 만드는 함수 직접 호출(세션 단계): `createWorld`·`createRaidPresetWorld`·`createStartDraft`·`rerollStartDraft`·`toggleStartLock` (`src/app/hooks/useGameSession.ts:15, 216, 349, 353, 368`), `confirmStartDraft` (`src/app/App.tsx:6, 185`) → `replaceWorld`. 명령 로그 밖에서 일어나는 일이다.
- 렌더 의존(UI → render): `colonistAppearances`·`colonistActivity` (`src/ui/hud/Roster.tsx:3`, `src/ui/sheets/TargetSheet.tsx:4`, `src/ui/hub/ColonistsPanel.tsx:6`), `colonistIndividual` (`src/ui/combatScreen.ts:10`), `PALETTE` (`src/ui/setup/StartSetup.tsx:2`), 타입 8곳(예: `Dir4` — `src/ui/buildEdit.ts`). 반대 방향(render → ui/app)은 0건이다.
- 변동 구역 경계(화면 쪽에서 오가는 값):
  - 전투 화면 전환: `combatPhase(world)` = `world.combat.raid !== null || enemies.length > 0` → `'combat'`, 예고가 나왔으면 `'warning'` (`src/ui/combatHud.ts:66-71`). **"전투 중"의 정의를 UI가 내린다.**
  - 습격 예고 가시성: `raidWarningView` (`src/ui/combatHud.ts:111`). 내정 설비 시트(중계기)가 이것을 import한다 (`src/ui/powerTemp.ts:7, 106`).
  - 경보 칩: `getFirstRaidLockerWarning`·`isCitadelSealedWithoutGate` (`src/ui/alerts.ts:13`). 사물함 제작 일시정지 `isLockerCraftPaused` (`src/ui/powerTemp.ts:24`).
  - 긴급 시간 조작: `emergencyTimeCommands` → 1배속 + 일시정지 명령 (`src/ui/alerts.ts:154-162`).
  - 스펠 조준: UI가 `resolveAim`으로 조준을 계산해 `activateSpell` 명령에 싣는다 (`src/ui/combatHud.ts:402-470`, 명세 `AST-03`). 조준 스냅 반경이 화면 줌에 따라 달라진다 (`src/app/hooks/useCombatHud.ts:344-346`).
### 건강
- 등급: **B** — 계층 방향·문자열 카탈로그·플랫폼 포트·순수성은 모범적이다. 다만 UI 쪽 규칙 복제, 하드코딩 소수, 큰 파일, 복붙 컴포넌트가 있다.
- 발견:
  - (중간) **UI가 시뮬 규칙을 복제함** — 시뮬이 바뀌면 화면과 실제 결과가 어긋난다.
    - 특송 단가 `Math.ceil(basePrice × markup)`: `src/ui/act1.ts:75` ↔ `src/sim/world/caravan.ts:132`.
    - 특송 총액(+수수료, 하나라도 사면 부과): `src/ui/sheets/TradeSheet.tsx:27-29` ↔ `src/sim/world/caravan.ts:131`. 시뮬 쪽 평가 함수가 있는데 화면이 다시 계산한다.
    - 업그레이드 연구 잠금(명령 거부 규칙 WLD-157의 거울): `src/ui/selection.ts:162-171`.
    - 하루 식량 소비량 `living × 24 × (100 / hoursToEmpty) × tierMultiplier.light`: `src/ui/needsFoodStatus.ts:38`. 공식이 화면에만 있다.
    - 활성 작업 종류에 ID 직접 기입 `active.add('doctor')`, `active.add('crafting')`: `src/ui/colonyHub.ts:107-108`. ARCH-18 정신 위반(경미).
  - (중간·새 엔진 적합성) **불변 월드 전제**:
    - HUD 스냅샷이 월드 참조 변화로 다시 그린다: `useSyncExternalStore(runtime.subscribeHud, runtime.getHud)` (`src/app/hooks/useGameSession.ts:197`), `HudSnapshot.world` "stable reference between publications" (`src/host/types.ts:117-125`).
    - 호스트가 `prevWorld = currWorld; currWorld = result.world`로 보간 쌍을 만든다 (`src/host/host.ts:36-40`).
  - (낮음) 하드코딩:
    - 줌 기본값 `?? 20`이 2곳(`src/app/App.tsx:94`, `src/app/hooks/useCombatHud.ts:344`)에 있고 `viewConfig.zoomPresets.base`(20)와 중복된다. 하한 `0.1`도 리터럴이다.
    - 특송 수량 상한 `99` (`src/ui/sheets/TradeSheet.tsx:98, 100`).
    - 아이콘 크기 `size={22}`/`{20}` 산재(예: `src/ui/hud/CauseChips.tsx:173, 206`).
  - (낮음) ARCH-17 경미 이탈: 상태 칩 아이콘 ID를 TSX에 직접 적었다 — `'food'`/`'bolt'` (`CauseChips.tsx:173`), `'oldWorldRelay'`/`'stockpile'` (`:206`), `'gate'` (`:236`), `'combatLocker'` (`:265`). 이벤트 칩은 `CAUSE_CHIP_ICONS` 표(`:139`)를 쓴다.
  - (낮음) 중복:
    - 거의 같은 칩 컴포넌트 4벌: `CrisisChip`·`Act1Chip`·`GateWarningChip`·`LockerWarningChip` (`src/ui/hud/CauseChips.tsx:147, 180, 213, 242`).
    - 타일 중심 계산 함수가 여러 벌이고 인자 순서도 섞였다: `src/ui/alerts.ts:39` (tile, width), `src/ui/combatHud.ts:46` (width, tile), `src/app/App.tsx:57`, `src/render/juice.ts:106`, 인라인 `src/ui/alerts.ts:204`. 시뮬에도 2벌(`src/sim/combat/support.ts:118`, `src/sim/assist/aim.ts:9`).
  - (낮음) 모듈 간 결합: 내정 설비 시트가 전투 HUD 모듈을 import한다 (`src/ui/powerTemp.ts:7`).
  - (낮음) 전역 상태: 모듈 수준 `let atlasPromise` (`src/ui/hud/CombatScreen.tsx:177`, 지연 로드 캐시라 무해).
  - (낮음) 죽은 코드(소량): 쓰이지 않는 ID 목록 상수 `SHEET_DETENTS` (`src/ui/types/sheets.ts:31`), `MOOD_TRENDS` (`src/ui/types/researchMood.ts:119`), `COMBAT_PHASES` (`src/ui/types/combat.ts:20`). 같은 파일에 `SUPPORT_BLOCK_REASONS`·`RAID_RESULT_KINDS`·`COMBAT_SCREENS`·`COMBAT_TIMER_MODES`·`HP_BANDS`·`SPELL_CARD_STATES`·`WORK_ORDER_KINDS`도 다른 파일 참조가 0이다. 타입 일치 확인용 `const _crisisApi … void _crisisApi` 패턴 5곳(예: `src/ui/alerts.ts:222-223`).
  - (정보) 비결정 요소: `Math.random`은 앱 계층에서 시드 생성에만 주입한다(`src/app/hooks/useGameSession.ts:133, 368`, `useSaveSlots.ts:154`). `performance.now`는 호스트(`src/host/runtime.ts:24`)와 juice 시각(`useCombatHud.ts:267`)에만 쓴다. 규약에 맞다.
  - (정보) 한글 문자열 리터럴: `src/ui/i18n` 밖 0건(주석 제외), `src/sim` 0건 → ARCH-17 준수. 플랫폼 API 직접 호출도 `src/platform` 밖 0건.
### 판정
- React 화면(`*.tsx`, CSS): **버림** — 새 UI는 최소 그래픽으로 새로 만든다는 전제.
- 내정 뷰모델(`src/ui/*.ts` 내정): **손봐서 옮김** (아래 "재사용 가치" 표). 단, 위 규칙 복제는 옮길 때 시뮬 쪽 조회 함수로 바꾼다.
- `src/app`: **다시 씀**.
- `src/host`: **손봐서 옮김**.
- `src/platform`: **그대로 옮김**.
- 전투 HUD 모델: **변동 구역 — 보류**.
### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 화면의 틱→초 변환은 모두 config 경유다(`ticksPerRealSecond1x`·`ticksPerGameHour` 사용 19곳, 예: `src/ui/combatHud.ts`, `src/ui/act1.ts:33`). `375`·`9.6` 리터럴은 0건이다. → 새 엔진에서는 `clock.time`(초)을 직접 쓰면 변환이 줄어든다. 호스트 시계 `advanceClock` (`src/host/clock.ts:20`)는 `config.tickRate=30` 기준으로 바꾼다.
- RNG: 화면 계층은 RNG를 쓰지 않는다(시드 생성만). 해당 없음.
- 전투 중 콜로니 시계 정지: (해석) 화면이 보이는 "게임 시계·날짜"(`src/host/calendar.ts`, `formatDayClock` `src/ui/hudModel.ts:102`)는 colony 시계를, 전투 타이머(`formatCombatClock` `src/ui/combatScreen.ts:92-94`)는 real 시계를 읽어야 한다. 지금은 둘 다 `world.tick` 하나다.
- 명령/이벤트화: 화면 진입점은 이미 `SimCommand`로만 나간다. 새로 명령으로 바꿀 후보:
  - 시작 화면 리롤·잠금·확정(`rerollStartDraft`·`toggleStartLock`·`confirmStartDraft`)은 지금 명령 로그 밖이다. (해석) 새 `Recorder`가 (config, seed, 명령)으로 재현하려면 `createWorld` 시드 입력이나 초기 명령으로 넣어야 한다.
  - `combatPhase`는 시뮬이 가진 단일 값(새 엔진 `state.combat`)으로 바꾼다.
- 저장 형식: 화면 계층은 상태를 저장하지 않는다. 내보내기·가져오기(`useSaveSlots.ts:84-146`)는 저장 계층 함수(`exportSaveJson`/`importSaveJson`)를 부른다(별도 에이전트 범위).
- 순수 → 제자리 mutate:
  - ① 미리보기가 시뮬 함수를 "드라이런"으로 부르고 결과 맵을 버린다(`src/ui/selection.ts:116, 138, 147`). 새 엔진 시스템이 월드를 제자리에서 고치면, 이 패턴에는 **변경 없는 검증 함수**(예: `canPlace(world, …)`)나 `structuredClone`이 필요하다.
  - ② 월드 참조로 HUD를 다시 그리는 방식(`useSyncExternalStore`)은 틱 번호·버전 카운터 기준으로 바꿔야 한다.
  - ③ 호스트 prev/curr 보간(`src/host/host.ts:36-40`)은 같은 객체를 두 번 가리키게 된다. 이전 위치를 따로 복사해 둬야 한다.
### 테스트
- 그대로 쓸 것: `src/platform/*.test.ts` 4파일(포트 계약), `src/host/clock.test.ts`(누산기, 틱 수만 config로).
- 고쳐 쓸 것: 내정 뷰모델 테스트(`colonyHub`, `needsFood`, `researchMood`, `powerTemp` 내정 부분, `targets`, `selection`, `buildEdit`, `hudModel` 관련, `alerts` 원인 칩 부분, `hub`, `escape`, `saveFailure`). 월드 생성 헬퍼와 명령 모양만 바꾸면 된다. `catalog.test.ts`(카탈로그 완전성)의 패턴, `src/arch.test.ts`의 UI 계층 검사.
- 다시 써야 할 것: `host/runtime.test.ts`(불변 step·prev/curr 전제), 앱 배선 테스트(`seed`, `rendererMode`, `pwa`, `audioCues`).
- 버림/보류: `combatHud`·`combatScreen`·`combatR6`·`r6Ui`·`combatTips`·`aimLabel`·`act1WrapUi`의 위기 칩 외 부분(전투·예고 = 변동 구역).
### 크기·위험: 큼(화면 전체) / 옮길 부분만 보면 중간 — 위험: UI 쪽 규칙 복제를 그대로 옮기면 새 시뮬과 조용히 어긋난다.
### 내정 → 전투 최소 인터페이스 (화면이 실제로 쓰는 경계를 일반화한 것 — 설계 제안 아님)
- `isCombatActive(): boolean` — 전투 화면 전환. 지금은 UI가 `raid !== null || enemies.length > 0`로 직접 판정한다(`src/ui/combatHud.ts:67`).
- `raidWarning(): { active: boolean; secondsLeft: number | null; revealed: boolean; focusTile } | null` — 예고 배너·준비 시트·중계기 시트가 함께 읽는 하나의 뷰(`src/ui/combatHud.ts:111`, `src/ui/powerTemp.ts:106`).
- `combatStateChips(): Array<{ kind; level; tip }>` — 내정 경보 스택에 끼는 전투 쪽 상태 칩(지금은 사물함 경고·성문 없음, `src/ui/alerts.ts:189-201`).
- 이벤트 `combat.started` / `combat.ended` → 화면이 1배속·일시정지 명령을 보낸다(`emergencyTimeCommands` `src/ui/alerts.ts:154`). `combatPowerSwitched {on}` → 화면 연출(`src/render/juice.ts:194`).
- `productionPausedByCombat(buildingId): boolean` — 내정 설비 시트가 표시(`isLockerCraftPaused` `src/ui/powerTemp.ts:24`).
- `repairLockedByCombat(tile): boolean` — 렌더 표시(`src/render/renderer.ts:15`, `src/render/gl/drawList.ts:15`).

---

## 카드 2 — 렌더 계층 — 구 저장소 이름: `src/render` (2D `renderer.ts` + `visuals/*` 비주얼 레지스트리, WebGL2 `gl/*`, 아틀라스 `gl/atlas/manifest60.ts`, `juice.ts`, `look.ts`)
- 범위: 추가함(공용 기반) — 화면 계층. 조명·어둠은 변동 구역
### 위치
- 66파일 21,359줄(테스트 17파일 7,236줄). `gl/` 비테스트 3,269 / 테스트 1,696. `visuals/` 6,863(전용 테스트 파일 없음, `visuals.test.ts` 48 it이 덮음).
- 큰 파일: `src/render/types.ts` (1,156), `visuals/objects.ts` (1,016), `visuals/enemies.ts` (941), `visuals/units.ts` (858), `gl/glWorld.ts` (856), `visuals/palette.ts` (707), `gl/drawList.ts` (663), `visuals/combat.ts` (606), `gl/shaders.ts` (572), `renderer.ts` (519).
- 구조: GL이 기본이다(`?renderer=2d`만 2D, `src/app/rendererMode.ts:11-13`). GL 모드에서도 2D 렌더러가 오버레이 캔버스로 항상 돈다. GL이 맡는 그리기는 `overlayRegistryFor`로 no-op 처리한다(`src/render/gl/overlayRegistry.ts:20-40`). WebGL2가 없거나 원거리 줌이면 2D로 전부 그린다. → **렌더러 2벌을 계속 함께 유지해야 한다.**
- config: `src/data/glRendererConfig.ts` (362, 예: `roomLight` `:233, :347`, `idleFps 30`/`combatFps 60` `:248-249`), `src/data/juiceConfig.ts` (104, `blackout 600` `:80`, `blackoutAlpha 0.55` `:82`), `src/data/viewConfig.ts`.
- 테스트(it): `renderer.test.ts` 50, `gl/glRenderer.test.ts` 50, `visuals.test.ts` 48, `look.test.ts` 41, `combatRender.test.ts` 33, `camera.test.ts` 23, `gestures.test.ts` 22, `units.test.ts` 21, `lod.test.ts` 17, `gl/lighting.test.ts` 15 …
- 정적 검사: `src/arch.test.ts:182` (타일 크기 곱셈은 Projection/Camera에만), `:188` (색 리터럴은 `visuals/palette.ts`에만), `:194` (캔버스 글자 없음), `:199` (캔버스 변환 없음), `:204` (애니메이션은 `env.timeMs`, 세부는 타일 해시).
- 명세: `docs/ARCHITECTURE.md` `ARCH-16`, `docs/spec/act1Wrap.md` `WRP-20`~`22`.
### 의존
- 시뮬 조회(읽기 전용): `getPowerRole`·`readPowerSlots`·`getRemainingEhp`·`getColonistMoodFactors`… (`src/render/look.ts:6-39`), `hourOfDay` (`src/render/gl/lighting.ts:8`), `getGaitTilesPerTick` (`src/render/gl/drawList.ts:19`), `getStructureHealthAt` (`src/render/structureHpBars.ts:13`).
- 변동 구역 경계: 방 조명은 `world.roomLights[roomId].powered`와 `functionalRooms[].lampCount`를 읽는다(`src/render/gl/drawList.ts:400-405`). 암전은 이벤트 `combatPowerSwitched {on:true}`를 받는다(`src/render/juice.ts:194-196`). 수리 잠금 `isRepairLockedByCombat` (`renderer.ts:15`).
### 건강
- 등급: **B** — 읽기 전용·결정론·색/좌표 규약이 정적 검사로 지켜지고 테스트가 많다. 다만 렌더러 2벌 유지, ID 분기, 매 프레임 전체 맵 순회, 참조 동일성 캐시가 있다.
- 발견:
  - (중간·새 엔진 적합성) **참조 동일성 캐시**:
    - 2D 지형 캐시는 `key.terrain === next.terrain && key.floor === next.floor`일 때 다시 그리지 않는다(`src/render/terrainCache.ts:28-44`).
    - GL 지형 텍스처는 `[map.terrain, map.objects, map.structures.floor, …]`의 참조가 바뀔 때만 다시 올린다(`src/render/gl/glWorld.ts:665-666`).
    - → 새 엔진처럼 배열을 제자리에서 고치면 **화면이 갱신되지 않는다**(조용한 실패).
  - (중간) 렌더러 2벌(2D 전체 + GL + 오버레이 무음 표)을 함께 유지한다: `src/render/gl/overlayRegistry.ts:20-40`, `src/app/rendererMode.ts:1-13`.
  - (낮음) 콘텐츠 ID 분기(ARCH-18·안티패턴 10):
    - `archetypeOf`의 적 종류 분기 (`src/render/visuals/enemies.ts:63-70`).
    - 스펠 종류별 반경 분기 (`src/render/juice.ts:150-156`).
    - 조준 링 굵기 `kind === 'strongPulse' || … ? 3 : 2.5` (`src/render/visuals/combat.ts:225`).
  - (낮음) 성능: 방 조명이 켜진 방이 있으면 **매 프레임 맵 전체**(`map.roomIdByTile`, 120×90)를 돌며 Map을 새로 만든다(`src/render/gl/drawList.ts:407-415`). 렌더 쪽이라 안티패턴 6(시뮬 대상)의 직접 위반은 아니다.
  - (낮음) 임시 그림 재사용(문서화됨): 중계기 = 레이더 그림 (`visuals/palette.ts:586`, `visuals/structures.ts:103`), 공성 병기 = 하이에나 돌격병 (`gl/atlas/manifest60.ts:36`, `visuals/enemies.ts:66`).
  - (낮음) 전역: `const INDEX = new WeakMap<AtlasManifest, AtlasIndex>()` (`src/render/gl/spriteIds.ts:27`, 메모 캐시라 무해).
  - (낮음) 죽은 코드: `stepTile` (`src/render/handles.ts:153`, 참조 0), `RENDER_LAYERS` (`src/render/types.ts:1156`, 참조 0).
  - (정보) `Math.random`·`Date.now`·`performance.now`는 렌더 0건(주석 제외). 입력 mutate 0건(`.sort`는 모두 지역 배열: `renderer.ts:264, 329, 378, 391`, `drawList.ts:358, 661`).
- 조명·어둠 건강(변동 구역 — 건강만):
  - `gl/lighting.ts`는 시각 → 주변광 순수 함수다(테스트 15).
  - 방 조명 블롭 배치는 명세 `WRP-20` 공식 `tiles[min(n−1, ⌊(i+0.5)·n/lamps⌋)]`과 일치한다(`drawList.ts:419`). 세기 × `ambient.lightGain`도 맞다(`:429`).
  - 암전은 2D 오버레이 캔버스에 화면 틴트로 그린다(`juice.ts:248-260`). GL·2D 양쪽에서 보인다. 2D 전용 모드와 원거리 줌 2D 대체 경로에는 방 조명이 없다(명세가 GL 한정이라 정상).
  - 테스트는 개수만 확인한다(아래 PR #69 절).
### 판정: **버림** (본체) / 일반 기반 **손봐서 옮김** / 조명·어둠 **변동 구역 — 보류**
- 이유: 옛 아트 파이프라인(아틀라스·셀 셰이딩 팔레트·LOD)이 옛 `WorldState` 모양과 옛 콘텐츠 ID(수달·족제비 로스터, 건물 종류)에 묶여 있다. 새 게임은 최소 그래픽으로 새로 만든다(전제).
- 살릴 것은 **규약**이다. `ARCH-16`(Projection 경유, prev→curr 보간, 그리기 표 1곳) + 정적 검사 4개(`src/arch.test.ts:182-204`).
- 그림과 무관한 `projection.ts`(83)·`camera.ts`(186)·`gestures.ts`(242)·`gl/pacing.ts`(40)·`interpolate.ts`(81)는 손봐서 옮길 수 있다. `interpolate.ts`는 `look.ts`를 import하므로 분리가 필요하다.
### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 걸음 속도 `getGaitTilesPerTick` (`drawList.ts:19`)처럼 "틱당" 값은 30TPS에서 3배로 느려 보인다 → 초 단위로 바꾼다. 시각 계산은 `hourOfDay(tick, calendar)` (`lighting.ts:20`) → colony 시계로.
- 전투 중 콜로니 시계 정지: (해석) 낮/밤 주변광은 colony 시계를 따르므로 전투 중 멈춘다. 총구 섬광·흔들림은 real 프레임 시각을 따른다.
- 순수 → 제자리 mutate: 위 참조 동일성 캐시 2곳은 **버전 번호/dirty 카운터**로 바꿔야 한다. prev/curr 보간은 이전 위치 복사본이 있어야 한다.
- 저장 형식: 렌더는 저장하지 않는다. `Map`·`WeakMap`은 렌더 지역에서만 쓴다(문제 없음).
### 테스트
- 그대로/고쳐 쓸 것: `projection.test.ts`(7), `camera.test.ts`(23), `gestures.test.ts`(22), `interpolate.test.ts`(4), `gl/lighting.test.ts`(15, 변동 구역 — 보류).
- 버림: `renderer`·`visuals`·`look`·`combatRender`·`units`·`lod`·`fortRender`·`structureHpBars`·`glRenderer`·`glWorld`·`visualUpgrade` 테스트(옛 그림·옛 상태 모양).
### 크기·위험: 큼 — 위험: 캐시·보간이 "매 틱 새 객체" 전제라 그대로 옮기면 화면이 조용히 멈춘다.

---

## 계층 위반 목록 (ARCH-01 · 안티패턴 7)

| # | 점검 | 결과 | 근거 |
|---|---|---|---|
| 1 | `src/sim`·`src/data`가 `src/ui`/`render`/`app`/`host`/`platform`을 import | **0건** | grep 결과 없음. 정적 검사 `src/arch.test.ts:69, 168` |
| 2 | `src/sim`의 DOM·타이머·저장소 API | **0건**(주석 속 "window" 단어만) | `src/arch.test.ts:63` |
| 3 | UI/렌더/앱의 월드 필드 대입(`world.x = …`, `+=`, `delete`) | **0건** | grep 패턴 `\b(world\|w\|state\|currWorld\|…)\.…\s*=` 비테스트 결과 없음 |
| 4 | UI/렌더/앱의 월드 배열 제자리 변경(`push/splice/sort/reverse/fill`) | **0건** | `.sort` 12곳 모두 지역 배열(`src/ui/alerts.ts:123`, `src/ui/powerTemp.ts:264`, `src/render/renderer.ts:378` 등) |
| 5 | 명령 대신 시뮬 진행 함수 직접 호출 | **0건** — `stepWorld`는 호스트만 | `src/host/host.ts:2`, `src/host/runtime.ts:14`. 정적 검사 `src/arch.test.ts:178` |
| 6 | 세션 교체(`replaceWorld`) | 6곳, 모두 불러오기·가져오기·새 맵·프리셋·시작 확정 | `src/app/hooks/useSaveSlots.ts:94, 125, 136, 146`, `src/app/hooks/useGameSession.ts:440`, `src/app/App.tsx:186`. 호스트 계약상 허용(`src/host/types.ts:7-9`) |
| 7 | 시작 단계 상태 함수 직접 호출(명령 로그 밖) | 5종 | `createStartDraft`·`rerollStartDraft`·`toggleStartLock` (`useGameSession.ts:216, 349, 353, 368`), `confirmStartDraft` (`App.tsx:185`), `createRaidPresetWorld` (`useGameSession.ts:138, 439`). 위반은 아니고 재현(리플레이) 범위 밖 |
| 8 | UI가 게임 규칙을 계산해 명령에 실음 | 1종(명세 `AST-03`이 지시) | 스펠 조준 `spellCommand` (`src/ui/combatHud.ts:402-470`), 줌 의존 스냅 (`src/app/hooks/useCombatHud.ts:344-346`). 변동 구역 — 보류 |
| 9 | UI가 시뮬 규칙을 복제(표시용) | 5곳 | 카드 1 "발견" 참조(`act1.ts:75`, `TradeSheet.tsx:27-29`, `selection.ts:162`, `needsFoodStatus.ts:38`, `colonyHub.ts:107-108`) |
| 10 | 플랫폼 API(IndexedDB·AudioContext·vibrate·localStorage)를 포트 밖에서 호출 | **0건** | grep 결과 없음. `src/arch.test.ts:217` |
| 11 | 한글 표시 문자열이 카탈로그 밖에 있음(ARCH-17) | **0건**(`src/ui`·`src/render`·`src/app`·`src/sim`) | grep·python 검사 결과 0건. `src/arch.test.ts:208` |

- 빈틈: `src/arch.test.ts`는 "UI가 월드에 대입하지 않는다"를 정적으로 검사하지 않는다. 대신 개별 테스트의 불변 검사(UI 8파일 + 렌더 2파일, 34곳)가 지킨다.

---

## PR #69 (`77409c6`, 부모 `0c7f38f`) UI·렌더 변경 점검

- 범위: `git diff --stat 0c7f38f 77409c6 -- src/ui src/render src/app index.html public docs/UX_V1.md` → **49파일 +1,770 / −157**. `index.html`·`public` 변경 없음.
- 커밋 메시지: "GL viewport-audit PASS(357/0)", "디렉터 결정(2026-12-19): … Antigravity 독립 검수(REV-07) 생략". **이번 분석에서 viewport-audit을 다시 돌리지는 않았다.**

### 1) 통합 경보 HUD (`WRP-01`~`04`)
- 구현: `crisisChips` (`src/ui/alerts.ts:203-220`) / 칩 렌더 (`src/ui/hud/CauseChips.tsx:28-60, 147-178`) / 연결 (`src/app/App.tsx:325-331`).
- 명세 대조:
  - 식량 집계 범위(해치 + 바닥·랙 전부)가 `WRP-02` 본문과 같다(`alerts.ts:206-212`). 임계값은 `viewConfig.alerts.foodCrisisMealsPerColonist`에서 온다(하드코딩 없음).
  - 전력 `shedCount > 0 && stored <= 0`이 `WRP-03`과 같다(`alerts.ts:213-218`).
  - 상태 칩 순서 사물함 → 성문 → 식량 → 전력 → 중계기 → 상단이 `WRP-01`과 같다(`CauseChips.tsx:43-50`, `alerts.ts:212-218`, `act1.ts:20-37`).
  - 순수 조회라 `WRP-04` 충족.
- 테스트: `src/ui/act1WrapUi.test.ts` (it 8: 식량 2·전력 3·°C 1·궤도 툴팁 2).
- 문제(낮음):
  - 칩 컴포넌트 4벌 복붙(`CauseChips.tsx:147, 180, 213, 242`).
  - 상태 칩 아이콘 ID 인라인(`:173, 206, 236`).
  - 타입 주석 위치가 어긋났다 — `/** 개편 R5 WLD-213 … */`가 `GateWarningUiApi` 위에 붙어 있다(`src/ui/types/alerts.ts:69`).
  - 같은 모듈 import 2줄(`src/app/App.tsx:20-21`).
  - `crisisChips`는 HUD 갱신마다 `getPowerSummary`를 다시 계산한다(`App.tsx:326`, 메모 없음, HUD 발행은 throttle됨).

### 2) GL 방 조명 / 전투 암전 (`WRP-20`~`22`) — 변동 구역: 건강만
- 방 조명 `src/render/gl/drawList.ts:398-433`: 공식·config·결정론이 명세와 같다.
  - 테스트 `src/render/gl/glRenderer.test.ts:1046-1064`은 **개수만 확인**한다. 등 위치 공식과 `lightGain` 곱은 검사하지 않는다.
  - 등 블롭을 반경 일치로 식별하므로(`:1049`) 같은 반경의 다른 블롭이 생기면 깨진다.
  - 매 프레임 전체 맵 순회(`:408`).
- 암전 `src/render/juice.ts:194-196, 248-260`: config `juiceConfig.ts:80-82`에서 값을 읽는다. 테스트 `glRenderer.test.ts:1066-1081`. 이벤트를 `as never`로 캐스팅해 페이로드 타입 검사를 우회한다(`:1073, 1079`).
- 스펠 연출 연결(R6): `juice.ts:148-165`, `visuals/combat.ts:225`, `audioCues.ts:5-11`. 새 스펠 3종은 옛 효과음 2종을 다시 쓴다(`empPulse/emergencyReinforce → 'empWeak'`, `rampartPulse → 'empStrong'`).

### 3) HUD 마감·R7 교역·R6 전투 HUD
- 교역 시트 `src/ui/sheets/TradeSheet.tsx`(신규 124줄)와 `src/ui/act1.ts`(신규 100줄):
  - 특송 가격·총액이 시뮬과 중복된다(`act1.ts:75` ↔ `caravan.ts:132`, `TradeSheet.tsx:27-29` ↔ `caravan.ts:131`).
  - 수량 상한 `99` 하드코딩(`:98, 100`).
  - 특송 `[−][+]` 버튼에는 `data-*` 측정 속성이 없다(교역 쪽 버튼에는 있다). 시트 전용 viewport-audit 상태가 없다는 점은 `UX_V1.md:244`가 스스로 "후속"으로 적었다.
- 줌 기본값 `?? 20` 추가(`App.tsx:94`, `useCombatHud.ts:344`).
- 내정 설비 시트 → 전투 HUD 모듈 결합 추가(`powerTemp.ts:7`).
- 큰 파일 증가: `combatHud.ts` +160 → 583줄, `App.tsx` +42 → 550, `TargetSheet.tsx` +58 → 801, `CauseChips.tsx` +119, `styles.css` +103 → 2,000.

### 4) `docs/UX_V1.md` §B 갱신 (REV-08)
- **충족**:
  - 현재 단계 문구에 R6·R7·R8을 더했다(`docs/UX_V1.md:178`).
  - R6/R7/R8 반영 메모 3단락을 넣었다(`:240-244`).
  - 상태 열을 갱신했다: `P1b-02`(R7), `P1b-03`(R6·R8), `P1c-01`(미착수 → 부분), `P1c-02`(연대기 폐기) (`:268-271`).
- **빠진 것(낮음)**: `PR` 열이 일부 갱신되지 않았다. `P1b-02`는 `#38, PR-W3-3B` 그대로(R7 없음, `:268`), `P1b-03`은 `#38, PR-W3-3B, 전투 HUD v4` 그대로(R6·R8 없음, `:269`). 규칙은 "`상태`와 `PR` 열을 갱신한다"이다(`UX_V1.md` §B 머리 인용문). `#69` 번호는 문서 어디에도 없다.

### 5) 죽은 코드·하드코딩 요약(PR #69 분)
- 죽은 코드: 타입 일치 확인용 `_crisisApi` (`alerts.ts:222-223`). 그 밖에 이번 PR이 만든 미사용 export는 찾지 못했다.
- 하드코딩: `?? 20` ×2, `0.1`, `99` ×2, 아이콘 크기 리터럴, 조준 링 굵기 `3 : 2.5`(기존 패턴 확장).

---

## 재사용 가치가 있는 순수 로직 (UI와 무관)

| 위치 | 내용 | 판정 | 비고 |
|---|---|---|---|
| `src/ui/i18n/**` (1,924줄) + `src/ui/i18n/types/keys.ts`·`sheets.ts` + `src/ui/hudModel.ts:51` `formatTemplate` + `src/ui/catalog.test.ts`(42) | ARCH-17 카탈로그 구조: 키 목록 상수 → 타입 → ko 카탈로그, 완전성 테스트 | **손봐서 옮김** (구조) / 문구 **다시 씀** | 키가 옛 기능(사물함·방벽·스펠 등)에 묶여 있다 |
| `src/ui/icons.ts` (633줄, 아이콘 125개) + `Icon.tsx` | SVG 경로 아이콘 카탈로그 | 구조 **손봐서 옮김** / 그림은 디렉터 결정 | 최소 그래픽 방침에서 다시 쓸지는 디렉터가 정한다 |
| `src/ui/hudModel.ts` (104) | 3색 신호등(`resourceSignal`), 시계 문자열, 배속 순환(`nextSpeed`), 정착민 고르기(`pickColonist`) | **손봐서 옮김** | `ViewConfig` 임계값 주입 |
| `src/ui/selection.ts:32-82` | 드래그 사각형·둘레, 타일 합치기·토글·맵 자르기 | **그대로 옮김**(기하 부분) | `previewTiles`(`:105`)는 드라이런 패턴 → 새 엔진에선 검증 함수 필요 |
| `src/ui/buildEdit.ts` (301) | 배치 고스트 "2배 중심" 회전 수학, 직선 도구(연장·축 잠금·줄 선택·제거) | **손봐서 옮김** | `VIEW_CONFIG` 직접 import·`Dir4`를 render 타입에서 가져오는 것 정리 |
| `src/ui/escape.ts` (16), `src/ui/hub.ts` (21) | ESC 한 단계씩 되돌리기, 관리 허브 자동 일시정지/복원 명령 | **그대로 옮김**(명령 모양만) | |
| `src/ui/colonyHub.ts:112-139` 작업표 | 작업 우선순위 그리드 모델 + 칸 탭 → 다음 우선순위 명령(최대에서 최소로 순환) | **손봐서 옮김** | `'doctor'`·`'crafting'` 직접 기입(`:107-108`)은 config로 |
| `src/ui/colonyHub.ts:143-173` 재고 | 해치 + 바닥 합계, 신선도 가중 평균 % | **손봐서 옮김** | |
| `src/ui/needsFoodStatus.ts:25-47` 식량 n일 | 영양가 합 ÷ 하루 소비 → 일수 + 신호등 | **손봐서 옮김** | 하루 소비 공식(`:38`)은 시뮬 쪽 조회로 옮긴다 |
| `src/ui/alerts.ts:82-162` | 원인 키별 칩 묶기·우선순위 정렬·스와이프 숨김·긴급 시 시간 명령 | **손봐서 옮김** | 원인 키 체계(`ARCH-12`)와 함께 |
| `src/ui/alerts.ts:203` `crisisChips` | 식량·전력 위기 판정 | **손봐서 옮김** | 판정 규칙이 화면에 있다(명세 `WRP-04`가 지시). 옮길 때 위치는 (해석) 시뮬 조회가 자연스럽다 |
| `src/ui/researchMood.ts` (246) | 연구 탭·생산 탭·사기 단계 모델 | **손봐서 옮김** | 각 도메인을 옮길 때 함께 |
| `src/ui/powerTemp.ts` 내정 부분 (`powerIndicator :42`, `tempIndicator :73`, `buildingSheetModel :84`, 렌즈 `:256-305`) | 전력·온도 지표, 설비 시트 모델, 렌즈 칸 상태 | **손봐서 옮김** | 렌즈·전력 표시 규칙은 발전기·배전반(변동 구역)과 닿는 부분이 섞여 있다 |
| `src/ui/tools.ts` (59) | 도구 표(ARCH-18 데이터 주도) | **손봐서 옮김** | |
| `src/host/clock.ts` (48) + `speedGuard.ts` (40) | 고정 틱 누산기(프레임 → 정수 step + 보간 α), 느린 기기 배속 자동 하향 | **손봐서 옮김** | `tickRate` 30 기준 |
| `src/platform/**` | Storage/Audio/Haptic/Prefs 포트 + 웹 구현 | **그대로 옮김** | 효과음 ID 목록 교체 |
| `src/arch.test.ts` UI 계층 검사 | 한글·SVG·플랫폼 API·rAF·색 리터럴 위치 정적 검사 | **손봐서 옮김** | 새 저장소 위생 테스트(`src/core`·`src/sim` 대상)에 UI 쪽을 더할 때 |

---

## 디렉터 결정 필요
1. 새 게임의 플레이어 표시 문구 언어·카탈로그 방식. 새 저장소 규칙은 "코드·문서는 영어"이고, 화면 문구(한국어 카탈로그 유지 여부)는 정해지지 않았다. 옛 i18n 구조를 옮길지가 여기에 달렸다.
2. 옛 SVG 아이콘 125개를 최소 그래픽 단계에서 임시로 다시 쓸지, 새로 그릴지.
3. 렌더러를 1벌(예: 2D만 또는 GL만)로 갈지. 옛 저장소는 2D + GL 2벌을 유지했다. (화면 설계 판단이라 제안하지 않고 사실만 적는다.)
4. "전투 중" 판정과 예고 가시성 같은 전투 쪽 표시 규칙의 출처. 지금은 UI가 계산한다(`combatPhase`, `raidWarningView`, 스펠 조준 `AST-03`). 변동 구역이라 보류.

## 조사하지 못한 것
- **실행 검증 없음**: `npm test`·`viewport-audit`·브라우저 실행을 하지 않았다. PR #69의 "GL viewport-audit PASS(357/0)"는 커밋 메시지 인용일 뿐 확인하지 않았다.
- `src/ui/**/*.tsx`(약 9k줄)와 CSS(3.3k줄)는 PR #69 변경분과 grep 결과만 봤다. 컴포넌트별 접근성·누름 영역(44px)·CSS 하드코딩은 전수 확인하지 않았다.
- `src/render/visuals/*`(6.9k줄)·`gl/shaders.ts`·`gl/glWorld.ts`의 그리기 세부(셰이더 정확성, 컨텍스트 손실 복구, 메모리 해제)는 읽지 않았다.
- 미사용 export 검사는 이름 단위 grep이라, 동명 식별자가 있으면 놓치거나 잘못 셀 수 있다.
- `src/save/**`(저장 계층)와 `src/sim` 쪽 조회 함수의 성능(예: HUD 갱신마다 부르는 `getPowerSummary` 비용)은 범위 밖이라 측정하지 않았다.
- `docs/UX_V1.md` §A 규칙(`UX-01`~`16`)과 화면 구현의 전면 대조는 하지 않았다. §B 갱신 여부만 봤다.
