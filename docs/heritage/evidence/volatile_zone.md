# S8 — 변동 구역 건강 기록 + 내정↔전투 경계 지도 (pocket-rim main `77409c6`)

## 요약 (5줄)
1. 변동 구역 코드(구현 10,438줄 · 설정 905줄 · 테스트 11,431줄/642개, 그 밖에 `r6World.test.ts` 22개 · `world/empAmmo.test.ts` 12개)에는 `Math.random`·`Date.now`·전역 `let`·sim→UI import가 없고, 입력을 제자리에서 바꾸는 곳도 찾지 못했다. 도메인 폴더(`combat`·`storyteller`·`orders`·`assist`)는 순수 함수이고 수치를 config에서 받으며, `src/arch.test.ts:138,154`가 import 경계를 지킨다.
2. 등급: 조명 sim **A** · 전투 코어/적 AI/스토리텔러/방벽/전력 전환/보조·스펠/1막·상단·합류/소집·대피령 **B** · 사물함·무장 **C**. 판정은 모두 `변동 구역 — 보류`이고, 1막·상단·합류만 (해석) `목록 밖 — 판정 보류`.
3. 구조 문제는 world 연결부에 몰려 있다: `combatStep.ts`(912줄, import 모듈 25개)가 스토리텔러 시간 처리·합류·상단·중계기까지 맡는다. 전투 작업 종류(`operateLever`·`gearSwap`·`gearReturn`·`lockerCraft`)가 내정 `Job` 유니언에 들어 있어서, 내정 switch 6곳 이상과 돌봄 배정이 이 작업들을 직접 알고 있다.
4. 경계는 질의 약 10개로 줄일 수 있다: 습격 중인지, 근무 중(징집)인지, 안전 구역, 타일 작업 잠금, 전투 전력 모드와 사물함 부하, 제작 일시정지, 보행 강제. 여기에 이벤트 약 6개(킬·습격 종료·예고·구조물 파괴·전력 전환·1막 완료)와 정착민 생성/삭제 훅이 더해진다(§3).
5. 가장 큰 위험 세 가지: (a) #69가 이 구역에 5,471줄을 Antigravity 독립 검수 없이 넣었다(디렉터 지시로 생략, 세션 안 서브에이전트 교차 검수·로컬 guard-check·CI는 거침)(스펠·엄폐·지혈·사냥·중계기·상단·합류·성채 안전 구역). (b) 벤치용 전투 루프 `arenaRun.ts`에는 R6~R8 규칙이 하나도 없다(검색 0건). (c) 내정 쪽 문자열 결합: 예약 키를 정규식으로 다시 읽고(`realtime.ts:92-99`), 사물함 제작 슬롯을 `building.state['craft0Recipe']`에 담는다(`lockerWorld.ts:14-24`).

---

## 0. 범위·방법
- 대상: 지시받은 목록 그대로다. 실제 이름이 다른 것은 아래와 같다.
  - `src/sim/power/fortPower*` 코드는 따로 없다. 테스트 `fortPower.test.ts`만 있고, 코드는 `src/sim/power/grid.ts:145-246`(`computePoweredFortCache`·`nearestPoweredRampartByTile`·`getConnectedFortSegment`)에 있다.
  - 사물함 전력 부하는 `src/sim/power/lockerLoad.ts`(34줄)에 있다.
  - "조명·암전 sim 쪽"은 `src/sim/power/balance.ts:27-32,222-230`과 `src/sim/world/realtime.ts:190-199`에 있다.
  - "비상령"은 코드에 없다. R0에서 삭제됐다(`src/data/ordersConfig.ts:7-8` 주석, ORD-60).
- 방법: `grep`·`sed`로 정적 확인만 했다(비결정·전역·mutate·리터럴·죽은 export·import 수·테스트 수). 테스트는 직접 돌리지 않았다. 메인 세션 기록(`(세션 임시 폴더 — 보존 안 됨)`, `test1.log`)에 따르면 전체 134파일 2,636개가 통과했다.
- #69(`77409c6`)가 이 구역에서 바꾼 양은 55파일 +5,471/−267줄이다(`git show --stat 77409c6 -- <대상>`). Antigravity 독립 검수(REV-07)는 디렉터 지시로 생략했고, 세션 안 검수·로컬 guard-check·CI는 거쳤다(PR #69 본문).

---

## 1. 하위 영역 건강표

