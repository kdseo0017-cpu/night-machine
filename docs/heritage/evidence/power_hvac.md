# S1 — 시스템 카드: ① 전력과 우선순위 차단 · ② 공조(HVAC)

대상: `pocket-rim` main `77409c6` (줄 번호 기준). 이식 목적지 규약: `night-machine` `e34500b` `src/core/**`.
개별 실행한 테스트: `src/sim/power/power.test.ts` 41/41 통과, `src/sim/world/realtime.test.ts` 30/30 통과, `src/sim/temp/temp.test.ts` 13/13 통과.

## 요약 (5줄)
1. **① 전력 — 등급 B · `손봐서 옮김`(코어: 전력망·0~5 차단표·축전기·칸 모듈·재가동 잠금) + `변동 구역 — 보류`(발전기·쉘터 배터리·전투 전력 전환·실내등/어둠·[기지 지원] 방전·방벽 전력·사물함 부하) · 크기 중간.**
2. **② 공조 — 등급 B · `손봐서 옮김`(커버 BFS·잔열·보냉·기후 노출·날씨) · 크기 작음.** 날씨는 공조 수요·잔열 소진·노출 속도·태양광 배율에 묶여 있어 이 카드에 함께 적음(추가함).
3. 명세(R2 `realtime.md`·R3 `foodLogistics.md`·R5 `power.md` §4-4)와 코드는 거의 맞다. 실제 어긋남은 HUD 요약(`getPowerSummary`, PWR-40)이 칸 모듈·사물함 동적 부하를 빼고 세는 것 1건(중간). 옛 `power.md` 본문 수치표·수용 테스트 목록은 낡았다.
4. 새 엔진 장벽: typed array 상태(전력망 `Int32Array`, 커버 `Uint8Array/Uint32Array`, 잔열·보냉 `Float32Array`), 25틱·375틱·절대 틱 타임스탬프, 날씨가 `storyteller` 난수 흐름을 같이 씀, `balance()` 한 함수 안에 변동 구역 분기가 섞임.
5. 가장 큰 미정: 전투 중 colony 시계가 멈출 때 무엇이 멈추나(달력 시각→태양광·실내등, 쉘터 15일, 잔열, 노출, 보냉, 날씨) + "게임 1시간 = 몇 초" — 디렉터 결정 필요.

---

## ① 전력과 우선순위 차단 — 구 저장소 이름: `PWR`, `PowerGrid`/`PowerNet`, `PowerSlots`, `dispatchPower`/`balance`, `loadShed`, `ShedPriority`(0~5)/`PriorityKey`, `tileModule`/`tilePower`/`tileModulePower`, `RoomLightCache`, `getPowerSummary`, `restartTick`
- 범위: **내정 코어 목록 대상** (단, 발전기 설계·전투 전력 전환·조명/암전·[기지 지원]·방벽 전력은 **변동 구역**)

