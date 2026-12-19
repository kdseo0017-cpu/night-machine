# S7a — 공용 기반 카드 (틱 파이프라인 · 시간/달력 · 호스트 루프 · RNG · 명령/이벤트 · 엔티티 수명주기/월드 상태)

기준: pocket-rim main `77409c6`, night-machine main `e34500b`. 두 저장소 모두 읽기만 했다. 줄 번호는 이 커밋 기준.

## 요약 (5줄)
1. 구판 기반 코드는 **건강하다**(결정론 위반 0, 모듈 전역 상태 0, 시간 척도는 거의 전부 config에서 읽음). 등급은 파이프라인 B · 시간 B · 호스트 A · RNG B · 명령/이벤트 B · 상태 모양 B다. 다만 **새 엔진과는 구조가 다르다**: 구판은 "순수 함수 체인 + 시계 1개 + 상태 안의 TypedArray 캐시 + 상태 안의 이벤트 기록"이고, 새 엔진은 "제자리 변경 시스템 배열 + 시계 2개 + JSON-plain 상태 + 이벤트 비저장"이다.
2. 판정: 틱 파이프라인 **다시 씀**(단계 순서표는 명세로 살림) · 시간/달력 **손봐서 옮김** · 호스트 루프 **손봐서 옮김**(prev/curr 보간은 다시 씀) · RNG **버림**(새 `bindRng`가 대체함. 추첨 순서 명세와 스트림 배분 교훈만 살림) · 명령/이벤트 **손봐서 옮김**(검증 순서·거부 사유) + 디스패처는 다시 씀 · 상태 모양 **다시 씀**.
3. 가장 큰 위험 ① 지금 `WorldState`에 TypedArray가 10곳 넘게 있어서 새 엔진의 `canonicalJson`/`hashWorld`/`saveWorld`가 바로 throw한다 ② 구판 함수 하나에 전투 시계(real)와 콜로니 시계(colony)의 일이 섞여 있다(작업 진척, 출혈+회복, 사기 충격+수렴, 스토리텔러+합류+상단). 시계 배정은 디렉터가 정할 일이 많다 ③ 30 TPS × 12배속이면 초당 360 스텝으로, 구판 12배속(120 스텝)의 3배다.
4. 구판 `storyteller` 난수 스트림 하나를 날씨·습격·중계기 파·합류·상단이 함께 쓴다. ARCH-05의 "도메인별 격리" 취지와 어긋나므로, 새 엔진에서는 스트림을 나눠야 한다.
5. 새 엔진에 빈자리가 있다(메인 세션 판단 필요): 해시되지 않는 파생 캐시를 둘 곳이 없고, 틱 없이 명령만 적용하는 길(일시정지 중 배치)이 없고, 같은 틱의 이벤트를 다른 시스템이 읽는 길이 없고, 설정이 하나라도 바뀌면 기존 세이브로 `step`을 부를 때 throw한다.

---

## 카드 1. 틱 파이프라인 — 구 저장소 이름: `stepWorld` / `simulateTick` / "6단계 파이프라인"(`WLD-11`) / "25틱 실시간 층"(`WLD-165`·`WLD-180`) / "매시 버킷"(`WLD-17`)
- 범위: 추가함(공용 기반)
### 위치
- 파일:
  - `src/sim/world/step.ts` (416줄) — 진입점 `stepWorld`, 틱 1회 `simulateTick`, 캐시 재생성, 출혈, 생사 판정, 이벤트 플러시
  - `src/sim/world/hourly.ts` (21줄) — `isHourlyDue`·`isRealtimeDue` 스케줄 판정
  - `src/sim/world/realtime.ts` (200줄) — 25틱 층의 `runPower`·`runThermal`·`advanceCoolingBuffer`, 파생 `deriveRooms`·`refreshCoverage`·`manualOff`
  - `src/sim/world/events.ts` (27줄) — `appendEventLog`
  - `src/sim/world/index.ts` (24줄) — 배럴
  - `src/sim/world/create.ts` (369줄), `start.ts` (47줄) — 시작 상태(카드 6)
  - 연결: `src/sim/world/combatStep.ts` (912줄, 변동 구역. 2·3·4·5단계 전투 함수와 5단계 스토리텔러 단계), `moodWorld.ts:103` `advanceMorale`, `needsWorld.ts`, `farmFood.ts` `runFoodBucket`, `actions.ts` `runColonistActions`, `jobs.ts` `assignJobs`
- 주요 함수: `stepWorld` (`step.ts:386`), `simulateTick` (`step.ts:282`), `rebuildDerivedCaches` (`step.ts:191`), `runTempBucket` (`step.ts:263`), `advanceBleeding` (`step.ts:70`), `refreshLifeStates` (`step.ts:112`), `flushEvents` (`step.ts:368`), `resolveCombatOutcomes` (`combatStep.ts:802`), `runStorytellerStage` (`combatStep.ts:750`)
- config: `src/data/worldConfig.ts:43` `ticksPerGameHour 375` · `:44` `hourlyOffsets { power 0, temp 75, food 150, needsMood 225, storyteller 300 }` · `:46` `realtime { ticksPerStep 25, offsets { power 0, thermal 5, morale 10 } }` · `:47` `eventLog { maxEntries 200, maxAgeHours 24 }`
- 테스트: `src/sim/world/hourly.test.ts` (23개), `realtime.test.ts` (21개), `commands.test.ts` (35개, 틱·일시정지·배속 포함), `world.test.ts` (27개), `scenario.test.ts` (4개 — `:238` 같은 시드+같은 명령이면 월드·이벤트가 같다, `:225~236` 세이브→로드 뒤에도 똑같이 진행)
- 명세: `docs/spec/world.md` `WLD-10`·`11`·`14`·`17`·`18`·`19` (`world.md:90~110`), 개편 R0 `WLD-165` (`world.md:663`), 개편 R2 `docs/spec/realtime.md` `WLD-180` (`realtime.md:7~19`), `docs/ARCHITECTURE.md` `ARCH-04` (`:66~71`), `ARCH-06` (`:76~82`)

### 구판 단계 순서와 주기 (코드 기준)
| # | 구판 단계 | 주기 | 근거 | 변동 구역? | 새 엔진 시스템 후보 (해석) | 시계 (해석) |
|---|---|---|---|---|---|---|
| 0 | 바닥 수면자 스냅샷(MOOD-17) | 매 스텝 | `step.ts:388` | — | 명령 핸들러 뒤처리 | — |
| 1 | `applyCommands` 48종. 스위치 명령이 있었고 이번 틱이 적분 틱이 아니면 전력 `dispatchOnly`를 1회 | 매 스텝 | `step.ts:389`, `commands.ts:37~233`, `:227~231` | 일부 | `CommandHandlers` + 전력 재평가 플래그 | 시계와 무관 |
| 1′ | `paused`면 이벤트만 플러시하고 tick은 그대로 | — | `step.ts:393~404` | — | 호스트가 `step`을 부르지 않음 (해석) | — |
| 2a | `rebuildDerivedCaches`(dirty일 때): 방·`roomFormed`, nav, 전력망, 선반 색인, 작물·수동 OFF 정리, 안전 구역, `fortCache`, 기능실·조명·hvac, `combatNav` 폐기 | dirty일 때 | `step.ts:290`, `:191~261` | 안전 구역·fortCache는 경계 | `caches` | real |
| 2b | hvac dirty → `refreshCoverage` | dirty일 때 | `step.ts:293` | — | `caches` | real |
| 2c | temp 버킷 → `runTempBucket`(날씨 굴림, `storyteller` 스트림). 아니면 예보 전환 때 커버 갱신 | 375틱(오프셋 75) | `step.ts:294~296`, `:263~280` | — | `weather` | **결정 필요** |
| 2d | power → `runPower('integrate')` + `advanceCoolingBuffer` | 25틱(오프셋 0) | `step.ts:297`, `realtime.ts:71~149` | 입력 `combatPowerMode`(`realtime.ts:114`) | `power` | real (새 엔진 문서가 전력=real로 명시, `night-machine/src/core/types.ts:6~10`) |
| 2e | thermal → `runThermal`(타일 잔열 + 정착민 기후 노출) | 25틱(오프셋 5) | `step.ts:298`, `realtime.ts:168~189` | — | `thermal` | **결정 필요** |
| 2f | food 버킷 → `runFoodBucket`(작물·베리 재생·부패) | 375틱(오프셋 150) | `step.ts:301` | — | `food` | colony |
| 2g | `refreshCombatNav` | 매 틱(습격 중) | `step.ts:304` | **변동** | 보류 | real |
| 3a | `runEnemyPhase`(적 FSM) | 매 틱 | `step.ts:307` | **변동** | 보류 | real |
| 3b | `runColonistCombatMoves`(환복·슬롯·대피 이동) | 매 틱 | `step.ts:308` | **변동** | 보류 | real |
| 3c | `releaseDebrisFrozenJobs`(습격 중 잔해 작업 해제) | 매 틱 | `step.ts:312`, `:157~169` | 경계 | `jobs` 안 | real |
| 3d | `assignJobs`(욕구 선점 포함) | 매 틱 | `step.ts:315` | — | `jobs` | **결정 필요** |
| 3e | `enforceEvacuation` | 매 틱 | `step.ts:316` | **변동** | 보류 | real |
| 4a | 정착민별 `runColonistActions`(이동 + 작업 진척·식사·조리·연구·운반). 단계 시작 스냅샷 `stageStart` 사용 | 매 틱 | `step.ts:320~326` | — | `actions` → 이동과 작업 종류별로 분리 필요 | **분할·결정 필요** |
| 4b | `syncCarriedPatients` | 매 틱 | `step.ts:328` | — | `actions` | real |
| 4c | `clearOffRampartCover`, `advanceSelfTend` | 매 틱 | `step.ts:331~332` | **변동** | 보류 | real |
| 4d | `runShotPhase` | 매 틱 | `step.ts:335` | **변동** | 보류 | real |
| 4e | 정착민 `advanceBleeding`(출혈 + 침대 회복, h = 1/375). 적 `advanceEnemyBleeding` | 매 틱 | `step.ts:338~339`, `:70~98` | 적 쪽만 변동 | `health` — 출혈과 회복 분리 필요 | 출혈 real / 회복 **결정 필요** |
| 4f | `advanceNeedsWorld` + `overworkWarning`(틱 시작 값과 비교) | 매 틱 | `step.ts:342~349` | — | `needs` | colony |
| 5a | `refreshLifeStates`(행동불능·`colonyDefeated`) | 매 틱 | `step.ts:352`, `:112~155` | — | `life` | real |
| 5b | `resolveCombatOutcomes`: 적 사망·퇴각·전리품·습격 종료 → `advanceRelay`(`combatStep.ts:865`) → `runStorytellerStage`(`:866`. 375틱 오프셋 300: 스토리텔러 매시 → 합류 `:774` → 상단 `:775` → 경보 → 습격 발진) → 연막 만료 | 매 틱 + 375틱 | `step.ts:355`, `combatStep.ts:802~` | **혼합**(전투와 내정) | `combatOutcomes`(보류) / `relay` / `storyteller`(보류) / `recruitment` / `caravan`으로 분리 | 전투 real / 나머지 **결정 필요** |
| 5c | `recordEndedFloorSleeps`, `advanceMorale`(25틱 오프셋 10의 수렴 + **이번 틱 이벤트** `enemyKilled`·`raidEnded`의 충격) | 25틱 + 이벤트 | `step.ts:357~358`, `moodWorld.ts:103~136` | 경계 | `morale` | **결정 필요** |
| 6 | `rebuildDerivedCaches` 재실행 → `tick + 1` | 매 틱 | `step.ts:362~364` | — | `caches`(끝) | real |
| 6′ | `flushEvents`: `nextEventSeq`로 id를 매기고 `eventLog`에 붙임(24h·200건 가지치기) | 매 스텝 | `step.ts:368~383`, `events.ts:12~27` | — | 엔진은 이벤트를 반환만 함(저장 안 함) | — |
| + | `debugSkipTicks` n틱 추가 | — | `step.ts:406~413` | — | 도구/호스트 루프로 이동 (해석) | — |