| 하위 영역 | 주요 파일(줄) | import 모듈 수(최대) | 테스트(it 개수) | 등급 | 판정 |
|---|---|---|---|---|---|
| 전투 코어(명중·PRD·피해·사격·사기·격자·로스터) | `combat/{sight,accuracy,prd,damage,shot,morale,grid,breach}.ts`, `combat/types.ts`(1373), `combat/arena.ts`(143)·`arenaRun.ts`(650), `world/combatStep.ts`(912) 사격·결과부, `world/combatWorld.ts`(206) | combatStep 25, arenaRun 13 | combat 단위 136 + `combatWorld.test` 40 + `world/empAmmo.test` 12 | **B** | 변동 구역 — 보류 |
| 적 AI(FSM·압박·공성·사냥) | `combat/fsm.ts`(164)·`pressure.ts`(47)·`breach.ts`(83), `combatStep.ts:211-362` `runEnemyPhase` | fsm 8 | fsm 23 · pressure 8 · breach 21 · 사냥 4(`combatWorld.test.ts:926-981`) | **B** | 변동 구역 — 보류 |
| 스토리텔러·습격·경보 | `storyteller/{schedule,compose,budget,relayWaves}.ts`(864), `world/raidPreset.ts`(376), `world/gait.ts`(66), `combatStep.ts:750-800` | schedule 6 | storyteller 63 · raidPreset 18 · gait 30 | **B** | 변동 구역 — 보류 |
| 방벽·성채·구조물 체력 | `map/fortification.ts`(374)·`structureHealth.ts`(316), `world/fortWorld.ts`(79), `power/grid.ts:145-246`, `orders/shelter.ts` 성채부, `combatWorld.ts:140-170` | 5 이하 | fortification 47 · structureHealth 19 · fortWorld 29 · fortPower 6 · shelterCitadel 5 | **B** | 변동 구역 — 보류 |
| 사물함·무장(환복·소집·반납·제작) | `world/lockerWorld.ts`(81)·`actionLocker.ts`(360)·`commandLocker.ts`(176)·`combatMoves.ts`(405)·`musterEstimate.ts`(138), `power/lockerLoad.ts`(34), `orders/battleFormation.ts`(145) | actionLocker 13 | lockerHub 76 · lockerPower 10 · musterEstimate 13 | **C** | 변동 구역 — 보류 |
| 전투 전력 전환(배전반 레버·4순위 정지) | `combatMoves.ts:183-305`, `actionLocker.ts:120-151`, `commandLocker.ts:27-36`, `power/balance.ts:247-289`, `realtime.ts:92-115` | — | `lockerHub.test.ts:553,1017-1050` 등(combatPowerMode 26회 언급) | **B** | 변동 구역 — 보류 |
| 조명·암전(sim 쪽) | `power/balance.ts:27-32,222-230`, `realtime.ts:190-199` | — | `realtime.test.ts`(roomLights 등 14회), `lockerHub.test.ts:1018` | **A** | 변동 구역 — 보류 |
| 보조·스펠·엄폐·지혈 | `assist/aim.ts`(218), `combat/support.ts`(394)·`prd.ts`(62), `commandCombat.ts:302-470`, `combatGating.ts:115-164`, `combatStep.ts:885-912` | support 9 | assist 11 · spells 8 · support 9 · prd 10 · r6World 22 | **B** | 변동 구역 — 보류 |
| 1막 목표·상단·합류 | `world/act1World.ts`(225)·`relay.ts`(132)·`caravan.ts`(135)·`recruitment.ts`(10), `storyteller/relayWaves.ts`(83), `saveValidateAct1.ts`(63) | act1World 19 | act1World 27 · caravan 8 · recruitment 3 (relay 전용 파일 없음) | **B** | (해석) 목록 밖 — 판정 보류 |
| 소집·대피령(orders) | `orders/{battleFormation,shelter,state,types}.ts`(818), `commandCombat.ts:100-300` | 4 이하 | orders 32 · shelterCitadel 5 | **B** | 변동 구역 — 보류 |

### 1-1. 전투 코어 — B
- 좋은 점
  - 도메인이 순수하다. 난수는 넣어 주는 `RngState` 하나뿐이다(`combat/fsm.ts:4-6`, `combatStep.ts:421`의 `world.rng.combat`).
  - 수치 리터럴 검색에서 밸런스 수치는 나오지 않았다. 나온 것은 `0.5` 타일 중심과 `1e-9` 오차 정도다(`support.ts:120,164`).
  - 설정 스펙 테스트가 한 곳에 고정돼 있다(`combatConfig.test.ts` 14개, config 참조 55회).
- 발견
  - (중간) 결합이 넓다. `combatStep.ts`(912줄, 모듈 25개)가 습격 결과 단계 안에서 이런 일까지 한다.
    - 스토리텔러 시간 처리(`combatStep.ts:753-772`)
    - 합류·상단(`:774-775`)
    - 중계기 진행(`:865`)
    - 전리품을 보급 상자에 넣기(`:691-699`)
    - 사격 숙련 XP(`:583`)
  - (중간) 벤치 루프가 갈라져 있다. `combat/arenaRun.ts`(650줄)는 world 전투 단계와 따로 구현된 루프다. hunt·covered·selfTend·spell·rampart 검색이 0건이라 R6~R8 규칙이 빠져 있다. 벤치 결과가 실제 게임과 다를 수 있다.
  - (낮음) 중복이 있다.
    - 적 체력 배율 계산이 두 곳에 있다: `combatStep.ts:91-102`(`scaleHealthConfig` 사용)와 `commandCombat.ts:355-359`(같은 식을 직접 씀).
    - 잔해 id가 `structureHealth.ts:32`의 `DEBRIS_ID`와 `combatStep.ts:79`의 `COMBAT_DEBRIS_OBJECT`, 두 군데 있다.
  - (낮음) 죽은 코드: `COMBAT_DEBRIS_OBJECT`(`combatStep.ts:79`)는 참조 0건이다.
  - (낮음) 비용: 사격 한 번마다 표적 후보 전체를 다시 만들고(`combatStep.ts:425-443,462`), PRD 상수를 이분 탐색한다(`prd.ts:27-42,58`). 정착민 3~8명·적 10~20명 규모에서는 문제가 아니다.
  - (낮음) 테스트 공백: `runShotPhase`·`resolveCombatOutcomes`·`advanceSelfTend`를 직접 부르는 단위 테스트가 0건이다. `stepWorld` 통합 테스트로만 지켜진다.
  - (낮음) 타입 우회: `as SimEventDraft`(`combatStep.ts:87`, `commandCombat.ts:332,386`).
  - (낮음) 문서와 코드 어긋남: ARCH-06 3단계는 "정착민 작업 할당 → 적 AI" 순서다(`docs/ARCHITECTURE.md:80`). 코드는 WLD-132(`docs/spec/world.md:393`)를 따라 적 FSM을 먼저 돌린다(`step.ts:306-316`). 코드가 명세를 따른 것이고 ARCHITECTURE 문서가 낡았다.