### 위치
- 파일 (도메인 `src/sim/power/`):
  - `src/sim/power/types.ts` (562) — 계약 전체. `PowerNet`/`PowerGrid` 15–60, 방벽 캐시(변동) 62–103, `PowerSlots` 109–135, 이벤트 152–174, `PowerConfig` 236–286, 실시간 디스패치 계약 464–531, 사물함 부하(변동) 545–562.
  - `src/sim/power/balance.ts` (588) — `darknessMultiplier` 31–32(변동), `loadShed` 34–50, `consumer` 52–58, `shelterBatteryHoursLeft` 64–67, `solarFactor` 70–75, `dispatchPower` 77–82, `getShedOrder` 85–97, `dispatchGenerator` 100–155(변동), `dispatchSolar` 158–175(변동), `runPowerHour` 178–181, 공용 정산 `balance` 183–533, `getPowerSummary` 536–588.
  - `src/sim/power/grid.ts` (246) — `conductsAt` 9–29, `computePowerGrid` 36–132(`hasBattery` 95–98은 R6 변동), 방벽 전력 캐시 134–246(변동, PR #69에서 추가).
  - `src/sim/power/slots.ts` (57) — `getPowerRole` 5–13, `readPowerSlots` 23–40, `writePowerSlots` 46–57.
  - `src/sim/power/snap.ts` (9) — 경계 스냅. `src/sim/power/index.ts` (6) — 재노출.
  - `src/sim/power/support.ts` (114) — PWR-35 [기지 지원] 방전(변동).
  - `src/sim/power/lockerLoad.ts` (34) — PWR-72/74 사물함 부하(변동).
- `src/sim/world/` 연결:
  - `realtime.ts` (200) — `runPower` 71–129(디스패치 입력 조립, 이벤트 변환 119, `hvacDirty` 처리 120–126), `domesticMultiplier` 191–199(어둠 배율, 변동).
  - `step.ts` (416) — `rebuildDerivedCaches` 191–261(전력망 재계산 222, 칸 모듈 수동 OFF 정리 240–245), `simulateTick` 297(25틱 integrate).
  - `commands.ts` (233) — 칸 모듈 72–79, 중계기 89–97, 설비 명령 103–119, 명령 뒤 1회 `dispatchOnly` 227–231.
  - `commandOps.ts` (241) — `applyBuildingCommand` 56–121. `commandFood.ts` (121) — `applyTileModuleCommand` 77–102.
  - `hourly.ts` (21) — `isRealtimeDue` 19–21.
  - 급유·수리(발전기 쪽, 변동 경계): `jobCandidates.ts:428`(`refuelCandidates`), `:498`(`repairCandidates`), `actionLogistics.ts:237–310`(`arriveRefuel`), `actionWorkLabor.ts:214–285`(수리 완료·`buildingRepaired`).
  - 무전력 시 설비 동작(소비자 쪽 읽기): 전기 화로 `farmFood.ts:202–203`, 연구대 `actionWorkLabor.ts:305–306`, 버섯 랙 `farmFood.ts:352`, 냉동 랙 보냉 `realtime.ts:160`, 중계기 `relay.ts:124`, 경보 레이더 `combatWorld.ts:121–127`, 사물함 `lockerWorld.ts:53`·`actionLocker.ts:290`.
  - 저장: `saveCodec.ts:91–122`(전력망·조명 캐시 제외 113–122, `lightRestartByTile` 103–106), `save.ts:229–241`(재구축), `saveEnvelope.ts:148–153`(`restartTick`·`hvacCooldownUntilTick`만 검사), `saveValidateFood.ts:48–53`(`tileModulePower`). 생성: `create.ts:89,119,127`.
- 주요 함수·타입: `loadShed` (`balance.ts:34`), `balance` (`balance.ts:183`), `dispatchPower` (`balance.ts:77`), `computePowerGrid` (`grid.ts:36`), `getPowerRole` (`slots.ts:5`), `ShedPriority`·`PriorityKey` (`types.ts:474–476`), `PowerConsumer` (`types.ts:477–481`), `PowerConsumerTarget` (`types.ts:470–473`, building·tileModule·roomLight), `TileModulePowerState` (`types.ts:485–491`), `PowerDispatchInput` (`types.ts:492–511`), `PowerDispatchResult` (`types.ts:512–522`).
- config:
  - `src/data/powerConfig.ts` — `shelterBattery` 6–10(변동), `fuelGenerators` 11–25(변동), `solarPanels` 26–31(변동), `batteries` 32–40(용량 1200·η 1·누전 0.02·저수위 0.2·지원 예약 0.2), `lighting` 41(변동), `loadShed` 42–53(재가동 1h 43, **차단표 44–51**: 0=`combatLockerCombat` / 1=`oldWorldRelay`·`autoTurret`·`alarmRadar` / 2=`hvac`·`freezerRack` / 3=`mushroomRack` / 4=`electricStove`·`researchBench`·`combatLockerCraft` / 5=`roomLight`, 기준점 `referenceKinds` 52), `repair` 54–57, `lockerLoad` 60–63(변동).
  - `src/data/buildConfig.ts` — 소비자 `powerDelta`: 화로 325(−30), 연구대 340(−20), 레이더 420(−20), 중계기 436(−100); 동적 부하 `hvac` 302, `combatLocker` 391; 칸 모듈 `tilePower` 냉동 랙 226(⚡4, 수동 OFF 불가)·버섯 랙 235(⚡10, 수동 OFF 가능).
  - `src/data/worldConfig.ts:43–46` — `ticksPerGameHour` 375, `hourlyOffsets`, `realtime {ticksPerStep 25, offsets power 0 / thermal 5 / morale 10}`.
- 테스트:
  - `src/sim/power/power.test.ts` (it 41, 실행 41 통과) — 설정 고정 158–186, PWR-01 188, PWR-02 208, PWR-04/05 279, PWR-10 317(변동), PWR-13 340(변동), PWR-22 368, PWR-20 379–584(발전기 490–560 변동), PWR-16 585–695, PWR-35 696–822(변동), PWR-40 823–858, 경계 스냅 859–911.
  - `src/sim/power/fortPower.test.ts` (it 6, 변동), `src/sim/power/lockerPower.test.ts` (it 줄 10, 변동).
  - `src/sim/world/realtime.test.ts` (it 줄 21 / 실행 30 통과) — 차단 순서 174, 실내등 193·205(변동), 배속 묶음 232 등.
  - `src/sim/world/foodLogistics.test.ts` — WLD-193/PWR-60 551–610(it 6), 저장 615–(it 3).
  - `src/sim/world/lockerHub.test.ts` — PWR-70~74 269·553·963·1017–1050(변동).
  - `src/sim/world/hourly.test.ts` — W2-1 통합 314–(PWR-20 353, 급유 496, 수리 521).
  - `src/sim/__bench__/powerBench.test.ts` (벤치, `runPowerHour` 사용).
- 명세 (개편 절 우선):
  - `docs/spec/realtime.md` — `WLD-180` 7–17, `PWR-50` 19–23, `PWR-41` 25–43(차단표 30–37), 검수 보완 89–93.
  - `docs/spec/foodLogistics.md` — `PWR-60` 224–234, `WLD-195` 215–220.
  - `docs/spec/power.md` — §4-1 `PWR-01/02/04/05/10/12/13/14/16/20/22/23/31/35/40`(옛 본문, 머리말 3줄째가 R2 우선 명시), §4-4 `PWR-70~74` 159–182(변동), §11 `PWR-80~82` 326–336(변동), §12 `PWR-90/91` 338–343.
  - `docs/pocket_rim_overhaul_lock.md` — 대원칙 2·3·8 16–35, Q1-1 41–45, Q3-2 130–139(변동).

### 의존
- 다른 도메인:
  - map: `MapState`(설비·구조물·해치·`disabledTileModules`)를 통째로 받음. `getHubTier`(`balance.ts:1,249`, 사물함 단계)·`toTilePos`. 방 메타 `FunctionalRoomCache`의 `powerNetId`·`lightPowerDraw`(`map/functionalRooms.ts:54–63`) → 실내등 부하.
  - temp: `WeatherKind`·`WeatherConfig`(`balance.ts:77–82`, 태양광·과열 배율), `HvacCoverageCache.demandByHvacId`(`balance.ts:263`, 공조기 동적 수요; 추정 커버 `realtime.ts:79–91`).
  - world: `combat.combatPowerMode`(`realtime.ts:114`), 예약 키 문자열 파싱 `craftSlot:<id>:<0|1>` → `craftingLockerIds`(`realtime.ts:92–99`).
  - 스토리텔러: `getPowerSummary(...).supply`를 습격 예산 입력으로 씀(`combatStep.ts:756`).
- UI/렌더: `ui/powerTemp.ts:41–70`(`⚡ 사용/총`·신호색), `ui/alerts.ts:213–218`(전력 위기 칩), `ui/combatHud.ts:13,218,388,413,448`(🔋 바·방벽 구간), `render/look.ts`·`render/gl/lighting.ts`(조명, 변동).
- 변동 구역 경계 (오가는 값·이벤트):
  - 전투 → 전력: `combatPowerMode`(`realtime.ts:114`) → 실내등 소등(`balance.ts:227`), 4순위 '정지'(`balance.ts:285–289`), 사물함 전투 부하(`balance.ts:247–270`, `lockerLoad.ts:10–29`). 레버 완료 시 `combatPowerSwitched` 이벤트 + 즉시 `dispatchOnly`(`actionLocker.ts:139–151`, PWR-73). 구조물 파괴 → `dirtyFlags.power`(`map/structureHealth.ts:147`) → 전력망 재계산(`step.ts:222`).
  - 전력 → 전투: `powered` 슬롯(`lockerLoad.ts:32`, `combatWorld.ts:121–127`), 🔋 가용량·방전(`support.ts:52–114` ← `combat/support.ts:41,278`), 망 번호·`hasBattery`(`grid.ts:95–98` ← `combat/support.ts:253`, `combatWorld.ts:145`), 공급량(`combatStep.ts:756`).

### 건강
- **등급: B** — 코어 정산은 명세(WLD-180·PWR-41·PWR-50·PWR-60·PWR-16/20)와 맞고 단위 테스트가 촘촘하며 mutate·비결정·전역 상태가 없다. 다만 HUD 요약 누락 1건, 변동 구역 분기가 코어 함수에 섞임, 시간 가정·낡은 명세 문서가 있다.
- 명세 대조(맞는 것): 차단 정렬 = 순위 내림차순 → 기준점 맨해튼 거리 내림차순 → 큰 타일 먼저(`balance.ts:39–42` ↔ `realtime.md:27–28`); 건물·칸 모듈·실내등을 망별 한 목록으로(`balance.ts:356–386`); 1h 재점등/재가동 잠금(`balance.ts:222`); 수지 순서 = 발전 → 후보 → 누전 → 차단(가용 = 발전 + 누전 후 저장/구간) → 워터필링 충·방전 → 저수위(`balance.ts:231–529` ↔ `power.md` PWR-20 c·d·e·f); 적분은 integrate에서만 25/375h(`balance.ts:190–191`), 같은 틱 여러 조작은 1회 평가(`commands.ts:227–231`); 수치 PWR-50과 일치(`powerConfig.ts`, `buildConfig.ts`).
- 발견:
  - **중간 — HUD 요약 누락(명세 공백 + 코드):** `getPowerSummary`(`balance.ts:536–588`)의 수요·차단 수가 칸 모듈(냉동 ⚡4/칸·버섯 ⚡10/칸)을 전혀 세지 않고(`RealtimeLoads`에 `tileModulePower` 없음 `types.ts:464–468`), 사물함은 `-powerDelta`=0으로 셈(`balance.ts:560–563`). R3 PWR-60(`foodLogistics.md:226–228`)이 칸 모듈을 같은 차단 목록에 넣었는데 PWR-40 문장(`power.md` PWR-40)은 갱신되지 않았다. 영향: `ui/powerTemp.ts:43–60` `⚡ 사용/총`이 실제보다 작고, `ui/alerts.ts:218` 위기 칩은 칸 모듈만 차단된 정전을 못 잡는다. 테스트 없음(`power.test.ts:823–858`은 건물만).
  - **중간 — 변동 구역이 코어 함수에 섞임:** `balance()` 안에 실내등(223–230, 357–365, 393–399), 사물함 부하(247–270), PWR-71 정지(285–289), 발전기 연료·과열(100–155)·태양광(158–175)이 들어 있어, 이식 때 경계를 먼저 잘라내야 한다.
  - **중간 — 시간 가정이 계산 속에 박힘:** 구간 길이 `period = ticksPerStep / ticksPerGameHour`(`balance.ts:190`), 쉘터 경보가 `tick % ticksPerGameHour === 0`일 때만 남(`balance.ts:215,218`) — 실시간 power 오프셋이 0이라는 설정(`worldConfig.ts:46`)에 암묵적으로 기댐(오프셋을 바꾸면 경보가 영영 안 남). 쉘터 잔여 시간은 월드 tick 0부터 경과(`balance.ts:64–67`).
  - 낮음 — PWR-71을 리터럴 4순위가 아니라 `priority.combatLockerCraft` 값과의 비교로 구현(`balance.ts:286`). 또 순위표에 없는 소비자 종류는 `consumer()`에서 `combatLockerCraft` 순위로 대체되지만(`balance.ts:55`) `priorityOf`는 `undefined`(`balance.ts:269`)라 전투 전환 때 정지되지 않는다 — 지금은 모든 소비자 종류가 표에 있어 잠재 문제.
  - 낮음 — 죽은/시험 전용 코드: `getShedOrder`(`balance.ts:85`, 테스트만), `runPowerHour`(`balance.ts:178`, 테스트·벤치만; 실제 경로는 `dispatchPower`), `PowerSlots.durability`(`types.ts:121`; 수리 때 1로 쓰기만 `actionWorkLabor.ts:269`, 읽는 곳 없음 — R2에서 빗물 합선 삭제 뒤 고아), `nearestPoweredRampartByTile`(`grid.ts:197`, 테스트만, 변동), `priority.autoTurret`(`powerConfig.ts:46`, 해당 건물 없음 — 2막 예약, 변동), `hourlyOffsets.power`(`worldConfig.ts:44`, R2 이후 실제 코드 미사용·테스트만).
  - 낮음 — 명세 문서 낡음: `power.md` §6 수치표(209–242: 쉘터 10·축전 120·η 0.80·k 0.015·`protectedKinds`·빗물 합선)와 §9 수용 테스트 이름(278–312: "rain shorts…", "…cooler / heater")이 현재 코드·테스트와 다르다. 머리말이 R2 우선이라 판정 문제는 아니지만 SSOT 혼란.
  - 낮음 — 설정값 이중 고정: 축전 1200·η·k·쉘터 100·발전 100/160이 `power.test.ts:159–185`와 `realtime.test.ts:55–97` 두 곳에 고정(프로젝트 규칙 "한 곳에서만" 위반).
  - 낮음 — "동작 축전기" 판정 중복 3곳: `balance.ts:310–325`, `support.ts:24–49`, `combat/arena.ts:32–44`.
  - 낮음 — 세이브 검증 얕음: 전력 슬롯 중 `restartTick`·`hvacCooldownUntilTick`만 검사(`saveEnvelope.ts:148–153`); `stored > capacity`·음수 `fuel`은 통과(`readPowerSlots`는 타입만 기본값 처리 `slots.ts:23–40`).
  - 낮음 — 칸 모듈·실내등 차단은 이벤트가 없다(건물만 `powerShed`/`powerRestored`, `balance.ts:407–436`). 명세도 언급 없음(`foodLogistics.md:224–234`). (해석) 의도인지 확인 못 함.
  - ARCH: 입력 mutate 없음(`apply`가 새 객체 `balance.ts:203–209`, 정렬은 복사 후 `balance.ts:39`), `Math.random`/`Date` 없음, 모듈 가변 상태 없음. `Object.values(buildingsById)` 순회는 정수 키 오름차순이라 결정적.

### 판정: `손봐서 옮김` (코어) / 일부 `변동 구역 — 보류`
| 부분 | 판정 | 이유 |
|---|---|---|
| 전도·전력망 BFS (`grid.ts:9–132`, `hasBattery` 제외) | 손봐서 옮김 | 로직은 그대로, `Int32Array`·파생 캐시 보관 방식만 바꿈 |
| 0~5 차단표 `loadShed` + 후보·잠금·복전 이벤트 + 축전기 누전·워터필링·저수위 (`balance.ts:34–50`, 272–529의 코어) | 손봐서 옮김 | 명세 일치·테스트 촘촘; 초 단위·제자리 수정으로 |
| 칸 모듈 PWR-60 (`balance.ts:366–392`, `grid.ts:111–117`, `commandFood.ts:77–102`) | 손봐서 옮김 | 같음 |
| 슬롯 읽기/쓰기 (`slots.ts`) | 손봐서 옮김(거의 그대로) | mutate 엔진에선 `writePowerSlots` 대신 직접 대입 |
| `getPowerSummary` | 손봐서 옮김 | 누락 범위는 디렉터 결정 후 |
| 발전기·태양광·쉘터 배터리·과출력·급유 (`balance.ts:100–175,212–220,234`) | 변동 구역 — 보류 | 발전기 설계 |
| 전투 전력 전환 분기·PWR-71·사물함 부하(`lockerLoad.ts`)·실내등·`darknessMultiplier` | 변동 구역 — 보류 | 배전반·조명 규칙 |
| `support.ts` PWR-35, `grid.ts:134–246` 방벽 전력 | 변동 구역 — 보류 | [기지 지원]·방벽 |
| `runPowerHour`·`getShedOrder` | 버림 (해석) | 1시간 단위 시험 어댑터·중복 래퍼 |

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱 (10TPS·25틱·375틱 가정이 박힌 곳 → 30TPS/초 단위):
  - `worldConfig.ts:43–46`(375·25·오프셋), `hourly.ts:19–21`(`isRealtimeDue`), `step.ts:297`(25틱마다 integrate), `commands.ts:228`(이번 틱 적분이면 재평가 생략).
  - `realtime.ts:105–108`(`hourOfDay`·`ticksPerGameHour`·`ticksPerStep` 주입), `balance.ts:190–191`(구간 h), `:215,218`(정시 경보), `:222`(`retryAt` 틱), `:64–67`(쉘터 시간 = tick/375).
  - 저장되는 절대 틱: `restartTick`(`types.ts:131`), `tileModulePower[].restartTick`(`types.ts:488`), 조명 `restartTick`(`types.ts:483`) — 어느 시계의 틱/초인지 정해야 함.
  - `powerConfig.repair.workTicks` 150(`powerConfig.ts:56`)은 '10TPS 틱 단위 작업량'.
  - 새 엔진에는 "게임 1시간" 개념이 없다(`night-machine/src/core/types.ts:12–23` — `time` 초, `colonyTime` 초). 시간당 수치(연료/h, 누전 2%/h, 재가동 1h, 과열/h)를 초로 옮길 비율이 필요(디렉터 결정 D2).
  - (해석) 정산 주기는 real 시계 시스템 안에서 "N초마다" 누적기로 유지하면 구 동작(배속·명령 묶음과 무관한 적분 횟수, WLD-180)을 그대로 살릴 수 있다. 매 틱 정산으로 바꾸면 차단 반응 간격이 달라진다(디렉터 결정 D4).
- RNG 스트림: 전력은 난수를 쓰지 않는다(`power.md` §7). 새 스트림 불필요.
- 전투 중 콜로니 시계 정지 (해석):
  - real 시계: 디스패치·적분(축전 충·방전·누전), 부하 차단·재가동 잠금, 칸 모듈 전력, 즉시 재평가 — 새 엔진 규약이 "전력은 real"(`night-machine/src/core/types.ts:6–10`)이므로.
  - 미정(디렉터 결정 D1): 전력 입력인 달력 시각(태양광 곡선·실내등 19~6시, `realtime.ts:105`)과 쉘터 15일 카운트다운(`balance.ts:64–67`)은 달력(colony) 성격이라, real에 두면 전투 중 해가 지고 colony에 두면 전투 동안 태양광이 고정된다.
  - 급유·수리 작업 진척은 정착민 작업 시스템의 시계를 따른다(해석).
- 명령/이벤트화:
  - GameCommand 후보: `setBuildingEnabled {buildingId, enabled}`(거부 `unknownBuilding`/`notApplicable`/`hvacCooldown`, `commandOps.ts:68–97`), `setTileModuleEnabled {tiles, enabled}`(`outOfBounds`/`notToggleable`, `commandFood.ts:77–102`), `designateRepair {buildingId}`(`notBroken`, `commandOps.ts:113–119`). 변동: `setGeneratorOverdrive`·`setGeneratorAutoRefuel`(`commandOps.ts:99–112`), `toggleCombatPower`(`commandLocker.ts:27–35`).
  - 즉시 재평가: 새 엔진은 명령 → 시스템 순서이므로(`night-machine/src/core/sim.ts:70–94`) 핸들러는 '재평가 요청' 표시만 하고 전력 시스템이 같은 틱에 `dispatchOnly`를 1회 돈다(구 `commands.ts:227–231`의 '이번 틱 적분이면 생략' 규칙 유지).
  - GameEvent 후보: `power.shed`/`power.restored` {buildingId, kind, x, y}, `power.batteryLow` {buildingId, stored, capacity}, `building.repaired`; 변동: `power.generatorOutOfFuel`/`OverheatWarning`/`Overheated`, `power.shelterLow`/`Depleted`, `power.combatSwitched`.
- 저장 형식:
  - `PowerGrid.netByTile`는 `Int32Array`(`types.ts:57`, `grid.ts:41`) — world에 넣으면 `canonicalJson`이 throw(`night-machine/src/core/serialize.ts:23–26`). 구판처럼 파생은 저장하지 않되(ARCH-13), (해석) world 밖 캐시 또는 plain `number[]`로.
  - 슬롯(`BuildingInstance.state`)·`tileModulePower`·`disabledTileModules`는 이미 plain(키는 타일 번호 문자열).
  - `roomLights`는 파생 방 id 키(`types.ts:483`) — 구 저장은 방 첫 타일 키(`saveCodec.ts:103–106`). (해석) 새 상태도 첫 타일 키로 두는 편이 맞다.
- 순수 함수 → 제자리 mutate 주의점:
  - `balance()`는 같은 패스에서 앞서 쓴 값을 다시 읽는다(누전 후 합 346–352, 충·방전 후 저수위 515–520). 제자리 수정이어도 순서만 지키면 같다.
  - 단, `storedBefore`(311–325)·`wasShed`(424)·`slots.shed`(406)는 쓰기 전에 읽어야 하고, 이벤트 순서(차단 순 → 복전 id 순)를 유지해야 한다.
  - "바뀐 게 없으면 같은 객체" 규약(PWR-20 4)은 mutate 엔진에서 의미가 없어 관련 테스트를 다시 써야 한다.

### 테스트
- 그대로 쓸 것: `realtime.test.ts:174` 차단 순서(순수 `loadShed`, config 유도), `power.test.ts:188` PWR-01 전도, `:859–911` 경계 스냅.
- 고쳐 쓸 것:
  - `power.test.ts` PWR-02(208–277, `Int32Array` 기대 수정), PWR-20 차단·복전·워터필링·저수위(380–489), PWR-16(585–695) — 지금은 1시간 어댑터 `runPowerHour` 기반이라 새 디스패치·초 단위로. 기대값 시나리오는 살림.
  - `power.test.ts` PWR-40(823–858) — 누락 결정 후 회귀 추가.
  - `realtime.test.ts:232` 배속 묶음 적분 1회, `foodLogistics.test.ts:551–610` PWR-60 6개, `hourly.test.ts:353,496,521` 통합.
- 다시 써야 할 것: "순수성/같은 객체" 테스트(`power.test.ts:252,565`), 저장 테스트(`realtime.test.ts:319,377,470`, `foodLogistics.test.ts:615–`) — 새 저장 형식.
- 보류(변동): `lockerPower.test.ts`, `fortPower.test.ts`, `power.test.ts` PWR-35(696–822)·발전기(490–560)·PWR-10(317–339)·PWR-13(340–366), `lockerHub.test.ts` PWR-70~74, `realtime.test.ts:193,205` 조명.
- 설정 고정: `power.test.ts:158–186`과 `realtime.test.ts:55–97`을 한 곳으로.

### 크기·위험: 중간 — 위험: `balance()`에서 내정 코어와 변동 구역 분기(전투 전환·조명·사물함·발전기)를 떼어내다가 "망별 단일 차단 목록"(PWR-41) 의미를 깨기 쉽고, 시계 배정이 미정이다.

### 내정 → 전투 최소 인터페이스 (지금 코드가 쓰는 경계의 일반화 — 설계 제안 아님)
- (가) 내정 전력이 전투/변동 쪽에서 받아야 하는 것:
  1. `isCombatPowerModeActive(): boolean` ← `world.combat.combatPowerMode`(`realtime.ts:114`, `state.ts:163`).
  2. `requestPowerRedispatch()` — 전환 그 틱 즉시 1회 평가 ← `actionLocker.ts:139–151`(PWR-73).
  3. `dynamicLoad(buildingId): { demand, priority } | null` ← `getCombatLockerLoad`(`balance.ts:247–270`, `lockerLoad.ts:10–29`). 입력 `crafting`은 지금 예약 키 문자열 파싱(`realtime.ts:92–99`).
  4. `isStoppedInCombatMode(consumer): boolean` — 차단이 아닌 정지(`restartTick` 안 검) ← `balance.ts:285–289`(PWR-71).
  5. `roomLightsAllowed(): boolean` + 실내등 부하 규칙 ← `balance.ts:223–230`(조명 규칙 자체는 변동).
  6. `markPowerGridDirty()` — 지도 손상(벽·전선이 잔해) 시 ← `map/structureHealth.ts:147`.
  7. `producerOutput(buildingId, stepHours, weather): ⚡` — 연료·과열 등 부작용은 발전기 모듈 소유 ← `balance.ts:100–175`, 쉘터 `balance.ts:234`.
- (나) 전투 쪽이 내정 전력에서 읽거나 요청하는 것:
  1. `isPowered(buildingId): boolean` = `powered` 슬롯(`lockerLoad.ts:32`, `combatWorld.ts:121–127`, `relay.ts:124`).
  2. `availableStoredEnergy(): 🔋`, `drawStoredEnergy(amount): ok | { reason }`(`support.ts:52–114` ← `combat/support.ts:41,278`, UI `combatHud.ts:218,388`).
  3. `netOf(tile)`, `netHasBattery(net)`(`grid.ts:95–98` ← `combat/support.ts:253`, `combatWorld.ts:145`).
  4. `powerSupply(): ⚡`(스토리텔러 예산, `combatStep.ts:756`).
  5. 이벤트 `power.shed`/`power.restored` — (해석) 지금 전투 코드는 구독하지 않고 슬롯을 직접 읽는다.

### 디렉터 결정 필요
- D1 태양광·실내등이 쓰는 "게임 시각"과 쉘터 배터리 15일 카운트다운이 전투 중 멈추는 colony 시계를 따를지, 계속 흐르는 real 시계를 따를지.
- D2 새 엔진의 "게임 1시간 = 몇 초" 비율. 시간당 수치(연료/h, 누전 2%/h, 재가동 1h, 공조 수요 재계산 등)가 모두 여기에 달렸다.
- D3 HUD `⚡ 사용/총`·전력 위기 칩에 칸 모듈(냉동·버섯 랙)과 사물함 동적 부하를 포함할지(PWR-40 문장 갱신 여부).
- D4 전력 정산 묶음 주기(구 25틱 = 2.5초)를 유지할지, 매 틱 정산할지.

---

## ② 공조(HVAC) · 잔열/보냉 · 기후 노출 · 날씨 — 구 저장소 이름: `hvac`, `computeHvacCoverage`/`HvacCoverageCache`, `thermalBuffer`(잔열), `coolingBuffer`(보냉, WLD-193), `climateExposure`, `TMP-50/51/52`, `WeatherState`(`rain`·`anomaly` heatwave/coldSnap), `climateControl`
- 범위: **내정 코어 목록 대상**(공조·잔열/보냉·노출) | **추가함** — 날씨(`TMP-52`, `weatherConfig`): 공조 수요식·잔열 소진 속도·노출 속도·태양광/과열 배율이 모두 날씨 종류로 갈려서 함께 적음.

### 위치
- 파일 (도메인 `src/sim/temp/`):
  - `src/sim/temp/hvac.ts` (119) — `hvacDemand` 4–6, `computeHvacCoverage` 16–76, `emptyBuffer` 77–79, `advanceThermalBuffer` 81–103, `advanceClimateExposure` 104–112, `findFormedRooms` 113–119(방 형성 — 사실상 지도 로직).
  - `src/sim/temp/weather.ts` (145) — `createClimateState` 24, `getWeatherKind` 29–35, `isRaining` 38, `advanceWeatherHour` 46–101, `setWeather` 104–119, `anomalyOffset` 122–130, `outdoorTemperature` 133–145(HUD 전용).
  - `src/sim/temp/types.ts` (105), `src/sim/temp/index.ts` (3).
- `src/sim/world/` 연결:
  - `realtime.ts` — `coverage` 10–23, 방 메타 재계산 24–32, `deriveRooms` 34–45, `refreshCoverage` 46–53, `manualOff` 55–69, `runPower`의 공조 부분 79–91·120–126, `advanceCoolingBuffer` 136–167(보냉), `runThermal` 168–189, 노출 작업 배율 198.
  - `step.ts` — 날씨 버킷 `runTempBucket` 263–280, 갱신 순서 292–298, 방 형성 이벤트 209–219, 회복 배율 78–81.
  - `moodWorld.ts:74–79`(노출 → 무드 요인). `commands.ts:110–126`(공조 OFF → `manualOff`, 디버그 날씨 → 커버 갱신). `commandOps.ts:83–93`(재가동 쿨다운), `:123–156`(`applyDebugSetWeather`).
  - 저장: `saveCodec.ts:93–102`(희소 잔열·보냉), `save.ts:209–246`(비트셋·커버·방 메타 재구축), `saveEnvelope.ts:120–147`(날씨·잔열·조명 검증), `saveValidateFood.ts:34`(보냉). 생성: `create.ts:92,126`.
- 주요 타입: `HvacCoverageCache` (`temp/types.ts:79–84`), `TileBufferState` (`:85–88`), `WeatherState` (`:18–21`), `TempConfig` (`:58–78`), `WeatherConfig` (`:33–48`).
- config:
  - `src/data/tempConfig.ts` — `bufferEpsilon` 5, `outdoor` 6(HUD 전용), `hvac` 7–19(`tilesPerUnit` 60 8, `cooldownHours` 2 9, `chargeHours` 3 10, `drainHours` 6 11, `disasterDrainHours` 2 12, 수요식 13–18), `exposure` 20–28.
  - `src/data/weatherConfig.ts` — `rain` 5(시간당 3%·2~6h·태양광 0.8), `firstAnomalyDay` 5 6, `forecastHours` 12 7, `anomalyChancePerHour` 0.01 8, `anomalyDurationHours` 24~48 9, `anomalies` 10–13.
  - `src/data/worldConfig.ts` — `storage.cooling {fillHours 1, drainHours 5}` 61, `hourlyOffsets.temp` 75 44, `realtime.offsets.thermal` 5 46.
  - `buildConfig.ts:300–315` hvac(1×1, 실내 바닥, `dynamicLoad: 'hvac'`); 연구 `climateControl` 40 RP.
- 테스트:
  - `src/sim/temp/temp.test.ts` (it 줄 6 / 실행 13 통과) — 설정 15, 잔열 41, 노출 66, 예고 81·102, 비정수 시간 111.
  - `src/sim/world/realtime.test.ts` — TMP-50 BFS 100·117, 동결 131, 수동 OFF 144·452·482, TMP-51 285, 저장 319·377·470, TMP-52 335·363, MAP-100 269·433, 역할 493.
  - `src/sim/world/hourly.test.ts` — TMP-06 430, TMP-03/04 464, TMP-26/27 482.
  - `src/sim/world/foodLogistics.test.ts` — 보냉 551–583, 저장 615–.
- 명세 (개편 절 우선):
  - `docs/spec/realtime.md` — `TMP-50` 53–62, `TMP-51` 64–69, `TMP-52` 71–77, 해석(R2) 79–87, 검수 보완 89–93, `WLD-180` 7–17.
  - `docs/spec/foodLogistics.md` — `WLD-193` 200–206, `WLD-195` 215–220.
  - `docs/pocket_rim_overhaul_lock.md` — Q1-2 47–60, Q1-3 64–67, Q1-4 69–78, 대원칙 3(18)·6(27).
  - `docs/spec/temp.md` 본문(TMP-20~40 방 온도·질환·냉난방기)은 R2로 대부분 폐기.

### 의존
- 다른 도메인:
  - map: `rooms`·`roomIdByTile`·`indoor`·`enclosedDoors`(`hvac.ts:22–36`). 방 메타(MAP-100)가 잔열 값을 읽음(`realtime.ts:24–32`, `map/functionalRooms.ts:42,49` "핵심 설비 보호") — 전용방 카드 경계.
  - power: 공조기 = 동적 부하 소비자(`slots.ts:10`, `balance.ts:263,297`), 2순위(`powerConfig.ts:47`). 차단되면 `hvacDirty` → 커버 동결(`balance.ts:405`, `realtime.ts:120–126`). 커버 계산이 `powered`·`shed`·`restartTick` 슬롯을 읽음(`realtime.ts:15–21,80–90`). 보냉 ← 칸 모듈 `powered`(`realtime.ts:160`). 날씨 → 태양광·과열 배율(`balance.ts:77–82`).
  - health: `climateExposure`(`health/types.ts:93`), 심부 화상 ×2(`hvac.ts:109`), 회복 배율(`step.ts:78–81`). mood: 온도 요인(`moodWorld.ts:74–79`). 작업: 노출 작업 배율(`realtime.ts:198`). food: 보냉 > 0이면 부패 0×(`foodLogistics.md:116`), 작물 날씨 조건(`farmFood.ts:345–352`).
  - RNG: 날씨 ← `world.rng.storyteller`(`step.ts:264–274`). 같은 스트림을 습격 스케줄(`combatStep.ts:707,769,854`)과 모집·대상단(`combatStep.ts:773`)이 씀.
- UI/렌더: `ui/powerTemp.ts:73–79`(기온·날씨 아이콘 — `outdoorTemperature`는 시뮬레이션에 안 씀), 온도 렌즈(`ui/powerTemp.ts`·`render`), `ui/hud/TopLeftStatus.tsx`.
- 변동 구역 경계:
  1. 날씨 추첨이 스토리텔러 스트림을 소비 → 날씨 1회가 이후 습격 구성 추첨 순서를 바꿈(`step.ts:274` ↔ `combatStep.ts:769`).
  2. `runThermal`은 전투 여부를 모름 → 전투 중 방벽 위(실외) 정착민도 노출이 오름(`realtime.ts:173–183`).
  3. 전투 전력 전환은 공조(2순위)를 끄지 않음(lock Q3-2 134; 코드상 PWR-71은 4순위만 `balance.ts:286`).
  4. 구조물 파괴 → room/hvac dirty → 커버 재계산(`map/structureHealth.ts:147`, `step.ts:293`).

### 건강
- **등급: B** — 순수 로직은 명세와 일치하고 테스트가 촘촘하다. 다만 상태가 typed array이고, world 접착층의 커버 갱신 순서가 미묘하며, 날씨 난수가 습격과 공유된다.
- 명세 대조(맞는 것):
  - 수요식 4+⌈n/4⌉ / 10+⌈3n/4⌉ / 10+n: `tempConfig.ts:13–18` ↔ `realtime.md:59`.
  - 동시 시드·용량 60k·`floor(C/k)` + 앞 `C%k`대 1칸: `hvac.ts:38–73` ↔ `:57–58`.
  - 내부 문 통과: `hvac.ts:29–36`.
  - 3h 충전, 6h/재난 2h 소진: `hvac.ts:81–94` ↔ 해석(R2) 81.
  - 수동 OFF 2h 잠금 + 직전 커버에서 새 커버를 뺀 칸만 0: `commandOps.ts:83–93`, `realtime.ts:55–69`.
  - 차단 시 동결 → 다음 틱 재계산: `realtime.ts:120–126`, `step.ts:293`.
  - TMP-51 속도: `hvac.ts:104–112`.
  - TMP-52 유예 5일·12h 예고·24~48h·1% 먼저·균등·예고 중 비 금지: `weather.ts:63–90`.
  - 폭염 태양광 1.2·과열 1.5, 한파 0.7: `weatherConfig.ts:10–13`.
  - 보냉 h/1·−h/5: `realtime.ts:136–167` ↔ `foodLogistics.md:203–205`.
- 발견:
  - **중간 — JSON-plain 위반 상태(새 엔진):** `thermalBuffer`·`coolingBuffer` = `Float32Array`+`Uint32Array`(`temp/types.ts:85–88`, `hvac.ts:77–79`, `create.ts:92,126`), `hvacCoverage` = `Uint8Array`/`Uint32Array`(`temp/types.ts:79–84`). 모두 world 상태에 직접 들어 있음(`world/types/state.ts:276–277,310`). Float32 의미는 암묵 반올림에 기댐(`hvac.ts:94–99` 배열 대입, `realtime.ts:164` `Math.fround`).
  - **중간 — 날씨가 `storyteller` 스트림 사용**(`step.ts:267,274`): 명세가 정한 것(`realtime.md:83`)이지만 ARCH-05 "도메인별 격리" 취지(`ARCHITECTURE.md` ARCH-05 예시 "사냥 한 번 했다고 습격 구성이 바뀌지 않게")와 어긋남.
  - **중간 — world 접착층 순서 의존:** 커버 갱신 경로가 넷이다 — dirty(`step.ts:293`), 날씨 변화(`step.ts:277,295–296`), 수동 OFF·디버그 날씨(`commands.ts:115,123`), 신규·재가동 추정(`realtime.ts:79–91`). 여기에 차단 시 동결 규칙이 겹친다. 테스트가 이 순서를 고정함(`realtime.test.ts:131–170,363–375,452–492`). 이식 때 같은 순서를 재현해야 한다.
  - 낮음 — ARCH-01 역방향 import: `temp/weather.ts:8` → `../world/calendar`(`temp.md` §2 허용 목록에 없음).
  - 낮음 — 죽은/전용 코드: `isRaining`(`weather.ts:38`)·`createClimateState`(`weather.ts:24`)는 테스트만, `outdoorTemperature`·`TempConfig.outdoor`는 UI 전용(`realtime.md:87` "HUD 기온은 시뮬레이션에 사용하지 않는다"), 안 쓰는 인자 `anomalyOffset`(`weather.ts:125`)·`setWeather`(`weather.ts:105`), `findFormedRooms`는 지도 로직인데 temp에 있음(`hvac.ts:113–119`).
  - 낮음 — 하드코딩: 이상기후 종류를 `nextInt(0,1)` + 삼항으로 추첨(`weather.ts:71–74`, `ANOMALY_KINDS` `types.ts:9` 미사용). 경계 엡실론이 둘(`tempConfig.ts:5` 1e-6 vs 보냉용 `food.boundarySnapEpsilon` 1e-9 `realtime.ts:139`).
  - 낮음 — `computeHvacCoverage`가 `map.rooms[i].id === i`를 가정(`hvac.ts:24`). (해석) 지도 불변식으로 보이나 검증 안 함.
  - ARCH-03: 처음 바뀔 때 복사 후 쓰기(`hvac.ts:84–87`, `realtime.ts:59–66,143–150`) — 입력 mutate 없음. 비결정 없음.

### 판정: `손봐서 옮김` — 로직이 작고 순수하며 명세와 맞는다. typed array → plain 배열, 틱 타임스탬프 → 시계별 시각, 난수 스트림, 25/375틱 묶음만 고친다. 날씨도 `손봐서 옮김`. (해석) `findFormedRooms`는 지도/방 카드로, `outdoorTemperature`는 UI 쪽으로 옮기는 것이 자연스럽다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱 (10TPS·25틱·375틱 가정 → 30TPS/초 단위):
  - 날씨 버킷 375틱·오프셋 75(`worldConfig.ts:44`, `step.ts:294`), 잔열 25틱·오프셋 5(`worldConfig.ts:46`, `step.ts:298`).
  - 구간 h = 25/375(`realtime.ts:137,169`).
  - 절대 틱: 비 `untilTick`·이상기후 `startTick/endTick`(`temp/types.ts:11–17`, `weather.ts:66,76,88`), 공조 `hvacCooldownUntilTick`(`commandOps.ts:90–91`).
  - 시간 계산: 예고 시간 × tph(`weather.ts:66`), 유예일 계산(`weather.ts:67`).
  - 디버그 날씨 끝을 temp 버킷 오프셋에 맞춤(`commandOps.ts:138–141`).
  - 날씨 변화 판정이 `tick-1`과 비교(`step.ts:277,295`, `weather.ts:93`).
- RNG 스트림: `storyteller` → (해석) `weather`. 추첨 순서(이상기후 1% → 종류 → 기간, 아니면 비 3% → 기간, `weather.ts:65–90`)는 유지. 스트림 분리는 명세 변경이라 디렉터 결정 D6.
- 전투 중 콜로니 시계 정지 (해석 — 결정 D5): 날씨 추첨·예고는 달력 성격(colony). 잔열 충전·소진은 공조기 전력(real)과 짝이라 real이 자연스럽지만, 그 결과인 노출(작업·무드·회복 페널티)은 colony 성격. 보냉은 냉동 랙 전력(real)과 짝이지만 효과인 부패는 375틱 층(colony). 둘을 다른 시계에 두면 "전기는 먹는데 잔열은 안 참" 같은 어긋남이 생긴다.
- 명령/이벤트화:
  - `setBuildingEnabled`의 공조 분기(재가동 잠금 거부 `hvacCooldown`, OFF 시 커버 차분 소거 — `commandOps.ts:83–93`, `commands.ts:110–115`).
  - `debugSetWeather {weather, hours}` → `debug.setWeather`(거부 `invalidWeather`/`invalidTicks`, `commandOps.ts:129–136`).
  - GameEvent 후보: `weather.changed {weather}`, `weather.forecast {kind, start, end}`; `room.formed`(지도 카드). 노출 경고 이벤트는 지금 없음(로스터 배지 UI만) — (해석).
- 저장 형식: 잔열·보냉을 plain `number[]`(120×90=10,800칸) 또는 희소 `Record<tile, value>`로. 활성 비트셋은 파생(구판도 재구축 `save.ts:209–227`). 커버는 파생(`saveCodec.ts:121`). Float32 값을 유지하려면 `Math.fround`를 명시.
- 순수 함수 → 제자리 mutate 주의점:
  - 잔열이 바뀌면 방 메타 재계산(`realtime.ts:185–188`) — "처음 바뀔 때만 복사"(`hvac.ts:84–87,101–102`)로 변경을 감지하던 것을 '변경 플래그'로 바꿔야 한다.
  - `manualOff`는 OFF 전 커버를 먼저 잡아 둬야 한다(`realtime.ts:57`). 제자리 수정이면 핸들러에서 복사해 둔다.

### 테스트
- 그대로 쓸 것: `temp.test.ts:41`(잔열 방 번호 독립)·`:66`(심부 화상)·`:81,102`(예고·오프셋), `realtime.test.ts:100,117`(BFS — 순수 함수, config 유도).
- 고쳐 쓸 것: `realtime.test.ts:131`(동결), `:144,452,482`(수동 OFF), `:285`(TMP-51 오프셋 5), `:335,363`(TMP-52 전력 스텝), `:269,433`(MAP-100 경계), `foodLogistics.test.ts:551–583`(보냉) — 25틱·오프셋·world 헬퍼 의존. `temp.test.ts:111`(비정수 시간)은 Float32 의존 여부 확인 필요.
- 다시 써야 할 것: 저장(`realtime.test.ts:319,377,470`, `foodLogistics.test.ts:615–`), `hourly.test.ts:430`(debugSetWeather 버킷 정렬), `:464`(storyteller 스트림 오라클 — 스트림이 바뀌면).
- 설정 고정: `temp.test.ts:15–38` 한 곳(`realtime.test.ts:55–97`에도 `climateControl` 40 등 일부 중복).

### 크기·위험: 작음 — 위험: 커버 갱신·동결·수동 OFF 차분의 실행 순서가 미묘해 한 군데만 어긋나도 잔열이 조용히 틀어진다. 시계 배정도 미정.

### 내정 → 전투 최소 인터페이스
- `isCombatActive(): boolean` — 지금 공조·노출 코드는 전투를 전혀 모른다(`realtime.ts:168–189`). (해석) 시계 동결 시 잔열·노출을 멈출지 정하려면 이 값만 있으면 된다.
- `markRoomsAndHvacDirty()` — 지도 파괴 시(`map/structureHealth.ts:147`).
- 전투 쪽 난수 흐름과 분리된 날씨 스트림(현재는 공유, `step.ts:267`).
- "전투 전력 전환은 공조(2순위)를 끄지 않는다"(lock Q3-2 134) — 전력 카드의 `isStoppedInCombatMode` 경계와 같다.

### 디렉터 결정 필요
- D5 전투 중(colony 시계 정지) 잔열 충전/소진·기후 노출·냉동 보냉·날씨 진행(비 만료·이상기후 시작/끝)이 멈추는지 계속 흐르는지.
- D6 날씨 추첨을 스토리텔러와 같은 난수 흐름에 둘지(현 명세 `realtime.md:83`), 분리할지.

---

## 디렉터 결정 필요 (모음)
1. D1 태양광·실내등의 "게임 시각"과 쉘터 배터리 15일을 real/colony 중 어느 시계로 셀지. (전력 카드)
2. D2 새 엔진의 "게임 1시간 = 몇 초" 비율. 모든 시간당 수치의 이식 근거. (공통)
3. D3 HUD 전력 요약·위기 칩에 칸 모듈·사물함 동적 부하를 넣을지. (전력 카드)
4. D4 전력 정산 묶음 주기(2.5초) 유지 여부. (전력 카드)
5. D5 전투 중 잔열·노출·보냉·날씨 진행을 멈출지. (공조 카드)
6. D6 날씨 난수 흐름을 스토리텔러에서 분리할지. (공조 카드)

## 조사하지 못한 것
- 전체 `npm test`는 돌리지 않았다(지시). `power.test.ts`·`realtime.test.ts`·`temp.test.ts`만 개별 실행. `lockerHub`·`foodLogistics`·`hourly`·`save` 테스트는 읽기만 했다.
- UI·렌더 쪽(`ui/powerTemp.ts` 렌즈, `render/look.ts`·`render/gl/lighting.ts`)은 의존 위치만 확인했다.
- `src/sim/__bench__/powerBench.ts`(BNC-10~14) 내용은 검토하지 않았다.
- 지도 쪽 `enclosedDoors`·실내(지붕 75%) 판정과 `map.rooms[i].id === i` 불변식은 MAP 카드 영역이라 확인하지 않았다.
- `map/structureHealth.ts`의 파괴 → dirty 경로는 grep으로 위치만 확인했다.
- 스토리텔러가 공급량(`perAvgSupply`)을 쓰는 방식은 변동 구역이라 상세히 보지 않았다.
- 세이브 픽스처 JSON은 열지 않았다(규칙).