### 의존
- 다른 도메인: 단계마다 `health`·`map`·`power`·`temp`·`orders`·`mood`·`needs`·`food`·`storyteller`·`combat`의 순수 함수를 부른다(`step.ts:1~45` import 목록). 사실상 모든 도메인이 이 한 파일에서 모인다.
- UI/렌더: 없음(ARCH-01 지킴). `src/host/host.ts:61`만 `stepWorld`를 부른다.
- 변동 구역 경계: `combat.raid !== null`(`step.ts:158`), `combatPowerMode` → 전력 배분(`realtime.ts:114`), 이번 틱 `enemyKilled`·`raidEnded` → 사기(`moodWorld.ts:106~107`), `isDrafted` → 작업 할당 제외(`jobs.ts:33`), 스토리텔러 단계 안의 합류·상단(`combatStep.ts:774~775`).
### 건강
- 등급: **B** — 결정론적이고 순서가 하나로 고정돼 있으며 테스트도 촘촘하다. 대신 전투와 내정이 한 함수에 섞여 있고, 문서와 코드가 몇 군데 어긋나며, 틱 안에서 이벤트를 메시지 통로로 쓴다.
- 발견:
  - (중간, 구조) 내정 기능이 변동 구역 함수 안에서 돈다: 합류·상단·중계기 진행이 `resolveCombatOutcomes`/`runStorytellerStage` 안에 있다(`combatStep.ts:865~866`, `:774~775`). 전투 설계가 바뀌면 함께 흔들린다.
  - (중간, 새 엔진 적합성) **틱 안 이벤트 버스**: `advanceMorale`이 같은 틱의 이벤트 배열을 읽는다(`moodWorld.ts:106~107`). 시뮬 로직이 저장된 `eventLog`를 읽는 곳도 있다(`gait.ts:50` `isRaidWarningIssued`). 새 엔진에는 이벤트를 읽는 API가 없고 이벤트를 저장하지도 않는다(`night-machine/docs/ARCHITECTURE.md:31`).
  - (중간, 새 엔진 적합성) **틱 시작 스냅샷 의존**: `floorSleepingBefore`(`step.ts:287`), `stageStart`(`step.ts:320`, WLD-203 같은 틱 일괄 판정), 틱 시작 `world`와 비교하는 탈진 경보(`step.ts:346`), `advanceMorale(world, result, …)`(`step.ts:358`). 모두 불변 객체라서 참조만으로 공짜인 구조다. 제자리 변경으로 바꾸면 명시적으로 복사해야 한다.
  - (낮음, 문서 어긋남) ARCH-06 3단계는 "정착민 작업 할당 → 적 AI"(`docs/ARCHITECTURE.md:80`)인데 코드는 적 FSM이 먼저다(`step.ts:307` → `:315`). ARCH-06 4단계는 "이동 → 사격 → 작업 진척"(`:81`)인데 코드는 이동과 작업 진척을 같이 한 뒤 사격한다(`step.ts:320~326` → `:335`). `WLD-11`(`world.md:92`)에는 아직 "매시 전력 버킷 `runPowerHour`"라고 적혀 있다(개편 R2 이후 25틱 적분 — `realtime.md` WLD-180이 우선).
  - (낮음, 죽은 config) `hourlyOffsets.power`·`hourlyOffsets.needsMood`(`worldConfig.ts:44`)를 부르는 곳이 없다. `isHourlyDue` 호출은 temp·food·storyteller뿐이다(`step.ts:294`, `:301`, `combatStep.ts:753`). 그런데 테스트가 두 값을 고정하고 있다(`world.test.ts:122`).
  - (낮음, 테스트 빈칸) WLD-180 "같은 틱에 조작 여러 개 또는 배속 묶음이어도 적분 횟수 동일"(`realtime.md:10~11`)을 직접 검사하는 테스트가 없다(테스트에서 `dispatchOnly` grep 결과 0건).
  - (낮음) `applyCommands`의 `switch`에 `never` 완전성 검사가 없다(`commands.ts:47~224`). 지금은 48종이 모두 처리된다(타입 목록과 `case` 목록을 대조해 확인).
  - (참고) PR #69(독립 검수 생략)가 `step.ts`에 22줄을 바꿨다(안전 구역·fortCache 재생성, 엄폐·지혈 단계 — `git show 77409c6 -- src/sim/world/step.ts`).
  - 비결정·전역 없음: `src/sim`에 `Math.random`·`Date.now`·`performance.now`가 없고(주석 1줄뿐), 모듈 수준 `let`이나 `new Map/Set` 캐시도 없다(grep).