### 1-2. 적 AI — B
- 좋은 점: `decideEnemyState`는 "첫 번째로 맞는 규칙" 방식의 순수 함수다(`fsm.ts:30-60`, CMB-37). 상태는 4개다(`combat/types.ts:934`).
- 발견
  - (중간) 책임이 나뉘어 있다. R8에서 넣은 사냥(hunt) 규칙이 FSM 밖에 있다.
    - 사냥 흐름장·캐시·`pressure.hunting` 설정이 world 쪽 `combatStep.ts:230-250,291-302`에 있다.
    - 이 상태 플래그는 `EnemyPressureState.hunting?: true`(`combat/types.ts:597`)로 저장된다.
  - (중간) 약한 테스트: `combatWorld.test.ts:978-980`의 `if (…) expect(…)`는 조건이 맞지 않으면 아무것도 검사하지 않는다(#69).
  - (낮음) 문서와 코드 어긋남: ARCH-07은 상태 5개('siege' 포함)와 exhaustive `switch`를 요구한다(`docs/ARCHITECTURE.md:98`). 코드는 상태 4개 + 규칙 목록이다. 명세 CMB-37은 규칙 목록 방식이다.
  - (낮음) 세이브 검증이 약하다. `pressure`·`health`는 "plain object인지"만 본다(`saveValidateCombat.ts:76`).
  - (낮음) 포탑: `autoTurret`가 전력 우선순위 키에만 있고 건물·로직은 없다(`src/data/powerConfig.ts:46`). 명세 orders.md:203의 "포탑 보유 시" 조건도 구현이 없다.

### 1-3. 스토리텔러·습격·경보 — B
- 도메인 자체는 A 수준이다.
  - 순수 함수이고 config에서 수치를 받는다(`schedule.ts:47-160`, `compose.ts:106-156`).
  - 테스트 63개(config 참조 84회)가 있다.
  - 비결정 요소가 없다. `2 * mtb` 같은 값은 균등 분포 식이다(`schedule.ts:145`).
- 발견
  - (중간) 이 시스템을 돌릴 주인이 따로 없다. 스토리텔러 시간 처리가 전투 결과 함수 안에서 매 틱 불린다(`combatStep.ts:866` → `:753`).
  - (중간) 시뮬 규칙이 이벤트 로그를 읽는다. `isRaidWarningIssued`가 `world.eventLog`를 훑는다(`gait.ts:50`). 이벤트 로그가 규칙 입력으로 쓰이는 셈이다.
  - (낮음) 난수 스트림 공유: `storyteller` 스트림을 날씨(`step.ts:264-274`), 습격(`combatStep.ts:707,769,854`), 상단·합류(`act1World.ts:53-139`)가 함께 쓴다. 명세가 정한 것이다(`docs/spec/storyteller.md:39`, `temp.md:30`). 그래서 날씨 추첨 순서가 습격 구성에 영향을 준다.
  - (낮음) `raidPreset.ts:315-345`가 `plannedRaid`를 손으로 조립한다. compose 결과 형태와 맞춰 두어야 하는 중복이다(플레이테스트용 프리셋).
  - (낮음) 넓은 입력: 예산을 잡을 때 지도 전체(`MapState`)를 받아 모든 구조물·건물을 훑는다(`budget.ts:38-55`). 이 순회는 습격 편성 때 1회다.

### 1-4. 방벽·성채·구조물 체력 — B
- 좋은 점: 순수 함수이고 테스트가 촘촘하다(47+19+29+6+5). 파괴 처리가 잔해·지정·청사진·dirty 깃발을 한 번에 정리한다(`structureHealth.ts:73-152`).
- 발견
  - (중간) 내정 규칙이 섞여 있다.
    - 지붕 지지·붕괴: `structureHealth.ts:192-288`. 내정 `construction.ts:37`과 `structureWorld.ts:12`가 쓴다.
    - 구조물 수리: `repairStructureAt` `:155`, `structureWorld.ts:117`.
    - 업그레이드 누적 비용·작업량: `fortification.ts:51-90`. `construction.ts:38`과 `structureFeature.ts`가 쓴다.
    - 방벽 오르내리기 판정: `fortification.ts:291`. 내정 이동 `actionMove.ts:250`이 쓴다.
    - 정착민 출구 차단 마스크: `fortification.ts:315` → `create.ts:359`.
  - (낮음) 죽은 코드: `nearestPoweredRampartByTile`(`power/grid.ts:197`)은 테스트에서만 쓴다. `computePoweredFortCache`의 BFS 분기(`grid.ts:169-194`)도 쓰이지 않는다. 호출하는 곳이 모두 `maxRangeTiles = 0`을 넘긴다(`combatWorld.ts:145`, `support.ts:254`).
  - (낮음) 파생 데이터를 저장한다. 안전 구역은 항상 자동인데(ORD-61) `shelter.safeZone` 타일 목록이 세이브에 들어간다(`saveValidateCombat.ts:65-70`). 성채가 닫혀 있으면 지도의 상당 부분이 될 수 있다.

### 1-5. 사물함·무장 — C
- 좋은 점: 통합 테스트가 촘촘하다(lockerHub 76개, 1,282줄).
- 발견
  - (높음) 결합이 넓다. 전투 작업 4종이 내정 `Job` 유니언에 있다(`world/types/jobs.ts:309,325,338,353,361`). 그래서 내정 코드 곳곳이 분기를 가진다.
    - `actions.ts:73-79,109-112`
    - `actionMove.ts:169-184`
    - `aiWorld.ts:55-60,90-94`
    - `jobPrimitives.ts:204-207`
    - `needsWorld.ts:121-127`
    - `gait.ts:19-25`
    - 돌봄 배정이 레버 작업자를 피해 가는 특수 규칙: `medicine.ts:196-197`
  - (높음) 문자열 결합이 두 군데 있다.
    - 제작 슬롯 상태를 건물의 자유 키 `building.state['craft{0|1}Recipe|Count|WorkDone']`에 저장한다(`lockerWorld.ts:14-24`, `actionLocker.ts:346-`).
    - 전력 쪽이 "지금 제작 중인 사물함"을 예약 키 정규식 `/^craftSlot:(\d+):[01]$/`로 다시 알아낸다(`realtime.ts:92-99`). 예약 키는 `jobCandidates.ts:685`에서 만든다.
  - (중간) 중복과 리터럴.
    - "사물함이 있는가"가 세 곳에 있다: `lockerWorld.ts:26`, `commandCombat.ts:127`(참조 0건, 죽은 코드), `musterEstimate.ts:29`.
    - "최고 티어"가 두 곳에 있다: `lockerWorld.ts:34`, `musterEstimate.ts:33`.
    - 티어 `>= 2` 리터럴이 네 곳에 있다: `commandCombat.ts:208,247`, `lockerWorld.ts:70`, `musterEstimate.ts:98`. 명세 WLD-202의 "티어 ≥ 2" 상수다.
    - 이 밖에 `lockerWorld.ts:52`의 `<= 1`, `actionLocker.ts:290`의 `> 1`, `saveValidateCombat.ts:176`의 `1..3`도 있다.
  - (중간) 작업 깜박임을 막는 패치가 쌓였다. R8에서 반납이 기다려 주는 작업 목록 `GEAR_RETURN_WAITS_FOR`(`combatMoves.ts:315`)와 돌봄의 레버 예외(`medicine.ts:194-197`)가 들어갔다. 둘 다 서로 다른 층이 같은 틱에 작업을 빼앗던 문제를 고친 흔적이다.
  - (낮음) 레버 예약 키 `lever:<id>`를 예약 헬퍼 없이 직접 쓴다(`combatMoves.ts:292`).

### 1-6. 전투 전력 전환 — B
- 좋은 점: PWR-70~73이 구현돼 있다.
  - 실내등을 끈다: `balance.ts:227`.
  - 4순위 설비를 정지한다: `balance.ts:285-289`.
  - 사물함 동적 부하: `lockerLoad.ts:10-29`.
  - 레버를 당긴 틱에 바로 재배분한다: `actionLocker.ts:150`의 `runPower(…,'dispatchOnly')`.
  - 모두 world 통합 테스트로 지켜진다(`lockerHub.test.ts:553,1017-1050`).
- 발견
  - (중간) "4순위"를 `power.loadShed.priority.combatLockerCraft` 값으로 알아본다(`balance.ts:286`). 이 키 하나를 튜닝하면 조리기·연구대(`powerConfig.ts:49`)가 정지 대상에서 빠지는 숨은 결합이다.
  - (낮음) 레버 작업이 4단계 행동 도중에 내정 전력 배분을 다시 돌린다(`actionLocker.ts:150`). 틱 안의 실행 순서에 기대는 구조다.

### 1-7. 조명·암전(sim 쪽) — A
- 규칙은 짧고 config에서 수치를 받는다. 밤이고 실내이고 망에 연결돼 있고 전투 전력 모드가 아니면 불이 켜진다(`balance.ts:27-32,224-230`). 어두우면 내정 작업 속도에 배율이 곱해진다(`realtime.ts:190-199`, `darkWorkMultiplier` `powerConfig.ts:41`). 전투 활동에는 어둠 배율이 없다(`balance.ts:31-32`의 `'domestic'`만).
- 화면 쪽 "기지 전체 암전" 연출은 sim 밖이다(WRP-21, `docs/spec/act1Wrap.md:31`).

### 1-8. 보조·스펠·엄폐·지혈 — B
- 발견
  - (중간) #69에서 `combat/support.ts`에 301줄이 들어갔지만 스펠 테스트는 8개다(`spells.test.ts` 281줄). 대신 `r6World.test.ts` 22개가 world 쪽을 지킨다.
  - (중간) 스펠·방전 펄스가 배터리 충전량(`map.buildingsById`)을 직접 깎는다(`commandCombat.ts:335,390`, `power/support.ts:67-110`).
  - (낮음) 스펠을 쓸 때마다 요새 전력 캐시를 지도 전체에서 다시 계산한다(`support.ts:254`). `world.fortCache`가 이미 있는데도 그렇다.
  - (낮음) `assist/aim.ts`는 sim 틱에서 쓰이지 않고 UI만 쓴다(`src/ui/combatHud.ts:7`). `applyHoldGrace`(`aim.ts:203`)는 테스트에서만 쓴다.
  - (낮음) 내부에서만 쓰는데 export된 것: `isTileRepairLocked`·`isRampartTile`·`isColonistCovered`·`isSelfTending`(`combatGating.ts:24,120,137,143`). `isEvacuating`(`:111`)은 참조 0건이다.
  - (낮음) `setColonistCover`가 방벽 판정을 직접 다시 쓴다(`commandCombat.ts:423-431`). `combatGating.ts:120`과 중복이다.

### 1-9. 1막 목표·상단·합류 — B, (해석) 목록 밖
- 좋은 점: 순수 함수이고 `storyteller` 스트림만 쓴다(`act1World.ts:1-6`). 세이브 잘못된 값 테스트가 있다(`act1World.test.ts:529-574`).
- 발견
  - (중간) 이 시스템들의 실행이 전투 결과 단계에 매달려 있다(`combatStep.ts:774-775,865`).
  - (중간) 합류자 등장 위치로 습격 스폰 타일 헬퍼를 빌려 쓴다(`act1World.ts:56` → `combatWorld.ts listRaidSpawnTilesForDirection`).
  - (낮음) 중계기(`relay.ts`)를 직접 부르는 단위 테스트가 0건이다. `act1World.test.ts` 통합 테스트로만 지켜진다(관련 언급 20회).
  - (낮음) `recruitment.test.ts`는 3개뿐이다.
  - 전부 #69에서 새로 생겼고 독립 검수를 받지 않았다.

### 1-10. 소집·대피령(orders) — B
- 좋은 점: 순수 함수이고 테스트 37개가 있다. 성채·실내 안전 구역 계산은 타입 배열 BFS다(`shelter.ts:22-130`).
- 발견
  - (중간) 잠재 세이브 파손: `removeColonist`(`create.ts:273-304`)는 combat 표 4개는 지우지만 `battleFormation`(preset·deployment·drafted)과 `powerLever.operatorId`는 그대로 둔다. 이 상태로 저장하면 `saveValidateCombat.ts:106`에서 거부된다. 현재 실제 호출처는 0건이다(정착민은 죽지 않음, WLD-170).
  - (낮음) 진형 검증이 colonistId가 실제로 있는지 대조하지 않는다(`saveValidateCombat.ts:55-63`).
  - (낮음) 죽은 코드: `getActiveOrders`(`orders/state.ts:25`)와 `ORDERS_CONFIG`/`OrdersConfig`(`src/data/ordersConfig.ts:13`)는 테스트에서만 쓴다.
  - (낮음) 위치가 엉뚱한 타입: 내정 타입 `FoodPolicy`가 변동 구역 폴더 `orders/types.ts:150`에 정의돼 있다. 내정 `needs/types.ts:19`가 이것을 다시 내보낸다.

---

## 2. 경계 지도

### 2-1. 내정 코드가 변동 구역에서 **읽는 값**
| 값(현재 이름) | 정의 | 읽는 내정 코드 | 효과 |
|---|---|---|---|
| 습격 중 `world.combat.raid !== null` | `world/types/state.ts:138` | `step.ts:158`(잔해 위 작업 해제), `jobCandidates.ts:569`(구조물 수리 후보 없음), `combatGating.ts:62,70,89`(잔해 동결·수리 정지), `gait.ts:55`(모두 달리기), `moodWorld.ts:28`(사격 재능) | 작업 동결·보행·무드 |
| 근무 중(징집) `isDrafted` = `battleFormation.drafted` | `combatGating.ts:19-21` | `jobs.ts:33`(작업 배정 제외), `jobNeeds.ts:128`(욕구 선점 제외), `medicine.ts:36,192`(치료 대상·돌봄 작업자 제외), `jobCandidates.ts:836`(대피 제외), `jobPrimitives.ts:63`(건강 활동 'combat'), `moodWorld.ts:28` | 소집으로 작업 중단 |
| 대피령 안전 구역 `shelter.active`·`safeZone` | `combatGating.ts:99-108` | `jobCandidates.ts:836-841`(구역 밖 후보 제외), `bedWorld.ts:7-12`(돌봄 길찾기 제한), `medicine.ts:228`(돌봄 중단), `combatMoves.ts:381-398` → `step.ts:316`(구역 밖 경로 취소) | 대피 |
| 타일 수리 잠금 `combat.lastHitTickByTile` + `isRepairLockedByCombat` | `combatGating.ts:23-58` | `jobCandidates.ts:146-154`, `actions.ts:96,128`(`isWorkBlockedByCombat`) | 건설·수리·운반 진척 정지 |
| 전투 전력 모드 `combat.combatPowerMode` | `state.ts:163` | `realtime.ts:114` → `balance.ts:227`(실내등 끔), `:250`(사물함 부하), `:286`(4순위 조리기·연구대·사물함 제작 정지), `lockerWorld.ts:65`(제작 정지) | 전력 일괄 차단 → 조리·연구 정지, 밤 작업 ×`darkWorkMultiplier`(`realtime.ts:197`) |
| 사물함 전력 수요·순위 `getCombatLockerLoad` | `power/lockerLoad.ts:10-29` | `balance.ts:247-268` | 전투 전력 수요 |
| 제작 중 사물함 id(예약 키에서 다시 읽음) | `realtime.ts:92-99` | `balance.ts:251` | 제작 부하 |
| 제작 일시정지 `isLockerCraftPaused` = `battleFormation.active ∨ combatPowerMode` | `lockerWorld.ts:64-66` | `jobCandidates.ts:662` | 사물함 제작 슬롯 |
| 사물함 제작 슬롯 `building.state['craft*']` | `lockerWorld.ts:14-24,44-46` | `jobCandidates.ts:654-720`(제작 후보·재료 확인), `actions.ts:112` | 제작 작업 |
| 습격 예고 `isRaidWarningIssued`(plannedRaid·eventLog) | `gait.ts:47-51` | `gait.ts:59-64` → `actionMove.ts:231` | 산책 금지. 시뮬 안에 "예고 → 작업 정지" 규칙은 없다. 작업 정지는 플레이어 소집으로만 일어난다 |
| 방벽 오르내리기 `classifyFortEdge` | `fortification.ts:291` | `actionMove.ts:250` | 이동 대기(WLD-154) |
| 출구 차단 마스크 | `fortification.ts:315` | `create.ts:359` → `pathfinding/flowField.ts:151-168` | 길찾기 |
| 지붕 지지·업그레이드 비용/작업량·수리·붕괴 | `structureHealth.ts:155,192-288`, `fortification.ts:51-90` | `construction.ts:37-38`, `structureWorld.ts:12,117`, `structureFeature.ts` | 건설 규칙(내정) |
| 청사진 환불 헬퍼 | `fortWorld.ts:22-48` | `structureWorld.ts:14`(지붕 붕괴) | 건설 |
| 요새 파생 캐시·성채 봉쇄·안전 구역 | `combatWorld.ts:140-170`, `orders/shelter.ts` | `step.ts:249-258`, `save.ts:3`, `create.ts:3` | 파생 캐시 |
| 전투 작업 종류(Job 유니언) | `world/types/jobs.ts:309-361` | `aiWorld.ts:55-60,90-94`, `needsWorld.ts:121-127`, `jobPrimitives.ts:204-207`, `actionMove.ts:169-184`, `actions.ts:73-79`, `medicine.ts:196-197` | 작업 체계 전반 |
| 사물함 존재(첫 습격 경고·스토리텔러 입력) | `lockerWorld.ts:26,73-81` | UI `src/ui/alerts.ts:13`, `combatStep.ts:765` | 경보 |
| `FoodPolicy` 타입 | `orders/types.ts:150` | `needs/types.ts:19` | 식량 |
| 세이브 검증·초기 상태 | `saveValidateCombat.ts`, `saveValidateAct1.ts`, `storyteller createStorytellerState`, `orders createOrdersState` | `saveEnvelope.ts:16-17`, `save.ts:25`, `create.ts:10,16,150-175` | 저장 |

### 2-2. 변동 구역이 내정 상태에 **쓰는 값**
| 쓰는 곳 | 쓰는 상태 | 근거 |
|---|---|---|
| 피격 → HP | `healthById[colonist]` | `combatStep.ts:517-519` |
| 지혈 완료 → 상처 치료 | `healthById` (`tendWounds`) | `combatStep.ts:902-905` |
| 사격·지혈 → 숙련 | `skillXp` (`trainSkill` shooting, `trainMedicine` selfTend) | `combatStep.ts:583,906` |
| 소집·징집 → 작업 취소·예약 해제 | `jobById`·`reservations`·`movementById` (`cancelJob`) | `commandCombat.ts:76-90,100-108` |
| 레버 작업자 선정 | `jobById`·`reservations['lever:<id>']`·`movementById` | `combatMoves.ts:281-301` |
| 환복·반납 작업 시작 | `jobById`·`movementById` | `combatMoves.ts:140-181` |
| 대피 강제 | 작업 취소·이동 작업 | `combatMoves.ts:381-398` |
| 습격 중 잔해 위 작업 해제 | `jobById` | `step.ts:157-169` |
| 구조물 파괴 | `map`(잔해·지정·청사진·dirty 깃발 전부) | `structureHealth.ts:93-151` |
| 파괴 후 정리 | 청사진 환불 아이템 드롭·작업 취소, 방벽 위 이동 대기 제거 | `combatStep.ts:190-200`, `fortWorld.ts:22-79` |
| 개인 연막 장전 | `storage.emergencySmoke` 차감 | `commandCombat.ts:132-148` |
| 사물함 제작 | 재료를 원격 차감(해치 → 랙), 출력은 `storage`에 지급하고 EMP탄은 `combat.ammoStock`에 넣음 | `actionLocker.ts:237-271,326-336` |
| 적 처치 전리품 | 보급 상자 아이템 | `combatStep.ts:691-699` |
| 스펠·기지 지원 펄스 | 배터리 충전량(`map.buildingsById`) | `commandCombat.ts:335,390`, `power/support.ts:67-110` |
| 레버 완료 | `combat.combatPowerMode` → 즉시 전력 재배분 | `actionLocker.ts:139-150` |
| 소집 → 대피령 연동 | `shelter`·`shelterLinkedToMuster` | `commandCombat.ts:199-206,217-219` |
| 중계기 래치·진행 | 건물 `enabled`, `relay` | `relay.ts:48-51,111-131` |
| 합류 | 정착민 생성(모든 per-colonist 표) | `act1World.ts:52-95` → `create.ts:208` |
| 상단 거래·포드 | `storage`·`credits`·보급 상자 | `act1World.ts:152-224` |
| 날씨와 공유하는 난수 | `rng.storyteller` | `step.ts:264-274`, `combatStep.ts:120`, `act1World.ts:33` |
| 정착민 생성/삭제 시 combat 표 | `combat.colonistById`·`gearedById`·`coveredById`·`selfTendById` | `create.ts:248-256,297-302` |

### 2-3. 오가는 이벤트
| 이벤트(causeKey) | 내는 곳 | 시뮬 안에서 받는 곳 | 비고 |
|---|---|---|---|
| `enemyKilled`(combat) | `combatStep.ts:822-827` | `moodWorld.ts:106,111`(킬 열기·지휘관 보너스) | 사기 |
| `raidEnded`(combat, outcome) | `combatStep.ts:853` | `moodWorld.ts:107`(승리) | 사기 |
| `raidWarning`(combat, source radar/sign/detector) | `combatStep.ts:785,788` | `gait.ts:50`(eventLog를 읽음) | 산책 금지·UI 경보 |
| `raidStarted`(combat) | `combatStep.ts:732` | (UI) | |
| `combatPowerSwitched`(power, on) | `actionLocker.ts:143-148` | (UI 암전 연출) | |
| `structureAttacked`·`structureDestroyed`·`repairBlockedByCombat`·`shotResolved`·`combatantDown`·`commanderKilled`·`empPulse`·`rampartPulse`·`emergencyReinforce`·`baseSupportUsed`·`enemyExited`(combat) | `combat/types.ts` CombatEventDraft | (UI) | |
| `enemyEscaped`(combat) | `combatStep.ts:832` | — | |
| `act1Completed`(combat)·`relayActivated`·`colonistJoined`·`caravanArrived/Departed`·`caravanDroneDispatched`·`emergencyPodDropped`(labor) | `relay.ts:47,129`, `act1World.ts` | — | |
| `commandRejected`(system) 사유 `noCombatLocker`·`colonistUnavailable`·`notOnRampart`·`notBleeding`·`noPowerPanel`·`relayLatched` 등 | `commandCombat.ts`·`commandLocker.ts`·`relay.ts` | — | |
| (내정 → 전투) 정착민 행동불능 | `lifeById` 변화 | `moodWorld.ts:37-38,127-128`(다운 동료 수), `lockerWorld.ts:57`(즉시 반납) | 이벤트가 아니라 상태 비교 |
- 참고: `shelterBatteryLow/Depleted`(power)는 해치 배터리 이벤트이고 대피령과는 무관하다(`balance.ts:213-220`).

### 2-4. (참고) 변동 구역이 내정에서 읽는 값
- 사기가 사격에 미치는 영향: `moraleEffect(mood).accuracy/fireRate` → 명중·연사 페널티(`combatStep.ts:565,574-575`).
- 숙련: 사격 레벨(`:572`), 의술(지혈 시간 `commandCombat.ts:457-461`, 치료 `combatStep.ts:901`).
- 건강: 상태·부상 효과(`combatStep.ts:557,574`), 출혈·중상·요양 정책(`lockerWorld.ts:56-62`, `combatMoves.ts:273`).
- 연구 완료: 복장 잠금(`commandCombat.ts:151-158`).
- 창고 연막 재고(`commandCombat.ts:139`).
- 경보 레이더 전력 슬롯(`combatWorld.ts:121-129`).
- 스토리텔러 입력: 정착민 수(`combatStep.ts:755`), 평균 전력 공급(`:756`), 기지 자산(`budget.ts:38-55`), 중계기 상태(`:767`).
- 이동: 방벽 이동 대기 `movementById.edgeWait`(`combatStep.ts:561-562`), 내정 길찾기 비용 `nav.moveCost`(`combatWorld.ts:73`).

---

## 3. "내정 쪽이 전투 쪽에 바라는 최소 인터페이스" (설계 아님)
지금 코드가 실제로 쓰는 경계(§2)를 이름과 의미로 일반화한 목록이다. 전투 쪽 내부 구조나 규칙은 정하지 않는다.

### 3-1. 질의(값)
| 이름(가칭) | 의미 | 지금 대응하는 코드 |
|---|---|---|
| `isRaidActive(): boolean` | 적이 기지에 와 있는 동안 참 | `world.combat.raid !== null` (6곳 이상) |
| `isPawnOnDuty(pawnId): boolean` | 전투 쪽이 그 정착민을 데려가 있음. 작업 배정·욕구 선점·돌봄 작업자에서 빠지고, 건강 활동은 'combat' | `isDrafted` |
| `isPawnBusyWithCombatErrand(pawnId): boolean` | 근무는 아니지만 전투 쪽 심부름(레버·환복·반납)을 하는 중이라 내정이 빼앗으면 안 됨 | `medicine.ts:196-197`, `combatMoves.ts:315` |
| `safeZone(): ReadonlySet<tile> \| null` · `isPawnEvacuating(pawnId)` | 대피가 걸리면 그 정착민의 작업·침대·돌봄 경로를 이 구역 안으로 제한(근무자는 예외) | `getEvacuationZone`, `isEvacuating` |
| `isTileWorkLocked(tile): boolean` | 최근 피격·습격 중 잔해 때문에 건설·수리·운반·해체 진척을 멈춤 | `isTileRepairLocked`·`isDebrisFrozen`·`isWorkBlockedByCombat` |
| `isStructureRepairAllowed(): boolean` | 구조물 수리를 해도 되는가 | `jobCandidates.ts:569`, `combatGating.ts:89` |
| `combatPowerOverride(): { lightsOff: boolean; stoppedPriorities: … }` | 전투 쪽이 전력에 거는 일시 제약 | `combatPowerMode` + PWR-71 |
| `combatPowerDemand(buildingId): { demand, priority } \| null` | 전투 설비(사물함 등)의 동적 부하 | `getCombatLockerLoad` |
| `isCraftingPausedByCombat(buildingId?): boolean` | 전투 준비·전환 중 제작 정지 | `isLockerCraftPaused` |
| `gaitOverride(pawnId): 'run' \| 'noStroll' \| null` | 습격 중엔 모두 달리기, 예고가 나오면 산책 금지 | `gait.ts:55,59-64` |
| `pawnCombatContext(pawnId): { activity: 'combat'\|'other'; hoursSinceCombatEnded: number\|null }` | 건강 규칙(광전사 통증 등)이 받는 입력. 지금 `hoursSinceCombatEnded`는 항상 null | `jobPrimitives.ts:60-66`, `health.ts:166-168` |
| `isRaidWarned(): boolean` (또는 경보 상태) | 예고가 나왔는가. 지금은 이벤트 로그를 훑어서 알아냄 | `isRaidWarningIssued` |

### 3-2. 이벤트(전투 → 내정)
- `enemyKilled { commander: boolean }` → 사기 킬 효과.
- `raidEnded { outcome }` → 사기 승리 효과.
- `raidWarning { arrivalTick, source }` → 보행·경보.
- `structureDestroyed { tiles, kind }` → 내정 정리: 청사진 환불, 작업 취소, 이동 대기 제거, dirty 깃발.
- `combatPowerChanged { on }` → 즉시 전력 재배분.
- `actCompleted` (1막 목표 완료).

### 3-3. 생명주기·명령 훅
- `onPawnAdded(pawnId)` / `onPawnRemoved(pawnId)`: 전투 쪽 per-pawn 표와 진형·레버 참조를 만들고 지운다. 지금은 `create.ts:248-256,297-302`가 일부만 한다(§1-10의 잠재 버그).
- 플레이어 명령이 내정에 남기는 효과:
  - 소집·징집: 작업 취소.
  - 소집 해제: 반납 작업.
  - 대피령 토글: 안전 구역.
  - 전력 토글: 레버 작업.
- 내정 작업 체계에 전투 쪽 "작업 종류"를 등록하는 방법: 지금은 `Job` 유니언에 직접 넣어 두었다.

### 3-4. 반대 방향(전투 쪽이 내정에 기대는 값) — 참고
- 정착민 능력치: 사격·의술 레벨, 사기 효과(명중·연사), 건강 상태·부상 효과, 출혈.
- 피해 적용: `applyDamage`로 HP에 반영.
- 숙련 XP 지급.
- 창고 재고 차감·지급: 연막, 제작 재료·출력, 전리품.
- 배터리 충전량 조회·방전.
- 경보 레이더 전력.
- 스토리텔러 입력: 정착민 수, 기지 자산, 평균 공급, 중계기 상태.
- 길찾기: `nav.moveCost`, 내정 이동 대기 상태.

---

## 4. 새 엔진 적합성 메모 (변동 구역 공통 — 판정과 무관한 사실 기록)
- **틱 단위가 박혀 있다.**
  - 전투 수치가 10 TPS 틱 단위다: `combatConfig.ts`의 `cycleTicks`(6종)·`cooldownTicks`(5)·`durationTicks`(3)·`disruptTicks`·`stunTicks`·`slowTicks`·`noTargetTicks`(`:267`), `combatWorldConfig.ts`의 `leverTicks`·`gearSwapTicks`·`gearReturnTicks`·`tendWorkTicks`·제작 `workTicks`.
  - 실제 초 리드: `detectorLeadRealSeconds × ticksPerRealSecond1x`(`compose.ts:99`, `raidPreset.ts:317-318`).
  - 중계기 진행은 1틱에 1씩 오른다(`relay.ts:125`).
  - 사냥 흐름장 캐시가 `realtime.ticksPerStep`(25)에 기댄다(`combatStep.ts:241-244`).
  - 스토리텔러는 375틱 시간 버킷의 오프셋 300에서 돈다(`worldConfig.ts:44`).
- **RNG 스트림.**
  - `combat` 스트림: 사격(`combatStep.ts:421`), 디버그 피해(`commands.ts:206`).
  - `storyteller` 스트림: 날씨·습격·상단·합류가 함께 쓴다(명세).
- **두 시계 (해석).**
  - real 시계로 보이는 것: 사격·적 이동·출혈·레버·환복·지혈·스펠 쿨다운.
  - colony 시계로 보이는 것: 습격 간격(일 단위)·상단·합류 일정·공급 표본.
  - 어느 쪽인지 애매한 것: 탐지기 예고(실제 초 단위), 중계기 진행(전력이 들어온 시간).
- **이벤트를 상태처럼 쓰는 곳.** `gait.ts:50`이 저장된 eventLog를 규칙 입력으로 쓰는데, 새 엔진은 이벤트를 world에 저장하지 않는다. `moodWorld.ts:106-107`은 같은 틱 이벤트 초안을 읽는다.
- **JSON-plain.**
  - `combatNav`(타입 배열 흐름장)와 `fortCache`가 WorldState에 optional 키로 들어 있다(`state.ts:366,371`). 세이브에서는 빠진다(`save.ts:249`, `saveCodec.ts:115`).
  - optional 필드(`stunnedUntilTick?`·`slowedUntilTick?`·`ammoStock?`·`pressure.hunting?`)는 키가 없는 방식으로만 쓰인다. `selfTendById`는 `delete`로 지운다(`combatStep.ts:896,907`).
  - `Map`/`Set`은 모두 함수 안 지역 변수다(§0 검색).
- **순수 함수 반환 → 제자리 mutate로 바꿀 때 주의.**
  - 같은 틱 스냅샷에 기대는 곳이 있다: `stageStart` 스냅샷(`step.ts:320`), 레버 즉시 재배분(`actionLocker.ts:150`).
  - "같은 객체면 변화 없음" 판정에 기대는 곳이 있다: `next === world.battleFormation` 등(`commandCombat.ts:101,178`).

---

## 5. 디렉터 결정 필요
1. **상단·합류·1막 목표(중계기)의 분류.** 변동 구역인지 목록 밖(내정)인지 정해야 한다. 지금은 스토리텔러 시간 버킷과 `storyteller` 스트림을 공유하고, 전투 결과 단계 안에서 돈다(`combatStep.ts:774-775,865`).
2. **구조물 체력의 비전투 측면.** 지붕 지지·붕괴, 구조물 수리, 업그레이드 누적 비용·작업량, 방벽 오르내리기가 변동 구역 파일 안에 있고 내정 건설·이동이 쓴다(§1-4). (해석) 내정 쪽으로 보고 경계 표에 넣었다.
3. **`storyteller` 스트림 공유.** 날씨(내정)와 습격(변동 구역)이 같은 스트림을 쓰는 것은 명세 사항이다(`docs/spec/storyteller.md:39`, `temp.md:30`). 분류에 따라 유지할지 다시 정할 대상이다.
4. **전투 전력 전환이 내정을 멈추는 범위.** 지금은 조리기·연구대·실내등까지 멈춘다(PWR-70/71). 변동 구역 재설계 결과에 따라 내정 쪽 효과(식사·연구·밤 작업 속도)가 바뀐다.

---

## 6. 조사하지 못한 것
- 명세↔구현 전수 대조는 하지 않았다(`docs/spec/combat.md`·`storyteller.md`·`orders.md`·`world.md` §4-14·§4-22·§12, `act1Wrap.md`). 확인한 것은 PWR-70~72, WLD-132·202·204, CMB-37 일부, ARCH-06/07 문서뿐이다.
- 테스트는 직접 돌리지 않았다. 통과 여부는 메인 세션 기록만 봤다. 커버리지 측정도 하지 않았다.
- `src/ui`·`src/render`가 변동 구역 상태를 읽는 경로(`combatHud.ts`·`combatScreen.ts`·`alerts.ts`·GL 조명)는 이름만 확인했다(S9 담당).
- 발전기 설계(`power/balance.ts`의 발전·연료·과열)와 그 밖의 전력 코드는 변동 구역 목록에 있지만 이번 대상 파일 밖이라 보지 않았다.
- `src/sim/__bench__/combatBench.ts`·`act1Batch.ts`·`tickBench.ts` 본문은 보지 않았다(설정 파일과 호출 관계만 확인).
- 결정성(같은 시드 → 같은 해시)은 직접 확인하지 않았다. 정적 검색으로 비결정 요소가 없다는 것만 확인했다.
- 거대 세이브 픽스처(`src/sim/world/fixtures/*.json`)는 규칙대로 열지 않았다.