### 판정: **다시 씀** — 단계 순서(명령 → dirty 캐시 → 25틱 → 375틱 → AI → 행동 → 평가 → 캐시)는 명세로 그대로 살린다. 코드는 60개 넘는 필드를 가진 `WorldState` 위의 순수 함수 체인이고 전투 단계가 사이사이 끼어 있다. 그래서 `System[]`(id·clock·update)로 다시 짜야 한다.
### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 버킷 판정 `tick % 375 === offset`과 `tick % 25 === offset`(`hourly.ts:11~21`)을 시스템 안의 "선택한 시계의 틱 % N" 판정으로 바꾼다. N은 30 TPS 기준으로 다시 계산한다(카드 2).
- RNG: 날씨 굴림을 `storyteller`에서 분리한다(카드 4).
- 시계: 위 표의 "결정 필요" 칸. `colony` 시스템은 전투 중 통째로 건너뛰므로(`night-machine/src/core/sim.ts:92`), 한 함수에 real 일과 colony 일이 섞인 곳(4a·4e·5b·5c)은 먼저 쪼개야 한다.
- 명령/이벤트: 1단계는 엔진의 핸들러 루프(`sim.ts:71~84`)로 간다. 1′·`debugSkipTicks`는 엔진 밖으로 뺀다. 6′의 id·`eventLog`는 엔진에 자리가 없다(카드 5).
- 저장: 2a의 파생 캐시는 해시되는 `world.state` 밖에 있어야 한다(카드 6).
- 제자리 변경: 위 "스냅샷 의존" 4곳은 명시적으로 복사한다. 같은 틱 이벤트 읽기는 상태 플래그로 바꾼다. 예를 들어 이번 틱 처치 수, 습격 종료 틱을 `state`에 남긴다 (해석).
### 테스트
- 그대로 쓸 것: 없음(전부 `stepWorld`/`WorldState` API에 묶여 있다).
- 고쳐 쓸 것: `scenario.test.ts:238`(같은 시드 → 같은 결과)과 `:225~236`(세이브 → 로드 연속성)은 새 엔진의 `tools/determinism.ts`·`core.test.ts:68~104`와 겹치므로, 게임 명령 스크립트만 옮긴다. `hourly.test.ts` WLD-17/165 버킷 성질 테스트(`:47~121`)는 시계별 버킷 헬퍼에 맞춰 고쳐 쓴다.
- 다시 써야 할 것: `commands.test.ts:115` "ARCH-03 an idle tick keeps unchanged tables by reference" 같은 참조 동일성 검사. 제자리 변경에서는 의미가 없으니 해시 비교로 바꾼다.
### 크기·위험: **큼** — 모든 도메인이 이 한 곳에서 모이고, real/colony로 쪼개려면 행동·건강·사기·스토리텔러 함수 내부를 손대야 한다. 위험: 순서를 옮기다 생기는 미세 차이(예: 적 FSM과 작업 할당의 순서)를 잡아 줄 테스트가 구판 API에 묶여 있다.
### 내정 → 전투 최소 인터페이스 (지금 코드가 실제로 쓰는 경계를 일반화)
- `isCombatActive(): boolean` — 지금은 `combat.raid !== null`(`step.ts:158`, `gait.ts:55`, `act1World.ts:98`, `jobCandidates.ts:569`, `moodWorld.ts:28`). 새 엔진은 `state.combat`으로 콜로니 시계를 멈춘다(`night-machine/src/sim/types.ts:27`, `sim.ts:88`).
- `pawnUnavailable(id) / isDrafted(id): boolean` — `jobs.ts:33`, `jobNeeds.ts:128`, `jobCandidates.ts:836`
- `evacuationZone(): tiles | null` — `jobCandidates.ts:836`
- `combatPowerOverride: boolean`(전력 배분 입력) — `realtime.ts:114`
- `isDebrisFrozen(tile)`·`isBlueprintDebrisFrozen(key)` — `step.ts:164~165`
- 전투 쪽에서 오는 이벤트: `enemyKilled`·`raidEnded`(사기 충격, `moodWorld.ts:106~107`), `raidWarning` 발행 여부(`gait.ts:50`), `structureDestroyed` → 맵 dirty → 캐시 재생성
- 내정이 전투에 넘기는 값: 맵·nav·전력망 캐시, 정착민 위치·체력, 전력 공급 요약(`combatStep.ts:756`)
- 내정이 필요로 하는 "매시 훅": 지금 합류·상단은 스토리텔러 단계에 얹혀 있다(`combatStep.ts:774~775`). 습격 스케줄과 무관하게 돌 자리가 필요하다.
### 디렉터 결정 필요
- 위 표의 "결정 필요" 단계를 전투 중에 어느 시계로 돌릴지(끝의 목록 D3).

---

## 카드 2. 시간 · 달력 · 배속 (시뮬 쪽) — 구 저장소 이름: `calendar.ts`(`getGameTime`·`hourOfDay`·`ticksPerGameDay`), `hourly.ts`, `WorldConfig.ticksPerGameHour`·`ticksPerRealSecond1x`·`speedOptions`
- 범위: 추가함(공용 기반)
### 위치
- 파일: `src/sim/world/calendar.ts` (36줄) — WLD-16/164 달력. `src/sim/world/hourly.ts` (21줄) — 버킷. `src/sim/world/speeds.ts` (48줄) — **배속이 아니라** 작업·이동 속도 공식(`getWorkSpeed` `speeds.ts:9`, `getGaitTilesPerTick` `:14`, `getMoveSpeed` `:22`). `src/sim/world/types/config.ts:33~103`
- 주요 함수: `ticksPerGameDay` (`calendar.ts:11`), `getGameTime` (`:16`), `hourOfDay` (`:31`), `isHourlyDue` (`hourly.ts:11`), `isRealtimeDue` (`hourly.ts:19`)
- config: `worldConfig.ts:43` 375 · `:46` 25 · `:48` `hoursPerGameDay 24` · `:49` `startHour 6` · `:50` `ticksPerRealSecond1x 10` · `:52` `speedOptions [1,3,6,12]`
- 테스트: `hourly.test.ts:47~121`(WLD-165·164·17), `world.test.ts:88`, `:121`, `:443~470`(WLD-16 3개)
- 명세: `WLD-15`·`16`·`17`(`world.md:101~108`), `WLD-164`·`165`(`world.md:662~663`), `ARCH-04`(`ARCHITECTURE.md:66~71`)
### 10 TPS · 9.6초 · 375틱 가정이 박힌 곳
- **리터럴은 config에만 있다**: `worldConfig.ts:43`(375), `:46`(25 / 0·5·10), `:44`(오프셋), `:50`(10). 시뮬 코드는 `config.world.ticksPerGameHour`를 104곳에서 읽는다(테스트·타입 제외 grep). `375`라는 리터럴은 주석에만 있다(`types/config.ts:31,43,46,59`, `hourly.ts:5`).
- **틱 단위 밸런스 키가 많다**: `workTicks`(buildConfig 약 30곳, mapConfig 6, foodConfig 4 + `sowWorkTicks`·`harvestWorkTicks`, powerConfig 1, combatWorldConfig 3), `eatTicksPerUnit`(`needsConfig.ts:97`), `baseTilesPerTick`(`movementConfig.ts:18`), `climbTicks`·`descendTicks`(`movementConfig.ts:36~37`), `storage.cooldownTicks {15, 60}`(`worldConfig.ts:59`), `gearSwapTicks`·`gearReturnTicks`·`leverTicks`(`combatWorldConfig.ts:23~27`, 변동), 전투 `cycleTicks`·`disruptTicks`·`cooldownTicks`·`stunTicks` 등(`combatConfig.ts:74~327`, 변동). 시간·일 단위 키도 약 82개 있고, 이들은 `ticksPerGameHour`로 환산된다(`src/data` grep).
- **"1× 실초" 개념이 시뮬에 들어와 있다**: `ticksPerRealSecond1x`를 스토리텔러 감지 예고(`storyteller/compose.ts:100`), 전투 deps(`combatStep.ts:114`), 습격 프리셋(`raidPreset.ts:317~333`)이 쓴다. 모두 변동 구역이다.
- **절대 틱 타임스탬프가 상태에 많다(시계 1개 전제)**: `berryRegrowByTile` 값(`state.ts:294`, `actionWorkLabor.ts:102`), `tileModulePower.restartTick`(`state.ts:312~315`), 사기 기억 만료(`mood/mood.ts:43`), `moraleEvents.*UntilTick`(`moodWorld.ts:111~120`), 상단 `departTick`(`caravan.ts:60`), 합류 `nextJoinTick`(`create.ts:155`), 중계기 진행(`relay.ts:14`), `edgeWait.readyAtTick`(`entities.ts:87`), 적 `stunnedUntilTick`·`slowedUntilTick`(`state.ts:106~108`, 변동), 주문 쿨다운 `spellReadyAtTick`(변동).
- 25틱 층은 `ticksPerGameHour % ticksPerStep === 0`을 전제로 한다(`types/config.ts:46`, `hourly.test.ts:50`). 적분 시간 h = 25/375(`realtime.ts:137`, `:169`).
### 의존
- 달력 `hourOfDay`를 쓰는 곳: 전력 배분(태양광·조명, `realtime.ts:105`), 야간 어둠 작업 배율(`realtime.ts:197`), GL 조명(`WLD-164`, 렌더). 호스트 달력은 시뮬 공식을 재사용한다(`src/host/calendar.ts:5~13`).
- 변동 구역 경계: 어둠·조명 규칙(변동)이 `hourOfDay`에 기댄다.
### 건강
- 등급: **B** — 매개변수화가 잘 돼 있고 테스트도 있다. 문제는 죽은 키, 낡은 주석, 틱 단위 키가 넓게 퍼진 점이다.
- 발견:
  - (낮음, 죽은 config) `hourlyOffsets.power`·`needsMood`(카드 1과 같은 항목).
  - (낮음, 낡은 주석) `worldConfig.ts:45` "interface only in R0", `types/config.ts:37` "nothing calls them in R0", `hourly.test.ts:47` describe "(interface only)". 실제로는 R2·R4부터 호출한다(`step.ts:297~298`, `moodWorld.ts:105`).
  - (낮음, 명세 어긋남) `WLD-17` 본문 "현재 사용: power·temp·food·needsMood"(`world.md:105`)가 현행과 다르다.
### 판정: **손봐서 옮김** — `getGameTime`·`hourOfDay`는 작은 순수 함수다. 입력을 "틱"에서 "콜로니 초(또는 colonyTick)"로 바꾸고 `secondsPerGameHour` 같은 비율 키를 둔다 (해석). 버킷 헬퍼는 몇 줄이면 다시 쓴다. `speeds.ts`는 순수 공식이라 거의 그대로 쓸 수 있지만, `baseTilesPerTick`은 칸/초로 바꿔야 한다(이동 카드 소관).
### 새 엔진에 맞추려면 바꿀 것
- 시간 척도 대응 (해석, **값은 디렉터 결정**):

| 구판 | 값 | 새 엔진 (30틱/초, 초 단위 시계) |
|---|---|---|
| 1틱 | 1× 실시간 0.1초 = 게임 9.6초 | 1/30초. "게임 초"는 따로 없다 — config 비율로만 표현 |
| 게임 1시간 | 375틱 = 1× 37.5초 | colony 시계 X초 (구판 감각을 유지하면 37.5초 = 1,125틱) |
| 게임 1일 | 9,000틱 = 1× 15분 | 24 × X초 |
| 25틱 실시간 층 | 1× 2.5초 | 실시간 길이를 유지하면 75틱 |
| 배속 1/3/6/12 | 초당 10/30/60/120 스텝 | 그대로 유지하면 초당 30/90/180/360 스텝 |

- 틱 단위 키(약 90개)를 실시간 길이 유지로 바꿀지(×3), 초 단위 키로 바꿀지 정해야 한다 (해석: 새 엔진 규약상 초 단위가 자연스럽다).
- 절대 타임스탬프마다 어느 시계(`clock.tick` 또는 `clock.colonyTick`)로 잴지 정해야 한다. 서로 다른 시계끼리 비교하면 전투로 시계가 멈출 때 버그가 된다.
- 달력(`hourOfDay`)을 colony 시계에 묶으면 전투 중에 해가 멈춘다. real 시계에 묶으면 전투 중에도 밤이 온다 → 디렉터 결정(D3).
### 테스트
- 고쳐 쓸 것: `world.test.ts:443~470` WLD-16 달력 3개, `hourly.test.ts:79~93` WLD-164(시계 단위만 바꾸면 된다).
- 버릴 것: `world.test.ts:121~130`(죽은 오프셋 고정).
### 크기·위험: **중간** — 코드는 작다. 다만 틱·시간 단위 config 약 170개 키의 환산과 타임스탬프별 시계 배정이 여러 도메인에 걸쳐 있다. 위험: 환산 실수가 밸런스 회귀로 조용히 나타난다.
### 디렉터 결정 필요
- D1 게임 1시간·1일의 길이(실초), D2 배속 단계와 일시정지 존재 여부.

---

## 카드 3. 호스트 루프 — 구 저장소 이름: `src/host`(`advanceClock`·`advanceHost`·`createGameRuntime`·`updateSpeedGuard`·`autosaveDue`·`hitStop`)
- 범위: 추가함(공용 기반)
### 위치
- 파일 (테스트 제외 537줄): `src/host/clock.ts` (48) — 고정 틱 누산기, `host.ts` (76) — 순수 호스트 상태와 prev/curr, `runtime.ts` (185) — rAF 루프·명령 큐·리스너·자동 저장·히트스톱, `speedGuard.ts` (40), `calendar.ts` (24), `types.ts` (158). `src/platform/**`에는 루프 코드가 없다(rAF는 `src/app/hooks/useGameSession.ts:145`에서 주입).
- 주요 함수: `advanceClock` (`clock.ts:19~37` — `deltaTicks = dt × ticksPerSecond1x × speed / 1000`, 프레임 델타 상한 `:30`), `hitStopFrameDelta` (`clock.ts:45`), `advanceHost` (`host.ts:16~76` — 명령은 그 프레임 첫 스텝에만 `:61`, `prevWorld = world` `:62`, 일시정지 중 명령은 틱 없는 1스텝 `:26~48`), `createGameRuntime` (`runtime.ts:21`), `updateSpeedGuard` (`speedGuard.ts:23`), `autosaveDue` (`src/host/calendar.ts:19`)
- config: `src/data/hostConfig.ts:145~160` — `ticksPerSecond1x`(= World 10), `maxFrameDeltaMs 250`, `hudRefreshMs 200`, `fpsWindowMs 500`, `autosaveEveryGameDays 1`, `speedGuard { frameBudgetMs 8, overBudgetFrames 3 }`
- 테스트: `src/host/clock.test.ts` (25), `runtime.test.ts` (13), `speedGuard.test.ts` (9)
- 명세: `ARCH-04`(`ARCHITECTURE.md:66~68`), `WLD-10`·`15`(`world.md:90`, `:101`), UX-06(속도 강등)
### 의존
- 시뮬: `stepWorld`만 쓴다(`host.ts:2`, `runtime.ts:14`). `WorldState.paused`·`speed`를 읽는다(`host.ts:26`, `:50`; `runtime.ts:73`).
- UI: `useSyncExternalStore`용 HUD 스냅샷과 프레임 리스너(`runtime.ts:46~49`, `:114~115`).
- 변동 구역 경계: 히트스톱(전투 연출, `runtime.ts:176~180`).
### 건강
- 등급: **A** — 순수 상태와 rAF 껍데기를 분리했고, 스케줄러와 `now`를 주입하며, 테스트가 47개 있다. `performance.now`는 호스트 계층의 기본값에서만 쓴다(`runtime.ts:24`, 허용 범위).
- 발견:
  - (중간, 새 엔진 적합성) prev/curr 보간이 불변 월드 참조에 기댄다(`host.ts:62`). 제자리 변경에서는 prev와 curr가 같은 객체가 된다.
  - (중간, 새 엔진 적합성) 배속·일시정지가 시뮬 상태(`state.ts:229~231`)와 시뮬 명령(`commands.ts:157~166`)으로 돼 있다. 속도 강등도 `setSpeed` 명령을 큐에 넣는 방식이다(`runtime.ts:79`). 새 엔진에는 둘 다 자리가 없다(`World` = meta·clock·rng·state·over, `night-machine/src/core/types.ts:38~46`).
  - (낮음) 자동 저장 주기가 틱 달력 기준이다(`src/host/calendar.ts:19~24`). 시계 결정(D3)을 따라가야 한다.
### 판정: **손봐서 옮김** — 누산기·상한·속도 강등·리스너·HUD 쓰로틀은 엔진과 무관한 표준 패턴이라 살린다(`stepWorld` → `sim.step`, `ticksPerSecond1x` → `config.tickRate`). **prev/curr 보간은 다시 씀**: 스텝 직전에 렌더용 위치만 복사해 두는 식 (해석). 일시정지·배속은 호스트 상태로 옮긴다 (해석). 히트스톱은 변동 구역 경계라 보류한다.
### 새 엔진에 맞추려면 바꿀 것
- 30 TPS: 프레임 델타 상한 250ms에서 12배속이면 프레임당 최대 90스텝이다(구판 30스텝). 프레임 예산 8ms(`hostConfig.ts:158`) 안에 들어오는지 측정해야 한다.
- 명령: 그 프레임 첫 스텝에만 넘기는 규칙(`host.ts:61`)은 새 엔진 `Recorder`가 `{tick, commands}`를 기록하는 방식(`night-machine/src/core/replay.ts:39~46`)과 맞는다.
- 일시정지 중 명령: 구판은 틱 없이 바로 적용한다(`host.ts:26~48` + `step.ts:393~404`). 새 엔진 `step`은 항상 틱을 진행한다(`sim.ts:97~100`). 큐에 쌓아 두거나 엔진에 "명령만 적용" API를 더해야 한다(디렉터 결정 D2 + 엔진 빈자리 E2).
### 테스트
- 고쳐 쓸 것: `clock.test.ts`·`speedGuard.test.ts`(TPS 값만 config에서 유도), `runtime.test.ts`(가짜 스케줄러 패턴은 그대로, `step` 시그니처만 교체).
### 크기·위험: **작음** — 위험: 보간 스냅샷을 빠뜨리면 화면이 떨린다. 12배속 성능이 부족하면 속도 강등이 상시로 걸린다.

---

## 카드 4. RNG — 구 저장소 이름: `src/sim/rng`(`createRng`·`nextFloat`·`nextInt`·`nextChance`·`nextWeighted`·`createRngStreams`, `RNG_STREAM_IDS`)
- 범위: 추가함(공용 기반)
### 위치
- 파일: `src/sim/rng/rng.ts` (76), `types.ts` (66), `index.ts` (2)
- 주요 함수: `createRng` (`rng.ts:12`), `nextFloat` (`:17~23`), `nextInt` (`:26~35`), `nextChance` (`:38~41`), `nextWeighted` (`:44~67`), `createRngStreams` (`:70~76`). 상태 `RngState { s }` (`types.ts:10~12`), `RNG_STREAM_IDS = ['mapGen','combat','storyteller','colonist']` (`types.ts:27`)
- config: 없음(알고리즘 상수만 `rng.ts:5~9`)
- 테스트: `src/sim/rng/rng.test.ts` (20개 — 알고리즘 기대값 `:50~59`, 스트림 시드 기대값 `:194~201`, 독립성 `:212~219`, 비결정 소스 검사 `:221~233`)
- 명세: `WLD-01`·`02`·`03`(`world.md:79~85`), `WLD-163`(`world.md:660`), `ARCH-05`(`ARCHITECTURE.md:72~75`), 사용처 표 `world.md:857~867`
### 구 스트림과 사용처 (grep `nextFloat|nextInt|nextChance|nextWeighted|rng.<id>`)
| 스트림 | k | 쓰는 곳 | 도메인 |
|---|---|---|---|
| `mapGen` | 0 | `map/generate.ts:37~47`(맵 생성), `world/create.ts:202~204`(시작 정착민 `ai.ts:128~143`), `world/start.ts:15~46`(시작 리롤 AI-35) | 맵·시작 정착민. **생성 뒤로는 아무도 뽑지 않는데 저장은 된다** |
| `combat` | 1 | `world/combatStep.ts:421~665`(사격 → `combat/shot.ts:69`, `combat/prd.ts:47`), `world/commands.ts:206`(`debugDamageColonist`), `combat/arena.ts:134` | 변동 구역 |
| `storyteller` | 2 | 날씨 `step.ts:264~274` → `temp/weather.ts:68~86`(매시 비·이상기후 굴림) · 습격 스케줄 `storyteller/schedule.ts:101`, `:144` · 구성 `storyteller/compose.ts:71~126` · 중계기 파 `storyteller/relayWaves.ts:46` · `combatStep.ts:707`, `:769`, `:854` · 합류 방향·프로필·시각·생존자 확률 `act1World.ts:53~109` · 상단 `act1World.ts:122~141` → `caravan.ts:36~75` | **날씨 + 습격 + 합류 + 상단이 한 스트림을 나눠 씀** |
| `colonist` | 3 | 없음 | **죽은 스트림**(FOOD-36이 R3에서 삭제됨, `food/types.ts:12`) |
### 의존
- 상태 위치: `world.rng`(`state.ts:232`), 생성 `create.ts:99`. 로드할 때 4스트림이 모두 있어야 한다(`saveEnvelope.ts:110~118`).
- 다시 써넣는 방식: 도메인 함수가 `{ value, rng }`를 돌려주면 월드가 다시 써넣는다(`combatStep.ts:119~120` `withStorytellerRng`, `act1World.ts:32~33`, `step.ts:274`, `commands.ts:217`).
- 변동 구역 경계: `combat` 스트림 전체, 그리고 `storyteller` 중 습격 스케줄·구성·중계기 파.
### 건강
- 등급: **B** — 알고리즘 코드는 A급이다(순수, 기대값 고정, 범위 검증). 문제는 스트림 배분이다.
- 발견:
  - (중간) `storyteller` 공유: 날씨 규칙의 굴림 횟수가 바뀌면 습격 시각, 합류, 상단 가격이 밀린다. ARCH-05 본문의 취지("사냥 한 번 했다고 예정된 습격 구성이 바뀌지 않게 격리", `ARCHITECTURE.md:75`)와 어긋난다.
  - (낮음, 죽은 코드) `colonist` 스트림은 아무도 안 쓰는데 세이브에서 필수 검사를 받고(`saveEnvelope.ts:114~117`), 테스트로 고정돼 있다(`rng.test.ts:189~192`). `mapGen`은 생성 뒤로 쓰지 않는데 저장된다.
  - (낮음, 명세 어긋남) `world.md` §7 사용처 표(`world.md:857~867`)에 아직 "조리 실패 `food`(k = 5)", "`combat`·`storyteller`는 생성만 하고 소비하지 않음"이라고 적혀 있다. `WLD-03`에도 5종이 남아 있다(개정 표시는 있음, `world.md:83`).
  - (참고) ARCH-05는 "`Rng` 인터페이스 주입(예 `next()`)"(`ARCHITECTURE.md:74`)이라고 하지만, 구현은 순수 상태 전달 방식이다(위반은 아님).
### 판정: **버림**(새 엔진 `bindRng`가 대체) — 살릴 것: ① 도메인 함수가 정한 **추첨 순서 명세**(AI-31/32 `ai/types.ts:352~369`, 상단 WLD-262 `world/types/act1.ts:175~187`, 습격 구성 `storyteller/types.ts:323`) ② "스트림을 공유하지 말라"는 교훈 ③ 알고리즘 기대값 테스트.
### 구판 ↔ 새 `bindRng` 차이
| 항목 | 구판 | 새 엔진 |
|---|---|---|
| 한 번 뽑기 | Mulberry32 (`rng.ts:17~23`) | 같은 Mulberry32 (`night-machine/src/core/rng.ts:33~40`). **같은 상태면 같은 값** — 구판 기대값(시드 12345 → 0.97972…, 0.30675…, 0.48420…, 다음 상태 1199742488 / 시드 0 → 0.26642…)을 새 식으로 계산해 그대로 나오는 것을 확인함(`node -e`로 새 함수를 그대로 옮겨 실행) |
| 스트림 시드 | `(seed ^ imul(k+1, 0x9E3779B9)) >>> 0`, k = 배열 순서(`rng.ts:70~76`) — 새 스트림은 끝에만 붙일 수 있다 | `murmur식 혼합(seed ^ FNV1a(이름))`, 0이면 `0x9e3779b9`(`core/rng.ts:23~30`) — 순서와 무관. **같은 시드여도 결과가 다르다**: 시드 42의 mapGen이 구 2654435731(`rng.test.ts:196`)에서 새 94491608로 바뀜(계산 확인) |
| 상태 모양 | `world.rng[id] = { s: uint32 }`, 4개 키를 생성 때 모두 만듦 | `world.rng[name] = number`, 처음 뽑을 때 만듦(`core/rng.ts:65~69`) |
| API | 순수: `{ value, rng }`를 돌려받아 호출자가 직접 이어 쓰고 다시 써넣음 | 상태를 가진 객체. 뽑을 때마다 `world.rng`를 고침(`core/rng.ts:63~102`) |
| 검증 | `nextInt`가 정수 아니면 `RangeError`(`rng.ts:27~29`), `nextWeighted`가 음수·비유한 가중치에 `RangeError`(`:49~57`) | `int`는 검증 없음(`core/rng.ts:73`), `weighted`는 음수를 0으로 자름(`:81`, `:85`). (해석) NaN 가중치는 조용히 마지막 항목을 돌려준다 |
| 추가 기능 | — | `range`·`pick`·`shuffled` |
| 로드 검증 | 4스트림 필수(`saveEnvelope.ts:110~118`) | 없음(`loadWorld`는 형식·버전만 봄, `core/serialize.ts:57~65`) |
### 새 엔진에 맞추려면 바꿀 것
- 스트림 이름 제안 (해석): 맵 → `map`. 시작 정착민 → `crew`(또는 AI-35 "리롤이 맵에 영향 없음" 성질 `world/types/start.ts:55~56`을 지키려고 `map`과 분리). 날씨 → `weather`. 합류 → `recruit`. 상단 → `trade`. 습격·구성·중계기 파 → `story`(변동 — 보류). 전투 → `combat`(변동 — 보류). `colonist`는 폐기.
- 도메인 함수 시그니처: `(rng: RngState) → { value, rng }`를 `(rng: Rng) → value`로 바꾼다(`ai.ts`, `map/generate.ts`, `temp/weather.ts`, `storyteller/*`, `world/caravan.ts`). 다시 써넣는 코드(`withStorytellerRng` 등)는 지운다.
- 기대값 고정 테스트(시드 → 맵, 정착민 프로필)는 모두 다시 만들어야 한다.
### 테스트
- 그대로 쓸 것: `rng.test.ts:50~59` 알고리즘 기대값(새 `mulberry32`에 그대로 통과함).
- 다시 써야 할 것: `:188~219` 스트림 시드·목록. 새 엔진 `core.test.ts:24~66`이 이미 대체한다.
- 버릴 것: `:115~119` `nextInt` RangeError(새 API에 검증이 없다. 필요하면 엔진에 더할지 따로 판단).
### 크기·위험: **작음**(호출부 약 25곳) — 위험: 스트림을 나누면 지금까지 디렉터가 본 "이 시드는 이런 판"이 모두 바뀐다.

---

## 카드 5. 명령 / 이벤트 — 구 저장소 이름: `SimCommand`(48종), `applyCommands`, `commandRejected` + `CommandRejectReason`, `SimEvent`(52종) + `SimEventDraft` + `causeKey` + `eventLog`(WLD-18/19)
- 범위: 추가함(공용 기반). 개별 명령 본문은 각 도메인 카드 소관
### 위치
- 파일: `src/sim/world/types/commands.ts` (272) — 명령 유니언 `:29~163`, 거부 사유 문서 `:167~220`, 사유 유니언 `:221~272`. `types/events.ts` (286) — `CauseKey` `:33`, `EventBase` `:35~45`, `SimEvent` `:47~249`, 기록장 제외 목록 `:262~278`, `SimEventDraft` `:286`. `commands.ts` (233) — 디스패처. `commandUtils.ts` (32) — `reject` `:11~23`. 명령 본문: `commandMap.ts` (414), `commandOps.ts` (241), `commandFood.ts`, `commandCombat.ts` (489, 변동), `commandLocker.ts` (176, 변동), `relay.ts`, `act1World.ts`
- 테스트: `commands.test.ts` (35) 외에 도메인별 world 테스트 다수(`lockerHub.test.ts`, `r6World.test.ts`, `foodLogistics.test.ts` 등)
- 명세: `WLD-12`·`13`·`18`·`19`(`world.md:95~110`), `ARCH-12`(`ARCHITECTURE.md:138~145`)
### 구판 명령 48종 분류 (`types/commands.ts:29~163`, 디스패처 case와 1:1 대조 확인)
| 구분 | 명령 |
|---|---|
| **내정 (21)** | `moveColonist` · `placeBlueprints`(방벽용 `outward` 옵션만 변동 경계) · `placeBuilding` · `cancelBlueprints` · `undoLastPlacement` · `designateHarvest` · `cancelDesignations` · `setBuildingEnabled` · `designateRepair` · `setFoodPolicy` · `setAllFoodPolicy` · `setActivityPolicy` · `setAllActivityPolicy` · `setWorkPriority` · `setActiveResearch` · `activateRelay`(중계기 파와 경계) · `tradeCaravan` · `orderEmergencyPod` · `setFieldCrop` · `setTileModuleEnabled` · `setMealTarget` |
| **변동 (20)** | `upgradeStructures`(방벽 보강) · `setGeneratorOverdrive` · `setGeneratorAutoRefuel`(발전기 설계 경계) · `assignFormationSlot` · `clearFormationSlot` · `musterBattleFormation` · `dismissBattleFormation` · `setColonistDrafted` · `repositionDeployedColonist` · `setShelterActive`(대피령) · `setCombatOutfit` · `activateBaseSupport` · `activateSpell` · `setColonistCover` · `startSelfTend` · `setAmmoKind` · `toggleCombatPower` · `placeRelocation`(이설 대상 = `powerPanel`·`combatLocker`, `buildConfig.ts:240~256`, `:383~400`) · `upgradeHub` · `setLockerCraft` |
| **호스트 / 디버그 (7)** | `setSpeed` · `togglePause` · `debugAddResource` · `debugSkipTicks` · `debugDamageColonist`(`combat` 스트림을 소비, `commands.ts:206`) · `debugSetWeather` · `debugCompleteResearch` |

### 구판 이벤트 52종 분류 (`types/events.ts:47~249` + 도메인 초안 `combat/types.ts:782~845`, `power/types.ts:152~173`, `temp/types.ts:23~25`)
| 구분 | 이벤트 |
|---|---|
| **내정 (34)** | `blueprintPlaced` · `blueprintRejected` · `buildingRejected` · `blueprintCancelled` · `designationRejected` · `harvestCompleted` · `structureCompleted` · `buildingCompleted` · `roomFormed` · `buildingRepaired` · `itemsStored` · `colonistIncapacitated` · `colonyDefeated` · `mealEaten` · `mealCooked` · `foodSpoiled` · `researchCompleted` · `moodCritical` · `overworkWarning` · `roofCollapsed` · `relayActivated` · `act1Completed` · `colonistJoined` · `caravanArrived` · `caravanDeparted` · `caravanDroneDispatched` · `emergencyPodDropped` · `shelterBatteryLow` · `shelterBatteryDepleted` · `powerShed` · `powerRestored` · `batteryLow` · `weatherChanged` · `weatherForecast` |
| **발전기 경계 (3)** | `generatorOutOfFuel` · `generatorOverheatWarning` · `generatorOverheated` |
| **시스템 (1)** | `commandRejected` |
| **변동 (14)** | `raidWarning` · `enemyKilled` · `enemyEscaped` · `combatPowerSwitched` · `hubRelocated` · `hubUpgraded` · `raidStarted` · `raidEnded` · `commanderKilled` · `baseSupportUsed` · `structureAttacked` · `structureDestroyed` · `shotResolved` · `repairBlockedByCombat` |

- 52종 모두 생산자가 있다(테스트·타입을 뺀 `kind: '<이름>'` grep에서 각 1곳 이상). UI는 `viewConfig`·`i18n` 키 테이블로 모든 종류를 소비한다(`src/data/viewConfig.ts`, `src/ui/i18n/ko/world.ts`).
### 거부 처리 방식 (구판)
- 명령 전체 거부: `reject()`가 `commandRejected { command, reason }` 이벤트를 넣고 월드를 그대로 돌려준다(`commandUtils.ts:11~23`). 사유는 타입 유니언 약 50개다(`types/commands.ts:221~272`). 검사 순서는 명령별로 문서에 적혀 있다(`:167~220`).
- **부분 거부**: 칸 단위 실패는 `blueprintRejected`·`designationRejected`·`buildingRejected`로 따로 낸다. 명령 자체는 성공으로 친다(`WLD-12`, `world.md:95`).
- **원자 명령**: `setFieldCrop` 등은 칸 하나라도 틀리면 전체를 거부한다(`types/commands.ts:214~218`). 구판은 순수 함수라 "같은 월드를 돌려주면" 저절로 원자적이었다.
- **명령 뒤처리**: 스위치 계열이 `dispatch = true`를 세우면 모든 명령을 처리한 뒤 전력 `dispatchOnly`를 1회 돈다(`commands.ts:72~127`, `:227~231`). hvac 수동 OFF는 `manualOff`(`:110~115`), 날씨 디버그는 `refreshCoverage`(`:123`)를 부른다.
- "같은 값을 다시 넣으면 같은 객체, 이벤트 없음" 규칙이 명령 대부분에 있다(`types/commands.ts:181`, `:184`, `:189`).
### 의존
- 이벤트 저장: `nextEventSeq`·`eventLog`가 상태 안에 있다(`state.ts:263`, `:268`). 6단계에서 id를 매긴다(`step.ts:368~383`). **시뮬 로직이 `eventLog`를 읽는다**(`gait.ts:50`). UI도 `eventLog`로 습격 인원·경보 칩을 계산한다(`src/ui/combatScreen.ts:105~107`, `src/ui/types/alerts.ts:95`).
- 같은 틱 이벤트 읽기: `advanceMorale`(`moodWorld.ts:106~107`).
- 변동 구역 경계: 위 표의 변동 명령 20종과 이벤트 14종.
### 건강
- 등급: **B** — 명령 48종이 모두 처리되고, 거부 사유가 타입으로 정해져 있으며, 검사 순서가 문서화돼 있다. 문제는 완전성을 컴파일러가 보장하지 않는 점, 디스패처에 뒤처리 결합이 있는 점, 죽은 필드, 이벤트 기록이 시뮬 로직에 쓰이는 점이다.
- 발견:
  - (중간, 새 엔진 적합성) `eventLog`가 사실상 게임 상태다(`gait.ts:50`). 새 엔진은 이벤트를 저장하지 않는다.
  - (낮음) `switch`에 완전성 검사가 없다(`commands.ts:47~224`). 새 엔진은 매핑 타입 `CommandHandlers`로 컴파일 때 강제한다(`night-machine/src/core/types.ts:76~77`).
  - (낮음, 죽은 필드) `causeId`(`types/events.ts:39`)를 채우는 생산자가 0곳이다(grep).
  - (낮음, 명세 어긋남) `WLD-19`는 "제외 10종"인데 코드는 14종이다(`types/events.ts:262~278`. 이후 PR에서 늘어남).
### 판정: **손봐서 옮김**(명령별 검증 순서와 거부 사유, 이벤트 페이로드 모양) + **디스패처·이벤트 플러시는 다시 씀**.
### 새 엔진 방식으로 옮길 때 차이
- 명령: `GameCommand` 유니언 + 명령당 핸들러 1개 + `{ok:false, reason}` → `command.rejected`(`night-machine/src/core/sim.ts:71~84`). 사유가 `string`이라 타입이 약해진다 → (해석) `sim/types.ts`에 사유 유니언을 두고 핸들러 반환 타입을 좁힌다.
- 부분 거부: 핸들러가 `ctx.emit`로 칸 단위 이벤트를 내고 `{ok:true}`를 돌려준다 (해석).
- 원자성: 제자리 변경이라 **모든 검사를 끝낸 뒤에 바꿔야** 한다. 바꾸다가 중간에 거부하면 상태가 반쯤 바뀐 채 남는다.
- 뒤처리: "모든 명령 뒤 1회 전력 평가"는 핸들러가 `state.power.dirty` 같은 플래그를 세우고 `power` 시스템(real)이 처리하도록 바꾼다 (해석). 새 엔진은 명령 → 시스템 순서라(`sim.ts:71~94`) 같은 틱 안에 반영된다.
- `setSpeed`·`togglePause`는 GameCommand에서 빼서 호스트로 옮긴다 (해석). `debugSkipTicks`는 핸들러 안에서 틱을 돌릴 수 없으니 도구나 호스트 루프로 옮긴다. `debugDamageColonist`는 `debug.*` 접두어를 쓰는 새 엔진 관례(`night-machine/src/sim/types.ts:36~37`)를 따른다.
- 이벤트: `{ id, causeId?, tick, kind, causeKey, payload }`를 `{ type, …필드, tick }`(`night-machine/src/sim/types.ts:46~52`)로 바꾼다. id가 없어지므로 UI의 "latestId 순" 정렬(`src/ui/types/alerts.ts:95`)은 (tick, 순번)으로 바꾼다 (해석). `causeKey`는 이벤트 본문 필드로 두거나 UI가 type으로 유도한다 (해석).
- `eventLog`: 엔진 밖(UI 쪽 버퍼)이나 게임 상태 필드로 옮겨야 한다. 게임 기능으로 남길지는 디렉터 결정(D6). `gait.ts:50` 같은 시뮬 의존은 상태 플래그로 바꾼다(예: 경보를 낸 습격 id — 변동 경계).
### 테스트
- 고쳐 쓸 것: `commands.test.ts`의 거부 순서 테스트들(`:294`, `:367`, `:430`, `:482`) — 검사 순서는 그대로, API만 교체.
- 다시 써야 할 것: `hourly.test.ts:123~231` WLD-18/19(id·기록장) — 기능을 남길 때만.
- 버릴 것: `commands.test.ts:65~107` 일시정지·배속·스킵(호스트로 이동), `:244~256` 삭제된 구역 명령.
### 크기·위험: **중간** — 내정 명령 21종과 이벤트 37종(발전기 경계 포함). 위험: 제자리 변경 핸들러의 원자성 누락.

---

## 카드 6. 엔티티 수명주기 · 월드 상태 모양 — 구 저장소 이름: `WorldState`, `spawnColonist`/`removeColonist`(ARCH-02의 `spawnEntity`/`removeEntity`), 정규화 테이블 `*ById`
- 범위: 추가함(공용 기반)
### 위치
- 파일: `src/sim/world/types/state.ts` (392) — `WorldState` `:220~372`, `NavCache` `:53~71`, `WorldCombatState` `:137~179`(변동). `types/entities.ts` (148) — id 형식 `:10~21`, `LifeState` `:51`. `create.ts` (369) — `assembleStartWorld` `:74~197`, `spawnColonist` `:208~259`, `removeColonist` `:274~304`, `buildNav` `:317~369`
- 테스트: `world.test.ts:233~287`(WLD-21/22), `needsFood.test.ts:93`, `moodWorld.test.ts:60`
- 명세: `WLD-20`·`21`·`22`(`world.md:114~119`), `ARCH-02`(`ARCHITECTURE.md:47~49`), `ARCH-13`(`:147~156`)
### 정규화 테이블 목록
- 정착민별 (키 `"c"+seq`, `entities.ts:11`) **20개**: `positionById` · `healthById` · `lifeById` · `skillsById` · `workPrioritiesById` · `movementById` · `jobById` · `carryById` · `needsById` · `foodPolicyById`(희소) · `activityPolicyById`(희소) · `skillTalentsById` · `skillXpById` · `profileById` · `workedSkillsById` · `moodById`(`state.ts:239~346`), 그리고 변동 구역의 `combat.colonistById` · `combat.gearedById` · `combat.coveredById` · `combat.selfTendById`(희소)(`state.ts:157~178`)
- id로 정착민을 참조하는 곳: `colonistIds`(`state.ts:236`), `reservations` 값(`:261`), `battleFormation.preset/deployment/drafted`(`orders/types.ts:117~127`), `combat.powerLever.operatorId`(`state.ts:132`)
- 칸별 (키 `String(tile)`): `cropsByTile` · `berryRegrowByTile` · `tileModulePower` · `combat.lastHitTickByTile` · `map.structureHp` · `map.facingByTile` · `map.disabledTileModules` · `map.ruin*`
- 그 밖: `items`(키 `"i"+seq`, `nextItemSeq`), `map.buildingsById`(숫자 키), `combat.enemies`(배열, `nextEnemySeq`, 변동)
### 수명주기 헬퍼
- `spawnColonist`(`create.ts:208~259`)는 테이블 16개와 `combat.*` 3개를 한 번에 채운다(WLD-21과 맞음). 생산 코드의 호출자: 시작 조립(`create.ts:182`), 합류(`act1World.ts:63`).
- `removeColonist`(`create.ts:274~304`)는 **테스트에서만** 부른다(grep: `world.test.ts:269`, `needsFood.test.ts:102`, `moodWorld.test.ts:67`). 정착민은 죽지 않기 때문이다(`entities.ts:50`).
- 적은 배열에 직접 넣고 뺀다(`combatStep.ts:702` `launchRaid`, `resolveCombatOutcomes`, 변동). 아이템은 `dropItem`(`jobPrimitives.ts:113`)과 각 소비처가 처리한다(깊이 보지 않음).
### 건강
- 등급: **B** — 정규화와 단일 생성 헬퍼는 좋다. 제거 헬퍼에 빈틈이 있고, 상태와 파생 캐시가 한 객체에 섞여 있다(구판 ARCH-13은 이를 허용했다).
- 발견:
  - (중간, 새 엔진 적합성) **TypedArray가 `WorldState` 안에 있다**: `map.buildingIdByTile`·`map.roomIdByTile`(`map/types/state.ts:34`, `:83` Int32Array), `nav.passable/moveCost/regionByTile/exitBlocked`(`state.ts:53~71`), `powerGrid.netByTile` 등(`power/types.ts:57~72`), `hvacCoverage.coveredMask/coveredBits`(`temp/types.ts:80~81`), **저장되는** `thermalBuffer`·`coolingBuffer`의 `values: Float32Array`·`activeBits: Uint32Array`(`temp/types.ts:86~87`, `state.ts:276`, `:310`), `combatNav` 흐름장(변동). 새 엔진 `canonicalJson`은 평범한 객체가 아니면 throw한다(`night-machine/src/core/serialize.ts:23~26`). 지금 모양 그대로 `GameState`에 넣으면 `hashWorld`·`saveWorld`·determinism 도구가 모두 실패한다.
  - (낮음) `nav.minMoveCost`의 초기값이 `+Infinity`다(`create.ts:321`. 지나갈 수 있는 칸이 0이면 그대로 남는다). 파생 캐시라 해시 대상에서 빠지면 문제없다.
  - (낮음, ARCH-02) `removeColonist`가 `battleFormation.preset/deployment/drafted`와 `combat.powerLever.operatorId`를 지우지 않아 유령 참조가 남는다(`create.ts:274~304`와 `orders/types.ts:117~127` 대조). 생산 호출자가 없어 지금 피해는 없다.
  - (낮음, 하드코딩) 시작 우선순위 `hauling = 2`, 주력 1 / 보조 2, 스킬 → 작업 열 대응이 코드 안에 있다(`create.ts:216~226`, 커밋 `1bf20d72`). 규칙은 `autonomy.md:79`와 맞지만 수치가 config에 없다.
  - (낮음, 문서) 필드 없는 주석이 남아 있다: `state.ts:318~321`의 "AI-02 schedule preset per colonist"(필드는 이미 삭제됨). `WLD-21`에도 `schedulePresetById`가 남아 있다(`world.md:116`).
  - (해석, 이식 위험) 구판 세이브는 객체 키 순서를 그대로 쓴다. 새 엔진 `saveWorld`는 키를 **정렬**해 쓰므로(`core/serialize.ts:28`), 로드 뒤 문자열 키 레코드의 순회 순서가 바뀔 수 있다(예: `i10` < `i9`). 구판의 주요 순회는 명시적으로 정렬하고 있었다: 아이템은 `seq` 정렬(`supply.ts:238~240`, `jobCandidates.ts:343~345`), 후보는 전체 타이브레이크(`jobCandidates.ts:176~187`), 예약 키도 정렬(`realtime.ts:92~99`). 다만 전수 조사는 하지 않았다. 새 엔진 determinism 도구의 "중간 세이브/로드" 비교(`night-machine/tools/determinism.ts:39~41`)가 이런 문제를 잡아 준다.
### 판정: **다시 씀** — 새 엔진 규약("규칙이 생길 때 그 규칙에 필요한 최소 상태만", `night-machine/CLAUDE.md`)에 맞춰 상태를 처음부터 쌓는다. 살릴 것은 "엔티티 생성·제거를 헬퍼 한 곳에서 하고 유령 데이터 0건을 테스트로 지킨다"는 패턴(`world.test.ts:269~281`)이다.
### 새 엔진에 맞추려면 바꿀 것
- 필드 대응: `seed`/`tick`/`rng` → `World.meta.seed`/`clock.tick`/`rng`(`night-machine/src/core/types.ts:24~46`). `paused`/`speed` → 호스트. `nextEventSeq`/`eventLog` → 엔진에 자리 없음(카드 5). 전투 블록 → 내정에서 보이는 것은 `state.combat: boolean`만 (해석).
- 파생 캐시(`nav`·`powerGrid`·`hvacCoverage`·`functionalRooms`·`shelfIndex`·`fortCache`·`combatNav`·`map.roomIdByTile`·`buildingIdByTile`·`rooms`)는 해시되는 `World` **밖**에 둔다. 로드나 dirty 때 다시 만든다 (해석). 새 엔진에는 그런 자리가 없다(엔진 빈자리 E1).
- 저장 상태인 `thermalBuffer`·`coolingBuffer`는 희소 레코드나 숫자 배열로 바꾼다. 구판이 `Math.fround`로 Float32 반올림을 하는데(`realtime.ts:164`), 이 동작을 유지할지 정해야 한다 (해석).
- 순수 → 제자리 변경으로 바꿀 때 주의할 점: ① 틱 안 스냅샷 4곳(카드 1) ② 호스트 보간(카드 3) ③ 명령 원자성(카드 5) ④ "같은 객체 반환" 최적화와 그것을 검사하는 테스트는 의미가 없어진다 ⑤ 레코드에서 키를 지울 때 `undefined`를 대입하지 말고 `delete`한다(새 엔진은 `undefined` 값에 throw, `core/serialize.ts:30`). 구판은 grep 결과 상태에 `undefined`를 직접 넣는 곳이 없다(`jobCandidates.ts:374`는 임시 후보 객체).
### 테스트
- 고쳐 쓸 것: `world.test.ts:234~281` WLD-21 "모든 테이블에 한 번에 추가, 유령 0건" — 패턴으로 다시 쓴다.
- 다시 써야 할 것: `world.test.ts:225` "saved state is plain JSON". 새 엔진은 `canonicalJson`이 throw하는 것으로 대신 검사할 수 있다(`core.test.ts:159~165`).
### 크기·위험: **큼** — 위험: 파생 캐시를 어디에 둘지 엔진 차원에서 정하지 않으면, 내정 시스템마다 매 틱 다시 계산하는 일이 생겨 성능이 떨어진다.

---

## 구판 ↔ 새 엔진 대조표
| 항목 | 구판 pocket-rim (`77409c6`) | 새 엔진 night-machine (`e34500b`) | 이식 영향 |
|---|---|---|---|
| 틱 속도 | 10 TPS, 1틱 = 게임 9.6초 (`worldConfig.ts:43`, `:50`) | 30 TPS, `dt = 1/30`초 (`config/index.ts:27`, `core/sim.ts:23`) | 틱 단위 키 약 90개 환산, 시간 단위 키 약 82개 비율 결정 |
| 시계 | `world.tick` 1개 | `clock.tick/time`(real) + `colonyTick/colonyTime`(colony, 전투 중 정지) (`core/types.ts:12~22`) | 시스템과 타임스탬프마다 시계 배정 필요 |
| 스텝 API | `stepWorld(world, cmds, cfg) → { world, events }` 순수 (`step.ts:386`) | `sim.step(world, cmds) → { events, rejected }`, 제자리 변경 (`core/types.ts:102`) | 순수 → 변경 |
| 실행 순서 | 함수 체인 6단계 (`step.ts:282~365`) | 명령 → `systems[]` 고정 순서 → 시계 (`core/sim.ts:71~100`) | 단계를 `System`으로 분해 |
| 주기 층 | `isHourlyDue`(375) · `isRealtimeDue`(25) (`hourly.ts`) | 없음. 시스템이 직접 판정 | 시계별 버킷 헬퍼 필요 (해석) |
| dirty 캐시 | `map.dirtyFlags` → 2a·6단계 재생성 (`step.ts:191~261`) | 없음 | 캐시 자리(E1) |
| 일시정지 | 상태 `paused`, 명령은 적용하고 틱은 안 감 (`step.ts:393~404`) | 없음(호스트가 step을 안 부름) | E2, D2 |
| 배속 | 상태 `speed` + `setSpeed` 명령 (`commands.ts:157~163`) | 없음(호스트 몫) | 호스트로 이동 |
| 디버그 스킵 | 한 스텝 안에서 n틱 (`step.ts:406~413`) | 없음 | 도구로 이동 |
| 명령 | 유니언 48종 + `switch`(완전성 검사 없음) (`commands.ts:47~224`) | 유니언 + `CommandHandlers` 매핑 타입(컴파일 때 강제) (`core/types.ts:76~77`) | 개선 |
| 거부 | `commandRejected { command, reason: 유니언 }` (`commandUtils.ts:11~23`) | `command.rejected { command, reason: string }` + `rejected[]` (`core/sim.ts:79~84`) | 사유 타입이 약해짐 |
| 명령 원자성 | 같은 월드 반환으로 자연히 원자적 | 핸들러가 검사를 끝낸 뒤 변경해야 함 | 주의 |
| 명령 뒤처리 | `dispatch` 플래그 → 1회 전력 평가 (`commands.ts:227~231`) | 없음 | 상태 플래그 + real 시스템 (해석) |
| 이벤트 모양 | `{ id, causeId?, tick, kind, causeKey, payload }` (`types/events.ts:35~45`) | `{ type, …, tick }` (`sim/types.ts:46~52`) | id·causeKey 처리 결정 |
| 이벤트 저장 | `nextEventSeq` + `eventLog`(24h/200) 상태에 저장 (`state.ts:263~268`) | 저장 안 함 (`docs/ARCHITECTURE.md:31`) | `gait.ts:50`·UI 의존 해소 필요, D6 |
| 틱 안 이벤트 읽기 | 가능(`moodWorld.ts:106~107`) | 불가(`emit`만 있음, `core/types.ts:58~59`) | 상태 플래그로 교체 (E3) |
| RNG 알고리즘 | Mulberry32 (`rng.ts:17~23`) | 같은 Mulberry32 (`core/rng.ts:33~40`) | 같음(기대값 확인) |
| RNG 시드 | `seed ^ imul(k+1, φ)`, 순서 의존 (`rng.ts:70~76`) | `mix(seed ^ FNV(이름))` (`core/rng.ts:23~30`) | 같은 시드여도 다른 판 |
| RNG 상태 | `world.rng[id] = {s}` 고정 4개 | `world.rng[name] = number`, 처음 쓸 때 생성 | — |
| RNG API | 순수 `{value, rng}` 이어 쓰기 | 상태 객체 `ctx.rng(name)` | 도메인 함수 시그니처 교체 |
| 상태 규칙 | 저장 상태만 평면 JSON. 파생 캐시는 TypedArray 허용 (`ARCHITECTURE.md:153`) | 월드 전체가 JSON-plain, 아니면 throw (`core/serialize.ts:12~38`) | 캐시를 밖으로(E1) |
| 저장 형식 | `{ saveFormat:'pocketRim_v2', schemaVersion:1, world(압축·희소) }` + 필드별 검증기 (`saveCodec.ts:92~`, `saveEnvelope.ts`) | `{ format, version, world }` 정렬 JSON, 내용 검증 없음 (`core/serialize.ts:51~65`) | 검증기를 둘지 결정(세이브 카드 소관) |
| 설정이 바뀌면 | 세이브는 계속 유효(스키마만 봄) | `world.meta.configHash`가 다르면 `step`에서 throw (`core/sim.ts:48~50`) | 밸런스 수치 하나만 바꿔도 기존 세이브로 진행 불가 (E4) |
| 해시 | 없음(테스트가 `toEqual`로 비교) | FNV-1a 정렬 JSON (`core/serialize.ts:41~43`) | 개선 |
| 재현(리플레이) | 없음(ARCH-12가 약속한 "명령 + 시드 재현"은 미구현, grep) | `Recorder`/`replay` (`core/replay.ts`) | 개선 |
| 판 종료 | 없음. 전원 행동불능이어도 이벤트만 내고 계속(`types/events.ts:126~131`) | `ctx.end()` 이후 step 중지 (`core/sim.ts:55~59`, `:47`) | D5 |
| 엔티티 | 정규화 테이블 20개 + `spawnColonist`/`removeColonist` | 규약만(최소 상태부터 쌓음) | 다시 씀 |
| 위생 검사 | `Math.random`·`Date.now`·`performance.now` 소스 검사 (`rng.test.ts:221~233`) | 같은 검사 + `new Date`·타이머 (`core.test.ts:174~191`) | 새 엔진이 더 엄격 |
| 호스트 | 누산기 + 속도 강등 + 히트스톱 + prev/curr (`src/host`) | 없음 | 손봐서 옮김 |

## 디렉터 결정 필요
- **D1** 콜로니 시간 척도: 게임 1시간과 1일이 1배속에서 몇 실초인가(구판 37.5초/15분, `worldConfig.ts:27`, `ARCHITECTURE.md:67`). 시간·일 단위 규칙 약 82개 키의 환산과 25/375 주기가 모두 여기에 달려 있다.
- **D2** 배속 단계(구판 1/3/6/12)와 일시정지가 있는지. 일시정지 중에 놓은 명령(건설 배치 등)이 바로 화면에 반영돼야 하는지(구판은 바로 반영, `world.md:90`).
- **D3** 전투 중에 각 내정 일이 어느 시계로 도는지: 정착민 이동·일반 작업(건설·운반·수리), 출혈과 별개로 침대 회복, 사기 수렴과 전투 기억 충격, 잔열·기후 노출, 부패, 날씨, 중계기 진행, 합류·상단 일정, 하루 시각(낮밤·조명), 기록장 나이. (새 엔진 문서는 전력·출혈 = real, 배고픔·작물·연구 = colony만 정해 두었다 — `night-machine/src/core/types.ts:6~10`)
- **D4** "전투 중"(콜로니 시계 정지)의 시작과 끝을 어느 순간으로 잡는지 — 경보, 소집, 습격 시작, 소탕 중 무엇인지. 변동 구역의 경계값 하나만 정하면 된다.
- **D5** 전원 행동불능(패배)과 1막 완료 때 판을 끝낼지(`ctx.end`), 구판처럼 계속 돌릴지.
- **D6** 최근 사건 기록장(24시간·200건)을 게임 기능으로 남길지. 남기면 상태 필드가 되고, 아니면 UI 쪽 버퍼가 된다.
- (참고) 시작 정착민 리롤·잠금(AI-35)이 새 게임에 있는지. 새 엔진 `createWorld(seed)`는 시작 선택을 받는 인자가 없다(`core/types.ts:96`).

## 메인 세션(엔진) 판단 필요 — 디렉터 결정은 아님
- **E1** 해시·세이브에서 빠지는 파생 캐시를 둘 자리(`StepContext`에는 world·state·config뿐, `core/types.ts:50~62`).
- **E2** 틱 없이 명령만 적용하는 API(일시정지 중 배치. D2에 따라 필요 여부가 갈림).
- **E3** 같은 틱 이벤트를 다른 시스템이 읽는 방식(상태 플래그로 할지, ctx API로 할지).
- **E4** 설정 해시가 다르면 `step`이 throw한다 → 밸런스를 조정할 때마다 플레이어·테스트 세이브가 막힌다. 개발 중에 의도된 동작인지 확인이 필요하다.
- **E5** RNG `int`·`weighted` 입력 검증을 구판 수준으로 더할지.

## 조사하지 못한 것
- `runColonistActions`(`actions.ts`·`actionMove.ts`·`actionWorkLabor.ts`·`actionLifeCook.ts`·`actionLogistics.ts`), `assignJobs`, `combatStep.ts` 내부는 단계 위치와 경계만 보고 본문은 읽지 않았다. 그래서 4a단계를 real/colony로 나눌 정확한 경계는 도메인 카드의 몫이다.
- 문자열 키 레코드 순회 순서 의존은 표본만 확인했다(전수 조사 아님).
- 세이브 코덱·검증기(`saveCodec.ts`·`saveEnvelope.ts`·`saveValidate*.ts`)는 필드 목록만 확인했다.
- 테스트는 돌리지 않았다(메인 세션 몫). RNG 기대값 동일성만 `node -e`로 새 엔진 식을 그대로 옮겨 계산해 확인했다.
- 30 TPS × 12배속 성능은 측정하지 않았다.
- `docs/pocket_rim_overhaul_lock.md`·`docs/pocket_rim_v2_architecture_blueprint.md`는 읽지 않았다(spec 문서의 인용만 봄). night-machine `docs/DECISIONS.md`는 지시대로 근거로 쓰지 않았다.
