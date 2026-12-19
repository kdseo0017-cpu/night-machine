# 떼어 쓰기 지도 — 구판 Pocket Rim(`77409c6`) → Night Machine(`e34500b`)

> 이 문서는 구판 코드 가운데 **무엇을 새 엔진으로 옮기고, 무엇을 고치고, 무엇을 새로 쓰고, 무엇을 버릴지** 시스템마다 판정한다.
> 근거 줄 번호는 구판 `77409c6` 기준이고, 새 엔진 쪽은 `night-machine/...`으로 적었다. "(해석)"은 분석 세션의 판단이다.
> 디렉터 결정이 필요한 항목은 §9의 `D번호`로 모았고, 쉬운 요약은 [`README.md`](README.md)에 있다. 건강 등급의 근거는 [`HEALTH_CHECK.md`](HEALTH_CHECK.md)에 있다.
> 새 엔진에서 근거로 쓴 것은 엔진 규약뿐이다: 틱·두 시계·RNG·직렬화·명령/이벤트·위생. 새 게임의 설계 문서는 판정 근거로 쓰지 않았다.
> **변동 구역**은 건강만 기록하고 판정은 "변동 구역 — 보류"로 둔다(§7). 경계는 값과 이벤트만 적는다(§8). 변동 구역의 설계는 결정하지도 제안하지도 않았다.

## 0. 읽는 법
판정 다섯 가지:
| 판정 | 뜻 |
|---|---|
| **그대로 옮김** | 엔진과 무관한 순수 코드. 이름·import만 바꾸면 된다 |
| **손봐서 옮김** | 규칙과 테스트는 살리고, 시간 단위·상태 모양·연결부를 새 엔진에 맞게 고친다 |
| **다시 씀** | 명세(규칙 목록)와 테스트 시나리오는 참고하되 코드는 새로 짠다 |
| **버림** | 새 엔진에 이미 대체물이 있거나, 쓰이지 않는 코드다 |
| **변동 구역 — 보류** | 새 게임에서 설계가 바뀔 구역. 건강만 기록하고 판정하지 않는다 |

- "판정 보류"(변동 구역이 아닌 것)는 디렉터 결정 하나에 판정이 달린 경우다.
- 크기: 작음(1~2일 안쪽), 중간, 큼. 옮길 코드 줄 수와 연결부 개수로 판단했다(해석).

## 1. 한눈에 보기
| # | 시스템 | 건강 | 판정 | 크기 | 위험 | 카드 |
|---|---|---|---|---|---|---|
| 1 | 전력과 우선순위 차단 | B | 손봐서 옮김 (발전기·전투 전환·조명·지원 방전·방벽 전력·사물함 부하는 **변동 구역 — 보류**) | 중간 | 중간 | [§3-1](#3-1-전력과-우선순위-차단) |
| 2 | 공조(HVAC)·잔열/보냉·기후 노출·날씨 | B | 손봐서 옮김 | 작음 | 낮음~중간 | [§3-2](#3-2-공조hvac잔열보냉기후-노출날씨) |
| 3a | 식량 — 작물 | A | 손봐서 옮김 | 작음 | 낮음 | [§3-3](#3-3-식량-작물냉장-보관레시피-4종식량-정책) |
| 3b | 식량 — 냉장 보관·부패 | B | 손봐서 옮김 | 작음~중간 | 중간 | 같은 절 |
| 3c | 식량 — 조리·레시피 4종 | B | 손봐서 옮김 | 작음 | 낮음 | 같은 절 |
| 3d | 식량 — 식량 정책·급식 | B | 손봐서 옮김 | 작음 | 낮음 | 같은 절 |
| 4 | 사기 5단계 | B | 손봐서 옮김 (옛 시간 함수는 버림) | 작음 | 낮음 | [§3-4](#3-4-사기-5단계) |
| 5 | 전용방(기능실) 4종 | B | 손봐서 옮김 | 작음 | 낮음 | [§3-5](#3-5-전용방기능실-4종) |
| 6 | 1×1 모듈과 물류 | B | 손봐서 옮김 (`items/`는 그대로 옮김) | 중간 | 중간 | [§3-6](#3-6-11-모듈과-물류) |
| 7 | 작업표 7열과 기술 | B | 손봐서 옮김 | 중간 | 중간 | [§3-7](#3-7-작업표-7열과-기술) |
| 8a | 건강 코어(쓰러짐·출혈) | A | 손봐서 옮김 | 작음 | 낮음 | [§3-8](#3-8-건강쓰러짐응급처치) |
| 8b | 치료·의료 작업(응급처치) | B | 손봐서 옮김 (자가 지혈은 변동 구역 — 보류) | 중간 | 중간 | 같은 절 |
| 9 | 연구 | A | 메커니즘 **그대로 옮김**, 연결 손봐서 옮김, 노드 표는 **변동 구역 — 보류** | 작음 | 중간 | [§3-9](#3-9-연구) |
| 10 | 제작 | B | 범용 기제 **다시 씀**(`preemptBench`는 그대로), 사물함·레시피는 **변동 구역 — 보류** | 작음 | 판정 보류(D7) | [§3-10](#3-10-제작) |
| 추가 | 작업 배정·예약 | **C** | **다시 씀** | 큼 | **높음** | [§4-1](#4-1-작업-배정예약-추가함) |
| 추가 | 욕구(허기·휴식) | B | 손봐서 옮김 | 작음 | 낮음 | [§3-3](#3-3-식량-작물냉장-보관레시피-4종식량-정책) 3e |
| 추가 | 건설·청사진·철거·지정 | B | 손봐서 옮김 | 큼 | 중간 | [§4-2](#4-2-건설청사진철거지정-추가함) |
| 추가 | 길찾기 | A | **그대로 옮김** (`buildNav`·`careNav`는 손봐서) | 작음 | 낮음 | [§4-3](#4-3-길찾기-추가함) |
| 추가 | 맵 격자·레이어 / 지도 생성 | B | 격자 손봐서 옮김 / 생성 규칙 **판정 보류**(D5) | 중간 | 중간 | [§4-4](#4-4-맵-격자생성-추가함) |
| 추가 | 틱 파이프라인 | B | 다시 씀 | 큼 | 높음 | [§4-5](#4-5-틱-파이프라인시간달력호스트-루프-추가함) |
| 추가 | 시간·달력 | B | 손봐서 옮김 | 중간 | 높음(D1) | 같은 절 |
| 추가 | 호스트 루프 | A | 손봐서 옮김 (prev/curr 보간은 다시 씀) | 작음 | 낮음 | 같은 절 |
| 추가 | RNG | B | 버림 (새 `ctx.rng`로 대체, 추첨 순서 명세만 살림) | 작음 | 중간 | [§4-6](#4-6-rng명령이벤트엔티티-모양-추가함) |
| 추가 | 명령·이벤트 | B | 목록 손봐서 옮김 + 디스패처 다시 씀 | 중간 | 낮음 | 같은 절 |
| 추가 | 엔티티·상태 모양 | B | 다시 씀 | 중간 | 중간 | 같은 절 |
| 추가 | 세이브 | B | 포트 그대로 / 슬롯 손봐서 / 봉투·캐시 재생성 다시 씀 / 전투 검증 보류 | 중간 | 중간 | [§4-7](#4-7-세이브-추가함) |
| 추가 | UI·앱·렌더 | B | 렌더 본체·React 화면 버림, 앱 배선 다시 씀, 표시 모델·카탈로그 손봐서 | 큼 | 낮음 | [§4-8](#4-8-ui앱렌더-추가함) |
| 변동 | 전투·적·습격·방벽·무장 등 | A~C | **변동 구역 — 보류** | — | — | [§7](#7-변동-구역--보류-목록-건강만) |

## 2. 공통 이식 규칙 (모든 카드에 적용)

### 2-1. 시간 척도 — 가장 먼저 정할 것 (D1)
- 구판: 10틱/초, **1틱 = 게임 9.6초**, 게임 1시간 = 375틱 = 1배속 37.5초, 하루 = 15분(`src/data/worldConfig.ts:27`, `docs/ARCHITECTURE.md:67`).
- 새 엔진: 30틱/초, 시계는 실제 '초'뿐이고 "게임 1시간" 개념이 없다(`night-machine/src/core/types.ts:12-22`, `night-machine/src/config/index.ts`의 `tickRate 30`).
- 구판 설정에 틱 단위 키가 약 90개, 시간·일 단위 키가 약 82개 있다([`evidence/core_tick_time_rng_commands.md`](evidence/core_tick_time_rng_commands.md) 카드 2).
  - **작업량이 '틱 수'로 적혀 있다.** 레시피 120~260(`foodConfig`), 파종·수확 100(`foodConfig.ts:46-47`), 제작 300(`combatWorldConfig.ts:36-41`), 지혈 30(`combatWorldConfig.ts:47`)이 그렇다. 30TPS에서 그대로 쓰면 **모두 3배 빨라진다.** "작업 초" 또는 "게임 분"으로 바꿔야 한다.
  - "시간당" 수치(HP/h, RP/h, 허기/h, 부패 1/shelfLife/h)는 `rate × dt ÷ (게임 1시간의 초)`로 옮긴다.
- 그래서 **게임 1시간이 실제 몇 초인지가 모든 카드의 환산 근거**다. 이것이 정해지기 전에는 수치를 옮길 수 없다.

### 2-2. 두 시계 배정 (D2)
- 새 엔진: `state.combat`이 참이면 `colony` 시스템은 돌지 않는다(`night-machine/src/core/sim.ts:88-100`, `night-machine/src/sim/types.ts:22-27`).
  - 엔진 코드 주석에 이미 적힌 배정: **real** = 전투·기계 이동·전력·출혈, **colony** = 허기·작물·연구·여정 일수(`night-machine/src/core/types.ts:6-10`).
- 구판에는 시계 멈춤이 없다. 습격 중에도 내정이 모두 돌았다. 예: 공조·노출 코드는 전투를 모른다(`src/sim/world/realtime.ts:168-189`). 제작만 소집·전투 전력 때 멈췄다(`src/sim/world/lockerWorld.ts:64-66`).
- 아래 표는 **정해야 할 목록**이다. 분석 세션은 답을 정하지 않았다.

| 과정 | 엔진 주석 | 구판에서 기대는 것 | 비고 |
|---|---|---|---|
| 전력 정산·차단·축전 | real | 25틱 층 | 이미 정해짐 |
| 출혈 | real | 매 틱 | 이미 정해짐 |
| 허기 | colony | 매 틱 | 이미 정해짐 |
| 작물 성장 | colony | 375틱 버킷 | 이미 정해짐 |
| 연구 진척 | colony | 작업 틱 | 이미 정해짐 |
| 휴식·탈진 | ? | 매 틱 | 허기와 같은 묶음일지 |
| 자연 회복·중상 완치·침대 회복 | ? | 매 틱 | colony면 전투 중 HP가 오르지 않는다 |
| 사기 수렴 / 전투 기억 충격 | ? | 25틱 수렴 + 즉시 가감 | 충격은 전투 이벤트라 real일 수 있다 |
| 부패 / 냉동 보냉 | ? | 375틱 / 25틱 | 보냉은 전력(real)에 붙어 있다. 둘이 다른 시계면 "전투 중 냉동 랙 정전 → 보냉 소모 → 부패는 안 함"이 생긴다 |
| 잔열·기후 노출 | ? | 25틱 | |
| 날씨 | ? | 375틱 | |
| 달력 시각 → 낮밤·태양광·실내등 | ? | `hourOfDay` | colony면 전투 중 해가 멈춘다 |
| 쉘터 배터리 15일 | ? | 시간 단위 | 발전 설계(변동 구역)와 함께 |
| 내정 작업 진척(건설·운반·조리·파종·제작) | ? | 매 틱 | 정착민 이동은 real |
| 상단·합류·중계기 | ? | 시간 버킷 | 분류부터 미정(D13) |

- 주의(해석): 절대 시각 값마다 어느 시계(`clock.tick` 또는 `clock.colonyTick`)로 잴지 정해야 한다. 예: `lastMealStartTick`, `restartTick`, `berryRegrowByTile`, `memoryUntilTick`. **두 시계를 섞어 비교하면 전투로 시계가 멈출 때 버그가 된다.**
- "전투 중"의 시작과 끝(경보·소집·습격 시작·소탕)은 변동 구역이 정할 경계값이다. 내정 쪽은 참/거짓 하나만 받으면 된다(§8).

### 2-3. 순수 함수 → 제자리 수정
- 구판 sim은 새 `WorldState`를 돌려준다(ARCH-03). 새 엔진의 시스템은 월드를 **제자리에서 고친다**.
- 구판에는 "같은 객체인가"로 판단하는 곳이 있다. 제자리 수정에서는 이 판단이 **늘 참이 되어 조용히 깨진다**:
  - `src/sim/world/jobCandidates.ts:786-787` `if (trial === world) continue;`(작업대 양보 판정)
  - `src/render/terrainCache.ts:37-44`(지형 캐시 갱신), `src/host/host.ts:36-40`(prev/curr 보간)
  - `advanceMorale`의 시작/끝 스냅샷 비교([`evidence/morale_rooms.md`](evidence/morale_rooms.md) ④)
- 반대 방향의 함정도 있다. 운반자와 환자 위치가 **같은 객체 참조**를 공유한다(`src/sim/world/medicine.ts:136`). 제자리 수정에서는 한쪽을 고치면 다른 쪽도 바뀌고, 불러오기 뒤에는 참조가 끊긴다.
- 순수 도메인 함수(`src/sim/<도메인>/`)는 대부분 그대로 쓸 수 있다. 바뀌는 것은 `src/sim/world/`의 연결부다.

### 2-4. typed array와 파생 캐시
- 새 엔진 상태는 JSON-plain이어야 한다. `canonicalJson`은 평범하지 않은 값을 만나면 예외를 던진다(`night-machine/src/core/serialize.ts:12-38`).
- 구판 상태 안에 typed array가 10곳 넘게 있다([`evidence/save_pathfinding_map.md`](evidence/save_pathfinding_map.md) "JSON-plain 위반 목록").
  - **저장되는 것:** `thermalBuffer`·`coolingBuffer`(`Float32Array`). → `number[]` 또는 희소 `Record<tile, number>`로. `Math.fround`를 남길지 정한다.
  - **파생 캐시:** `nav`·`powerGrid.netByTile`(`Int32Array`)·`roomIdByTile`(`Int32Array`)·`hvacCoverage`·`buildingIdByTile`·선반 인덱스 등. → 상태 밖에 둬야 한다.
- **엔진 공백 E1:** 새 엔진에는 "해시되지 않는 파생 캐시 자리"와 "불러온 뒤 재생성" 훅이 없다. 구판은 불러올 때 캐시 9종을 재생성한다(`src/sim/world/save.ts:143-266`). 이 자리를 먼저 만들어야 전력·방·길찾기·물류를 옮길 수 있다(엔진 판단, §9-2).

### 2-5. RNG 스트림
- 구판: 4스트림 `mapGen`·`storyteller`·`combat`·`colonist`이 `world.rng`에 있고 배열 순서로 시드를 만든다(`src/sim/rng/rng.ts:70-76`). 새 엔진: 이름으로 시드를 만든다(`night-machine/src/core/rng.ts:23-30`). **같은 시드라도 판이 달라진다.**
- 내정 코어 10개 시스템은 **거의 난수를 쓰지 않는다.** 전력·공조(날씨 제외)·식량·사기·방·모듈·연구·제작·건강·의료 모두 0회다(각 카드 "RNG" 항목).
- 매핑(해석, 이름은 엔진 예시 "story"·"combat"·"crew"를 따름. `night-machine/src/core/types.ts:56`):

| 구 스트림 | 쓰는 곳 | 새 이름 (해석) |
|---|---|---|
| `mapGen` | 맵 생성, 시작 정착민 | `map` / 시작 정착민은 `crew` |
| `storyteller` | **날씨**(`step.ts:263-267`), 습격·구성·중계기 파, 상단·합류 | 날씨 `weather`?(D6) / 나머지는 변동 구역 |
| `combat` | 전투 | 변동 구역(건강의 중상 추첨값은 호출자가 넘김) |
| `colonist` | **없음**(죽은 스트림) | 버림 |

- 살릴 것: 도메인 함수가 정한 **추첨 순서 명세**(AI-31/32 `src/sim/ai/types.ts:352-369` 등).

### 2-6. 명령·이벤트
- 구판: 명령 48종 = 내정 21 / 변동 20 / 호스트 7. 이벤트 52종 = 내정 34 / 발전기 3 / 시스템 1 / 변동 14([`evidence/core_tick_time_rng_commands.md`](evidence/core_tick_time_rng_commands.md) 카드 5).
- 새 엔진:
  - 처리기는 타입 맵이다. 거부는 `command.rejected { command, reason }` 이벤트가 된다(`night-machine/src/core/sim.ts:75-82`).
  - 이벤트는 월드에 저장되지 않는다. 구판의 `eventLog`(24시간·200건)를 남길지는 D10이다.
- 구판의 거부 사유 순서(예: `setFieldCrop`의 `invalidCrop → outOfBounds → notField`, `src/sim/world/commandFood.ts:33-49`)는 명세다. 그대로 살린다.
- **엔진 공백:** 일시정지 중 명령 적용 경로 없음(E2), 같은 틱 안에서 다른 시스템이 이벤트를 읽는 통로 없음(E3), 부분 성공 보고 방식 미정(E5). 구판 틱 파이프라인은 이벤트를 틱 안 통로로 쓴다(`src/sim/world/step.ts`).

### 2-7. 세이브
- 새 엔진: 형식 `night-machine-save` + 버전이 다르면 거부한다(`night-machine/src/core/serialize.ts:57-65`). 설정 해시가 다르면 **첫 틱에서 예외**를 던진다(`night-machine/src/core/sim.ts:48-49`).
- 구판: 설정을 바꿔도 현재 설정으로 다시 검사해서 계속 썼다. 세이브 봉투는 형식 이름과 스키마 버전만 보고 설정 해시는 보지 않는다(`src/sim/world/saveEnvelope.ts:178-192`). 불러올 때 지금 설정으로 내용을 검사하고(`src/sim/world/save.ts:143-148,197-198`), 설정에서 줄어든 구조물 최대 체력에 맞춰 체력 기록을 정리한다(`save.ts:36-46`).
- 개발 중 세이브를 살릴지가 D4다(엔진 공백 E4).
- 각 도메인 검증기는 도메인 옆으로 옮기고(해석), 구판에서 빠진 검사를 채운다([`HEALTH_CHECK.md` §6-5](HEALTH_CHECK.md#6-5-세이브)).

## 3. 내정 코어 카드 (10개)
각 카드 형식: 위치 → 의존 → 판정과 이유 → 새 엔진에 맞춰 바꿀 것(고정 틱 / RNG / 시계 멈춤 중 동작 / 명령·이벤트 / 저장 형식) → 테스트 → 크기·위험. 더 자세한 줄 목록은 각 `evidence/` 파일에 있다.

### 3-1. 전력과 우선순위 차단
- **위치:**
  - `src/sim/power/types.ts`(562)
  - `balance.ts`(588): `loadShed` `:34-50`, `dispatchPower` `:77-82`, `balance` `:183`, `getPowerSummary` `:536-588`
  - `grid.ts`(246): `computePowerGrid` `:36-132`
  - `slots.ts`(57)
  - 연결 `src/sim/world/realtime.ts:79-128`(25틱 `runPower`)
  - 설정 `src/data/powerConfig.ts`(배터리 `:32-40`, 차단 `:42-53`)
- **의존:** 맵 격자(전선 전도 `grid.ts:9-29`), 방(실내등 부하 `balance.ts:223-230`), 공조 수요, 칸 모듈(냉동·버섯).
- **판정: 손봐서 옮김 (코어).**
  - 이유: 차단 정렬·망별 단일 목록·재가동 잠금이 명세(PWR-41/50/60)와 맞고 테스트가 촘촘하다(`balance.ts:34-50`).
  - 다만 `balance()` 안에 변동 구역 분기가 섞여 있다(`balance.ts:223-289`).
  - 다음은 **변동 구역 — 보류**로 떼어 둔다:
    - 발전기·태양광·쉘터 배터리 설정(`powerConfig.ts:6-31`)
    - 조명·어둠 배율(`balance.ts:27-32`)
    - 기지 지원 방전(`support.ts`)
    - 사물함 부하(`lockerLoad.ts`)
    - 방벽 전력 캐시(`grid.ts:134-246`)
    - 전투 전력 전환
- **바꿀 것:**
  - 고정 틱: 25틱(2.5초) 묶음 정산을 유지할지 매 틱 `dt`로 할지(D11). 재가동 잠금 1h는 시간 환산(D1).
  - RNG: 없음(`power.md` §7).
  - 시계: 엔진 주석상 real. 다만 태양광·실내등이 달력 시각을 읽는다(D2).
  - 명령·이벤트: 설비 ON/OFF, 칸 모듈 ON/OFF(`commandFood.ts:89-91` 거부 규칙). 전력 이벤트(`power/types.ts:152-174`)는 `GameEvent`로.
  - 저장: `netByTile`(`Int32Array`)는 파생 캐시로 뺀다. `PowerSlots.restartTick`은 시계 기준을 정한다. 죽은 `durability`(`types.ts:121`)는 버린다.
- **같이 고칠 것:** HUD 요약이 칸 모듈을 빼는 결함(`balance.ts:552-577`, [HEALTH_CHECK B2](HEALTH_CHECK.md#6-1-실제-결함-직접-확인한-것)). 넣을지는 D12(명세 공백).
- **테스트:**
  - 재사용: `src/sim/power/power.test.ts`의 차단·축전 시나리오.
  - 수정: 설정 이중 고정(`power.test.ts:159-185` ↔ `realtime.test.ts:55-97`)을 한 곳으로 모은다.
  - 다시 씀: 25틱 층에 기대는 월드 테스트.
- **크기·위험:** 중간 / 중간. 변동 분기를 걷어내는 경계 작업이 핵심이다.
- 상세: [`evidence/power_hvac.md`](evidence/power_hvac.md) ①.

### 3-2. 공조(HVAC)·잔열/보냉·기후 노출·날씨
- **위치:**
  - `src/sim/temp/hvac.ts`(119): `computeHvacCoverage` `:16-76`, `advanceThermalBuffer` `:81-103`, `advanceClimateExposure` `:104-112`
  - `weather.ts`(145): `advanceWeatherHour` `:46-101`
  - 연결 `src/sim/world/realtime.ts:10-69`, `step.ts:263-298`
- **의존:** 전력(공조 가동), 방(실내 판정), 맵.
- **판정: 손봐서 옮김.**
  - 이유: 순수 함수이고 명세(TMP-50~52)와 맞다.
  - 상태가 typed array이고, 커버 갱신 순서가 미묘하다(`realtime.ts:46-53`).
- **바꿀 것:**
  - 고정 틱: 잔열 25틱·오프셋 5, 날씨 375틱·오프셋 75(`worldConfig.ts:44-46`)를 `dt`나 게임 시간 버킷으로.
  - RNG: 지금은 `storyteller`(습격과 공유, `step.ts:263-267`)다. 분리 여부는 D6. 추첨 순서(이상기후 → 종류 → 기간, 아니면 비 → 기간, `weather.ts:65-90`)는 유지한다.
  - 시계: D2(잔열·노출·날씨).
  - 명령·이벤트: 공조 OFF(`commands.ts:110-126`), 디버그 날씨.
  - 저장: `thermalBuffer`(`Float32Array` 10,800칸)를 plain 배열이나 희소 레코드로. 커버와 활성 비트셋은 파생(`save.ts:209-246`).
- **테스트:**
  - 재사용: `src/sim/temp/` 순수 테스트.
  - 수정: 설정 고정(`temp.test.ts:15-38`이 기준. `realtime.test.ts`의 중복은 제거).
  - 다시 씀: 25틱 층 월드 테스트.
- **크기·위험:** 작음 / 낮음~중간.
- 상세: [`evidence/power_hvac.md`](evidence/power_hvac.md) ②.

### 3-3. 식량 (작물·냉장 보관·레시피 4종·식량 정책)
식량은 다섯 장(3a~3e)으로 나눴다. 공통으로 **난수를 쓰지 않는다**. 저장 검증기는 `storage`·`storageFreshness`·`items[].freshness`·`berryRegrowByTile`을 보지 않는다(`src/sim/world/saveEnvelope.ts:104-172`, `saveValidateFood.ts:29-74`). 옮길 때 채운다. 상세: [`evidence/food_needs.md`](evidence/food_needs.md).

**3a. 작물 — 손봐서 옮김 (A)**
- 위치:
  - `src/sim/food/food.ts:30-74`(성장·베리)
  - `food/types.ts:42-73`
  - `src/sim/world/farmFood.ts:161-181,339-369`
  - `actionWorkLabor.ts:372-418`
  - `commandFood.ts:26-74`
- 의존: 맵(밭 구조물), 날씨(성장 조건), 작업 배정(파종·수확 작업).
- 이유: 순수 함수이고 config를 주입받는 표 기반이다. 경계 스냅까지 테스트로 고정돼 있다.
- 바꿀 것:
  - 호출 시점 `tick % 375 === 150`(`hourly.ts:12`)을 colony 시계 기반으로(엔진 주석상 작물은 colony).
  - 작업량 100은 시간 환산(D1).
  - 베리 재성장의 절대 틱을 colony 기준으로.
  - 작물 id와 `CropCondition`이 닫힌 유니언이라 새 조건을 더하면 여러 파일을 고쳐야 한다(`food/types.ts:42-43`).
- 명령·이벤트: `setFieldCrop`은 `GameCommand`로. 작물 이벤트는 일부러 없다(`foodLogistics.md:103`).
- 테스트: `food.test.ts:44-70,142-235`는 재사용한다. 월드 하네스 테스트는 다시 쓴다.

**3b. 냉장 보관·부패 — 손봐서 옮김 (B)**
- 위치:
  - `food.ts:77-82`(`spoilagePerHour`)
  - `farmFood.ts:265-316,371-444`
  - `shelfIndex.ts:58-62`(`isTileCooled`)
  - `realtime.ts:136-167`(`advanceCoolingBuffer`)
  - `storage.ts:13-37`
- 의존: 전력(냉동 랙 ⚡4), 모듈·물류(선반), 해치 저장고.
- 이유: 명세대로이고 세이브 왕복 테스트가 있다. 다만 typed array, 검증 누락, PR #69 상자 규칙의 테스트 공백이 있다.
- 바꿀 것:
  - 부패(375틱)와 보냉(25틱, 전력 단계 안)의 시계(D2). 둘을 다른 시계에 두면 생기는 모순은 §2-2 표에 적었다.
  - `coolingBuffer`를 희소 레코드로 상태에 직접 두면 코덱(`saveCodec.ts:99-102`)과 복원(`save.ts:220-228`)이 필요 없어진다.
  - 이벤트 `foodSpoiled`(`farmFood.ts:437-443`).
- 주의(해석): 해치 창고는 품목당 신선도 1개라, 0이 되면 그 품목 전량이 한꺼번에 사라진다(`storage.ts:29-31`, `farmFood.ts:414-420`).
- 테스트:
  - 재사용: `food.test.ts:237-260`.
  - 다시 씀: `foodLogistics.test.ts:353-391,551-665`.
  - 새로 넣을 것: 상자 묶음 부패.

**3c. 조리·레시피 4종 — 손봐서 옮김 (B)**
- 위치:
  - `food.ts:93-162`(`chooseIngredients`·`chooseMealToCook`)
  - `farmFood.ts:73-248`
  - `actionLifeCook.ts:60-162,295-349`
  - `commandFood.ts:105-121`
- 의존: 방(주방 +30%·호화 해금 `farmFood.ts:97-100`), 작업 배정, 물류(재료).
- 이유: 호화 → 일반 → 간편 → 보존 순서와 목표 규칙이 고정돼 있다. 죽은 `getStoveHygiene`(`food.ts:165-192`)은 버린다.
- 바꿀 것:
  - 작업량 120/180/240/260은 틱 수다. 30TPS면 3배 빨라지므로 시간 단위로(D1).
  - `setMealTarget`은 `GameCommand`로. `mealCooked`(`actionLifeCook.ts:334-347`)는 이벤트로.
  - `mealTargets`는 JSON-plain이다.
- 테스트:
  - 재사용: `food.test.ts:76-120` 등.
  - 다시 씀: `foodLogistics.test.ts:667-708`, `needsFood.test.ts:501-554`.
  - 새로 넣을 것: 주방 호화식 월드 테스트.

**3d. 식량 정책·급식 — 손봐서 옮김 (B)**
- 위치:
  - `src/sim/needs/needs.ts:139-204`(`wantsToEat`·`chooseFood`)
  - `needsWorld.ts:40-54,164-211`
  - `jobNeeds.ts:147-155`
  - `medicine.ts:141-249`(급식)
  - `commandOps.ts:13-32`
- 의존: 욕구, 조리, 의료(급식), 사기(호화 버프가 무드 기억 이름에 기댐).
- 이유: R4-01 문턱 65/25/20과 23h 절식이 코드·테스트와 맞다.
- 바꿀 것:
  - 절식 판정 `tick - lastMealStartTick < 23 × 375`(`needs.ts:150`)를 시계 기준으로.
  - 급식 1단위 75틱(`medicine.ts:166`)은 시간 환산.
  - `setFoodPolicy`·`setAllFoodPolicy`는 명령으로. `mealEaten`은 이벤트로.
  - `foodPolicyById`는 희소 레코드라 JSON-plain이다.
- 테스트: `needs.test.ts:320-442`는 재사용한다. 월드 테스트는 다시 쓴다.

**3e. 욕구(허기·휴식) (추가함) — 손봐서 옮김 (B)**
- 위치:
  - `src/sim/needs/needs.ts`(266, 순수)
  - `needs/types.ts`(366)
  - `needsWorld.ts`(339)
  - `actionLifeCook.ts:23-57,186-292`
  - `step.ts:342-349`
- 이유: 공식은 명세와 같다. R4에서 지운 오락·과식 타입이 남아 있고, `docs/spec/needs.md`가 R4 이전 내용이다.
- 바꿀 것:
  - "시간당 비율 ÷ 375"를 매 틱 적용하는 방식(`needs.ts:56-97`)을 `rate × dt`로. 허기는 colony, 휴식은 D2.
  - 무리 수면이 일과 시각 04:00을 읽는다(`actionLifeCook.ts:268-272`). 달력 시계에 의존한다.
- 테스트: `needs.test.ts`(38 it)는 재사용한다. 오락·과식 제거 테스트는 버린다.

### 3-4. 사기 5단계
- **위치:**
  - `src/sim/mood/types.ts`(283)
  - `mood.ts`(185): `moraleStep`, 밴드, 래치
  - `src/sim/world/moodWorld.ts`(179): `advanceMorale`
  - 효과 연결 `realtime.ts:191-199`(작업 배율), `combatStep.ts:565-574`(사격·명중, 변동)
- **의존:** 욕구, 방(침실·의무실 기억), 노출(`moodWorld.ts:74-79`), 전투 이벤트(기억 충격).
- **판정: 손봐서 옮김.** 죽은 옛 시간 함수 `advanceMoodHour`·`convergeMood`와 `moraleCycleTicks`는 **버림**.
  - 이유: R4-03 수치·래치·25틱 수렴이 명세와 맞다. 옛 함수는 테스트만 지키고 있다([HEALTH_CHECK §6-3](HEALTH_CHECK.md#6-3-죽은-코드-실제-경로에서-쓰이지-않음)).
- **바꿀 것:**
  - 고정 틱: 25틱 수렴을 `dt`로. `memoryUntilTick` 6키는 시계 기준을 정한다.
  - RNG: 없음.
  - 시계: 수렴과 충격의 시계(D2).
  - 명령·이벤트: 플레이어 명령 없음. 사기 단계 변화 이벤트.
  - 저장: JSON-plain이다(`MoodState`·`MoraleEvents`). `advanceMorale`의 시작/끝 스냅샷 비교는 제자리 수정에서 다시 짠다(§2-3).
- **경계:** `domesticMultiplier = 사기 × 어둠 × 노출`(`realtime.ts:191-199`). **어둠(조명)은 변동 구역**이라 곱셈의 한 항으로만 받는다(§8 `workLightMultiplier`).
- **테스트:**
  - 재사용: `mood.test.ts`의 `moraleStep` 부분.
  - 버림: 옛 함수 테스트.
  - 새로 넣을 것: 사기 → 작업 속도의 월드 테스트.
- **크기·위험:** 작음 / 낮음.
- 상세: [`evidence/morale_rooms.md`](evidence/morale_rooms.md) ④.

### 3-5. 전용방(기능실) 4종
- **위치:**
  - `src/sim/map/rooms.ts`(117, MAP-40 방 판정)
  - `src/sim/map/functionalRooms.ts`(68, MAP-100 분류)
  - `src/sim/world/bedWorld.ts`(34)
  - 연결 `step.ts:172-260`(재계산·`roomFormed`), `realtime.ts:24-69,184-188`
- **보상 소비처:**
  - 주방 조리 +30%·호화 해금: `farmFood.ts:97-100`
  - 침실 사기 +10: `moodWorld.ts:41-46`
  - 의무실 8 HP/h·사기 +6·기상 20/h: `step.ts:85-88`, `actionLifeCook.ts:276-286`
  - 연구실 ×1.25: `researchWorld.ts:23-24`
- **의존:** 맵(벽·지붕·문), 전력(조명 부하), 공조(잔열 > 0이어야 기능실로 인정, `realtime.ts:184-188`).
- **판정: 손봐서 옮김.**
  - 이유: `computeRooms`·`classifyFunctionalRoom`은 순수하고 결정적이다. 다만 보상 연결의 월드 테스트가 없다.
  - 4종과 보상을 새 게임에 그대로 둘지는 D8이다.
- **바꿀 것:**
  - 고정 틱: 방 판정은 변경 시 재계산이라 주기 가정이 없다. 기능실이 풀리는 시점만 25틱 잔열 층에 묶여 있다.
  - RNG: 없음.
  - 시계: 판정은 시계와 무관하다. 보상은 각 소비처 시계를 따른다.
  - 이벤트: `roomFormed`(`types/events.ts:102`)는 `GameEvent`로.
  - 저장: `roomIdByTile`(`Int32Array`)와 방 메타는 파생 캐시다(E1).
- **테스트:**
  - 재사용: 방 판정·분류 순수 테스트.
  - 새로 넣을 것: 네 보상 경로의 월드 테스트.
- **크기·위험:** 작음 / 낮음.
- 상세: [`evidence/morale_rooms.md`](evidence/morale_rooms.md) ⑤.

### 3-6. 1×1 모듈과 물류
- **위치:**
  - `src/sim/items/`(품목 레지스트리·`stacks.ts`)
  - `src/sim/world/shelfIndex.ts`(65)
  - `storage.ts`(38)
  - `supply.ts`(475): 공급 주장·해치 가상 칸·수리 공급·상자
  - `actionLogistics.ts`(314)
  - 후보 `jobCandidates.ts:329-426,498-559`
- **의존:** 맵(MAP-110 모듈 구조물), 작업 배정, 해치 저장고, 전력(냉동·버섯).
- **판정: 손봐서 옮김.** `src/sim/items/`는 **그대로 옮김**.
  - 이유: MAP-110~112와 WLD-190~192에 맞고 불변식 테스트가 좋다.
  - 다만 공급 주장이 어긋나는 곳이 있다. 제작·수리 완료가 공급 주장을 무시한다(`actionLocker.ts:237-273`, `actionWorkLabor.ts:243-264`).
  - **구조물 파괴·수리 흐름은 디렉터가 2026-12-19에 정한 새 규칙(파손 상태)으로 대체된다. 변동 구역 — 보류.** 그래서 위 '수리 공급'과 수리 완료 차감(고정 비용 `config.power.repair.cost`)은 그대로 옮길 대상이 아니다. 새 규칙은 [§4-2](#4-2-건설청사진철거지정-추가함)에 결정만 적었다.
- **바꿀 것:**
  - 고정 틱: G5 쿨다운 등 틱 단위 값을 시간 환산한다.
  - RNG: 없음.
  - 시계: 운반 작업 진척(D2).
  - 저장: 선반 인덱스(`Int32Array`)는 파생 캐시다(E1).
- **성능 위험(해석):** 할당마다 하는 전체 스캔은 30TPS에서 비용이 3배가 된다.
- **설계 의존:** 해치 중앙 저장고에 강하게 기댄다. 순위표(해치 2/1), 가상 8칸(WLD-102), "해치까지 거리" 정렬(`shelfIndex.ts:13-26`)이 그렇다. 유지할지는 D9이고, 해치 좌표는 가정으로 박혀 있다.
- **테스트:**
  - 재사용: `items.test.ts`(13), `stockpile.test.ts`(14).
  - 다시 씀: `foodLogistics.test.ts` 물류 22개(월드 하네스).
- **크기·위험:** 중간 / 중간.
- 상세: [`evidence/modules_logistics_craft.md`](evidence/modules_logistics_craft.md) ⑥.

### 3-7. 작업표 7열과 기술
- **위치:**
  - `src/sim/ai/ai.ts`(246): 욕구 계층·소프트 선점 `:60-74`·XP·정착민 생성
  - `ai/types.ts`(379)
  - `src/data/workConfig.ts`(49)·`aiConfig.ts`(121)
  - `src/sim/world/aiWorld.ts`(105), `skillsWorld.ts`(51), `autonomy.ts`(31)
- **의존:** 작업 배정(열 → 작업 종류), 욕구, 의료(의사 열).
- **판정: 손봐서 옮김.**
  - 이유: `src/sim/ai`는 순수하다.
  - 고칠 것:
    - 죽은 `addWorkedSkill`·`getJobSkill`.
    - 스킬 → 작업열 대응이 하드코딩(`create.ts:216`)이고 3곳에 중복된다.
    - AI-23 하역 보호가 빠졌다(`docs/spec/ai.md:140` ↔ `ai.ts:60-74`, D14).
- **바꿀 것:**
  - 고정 틱: XP/h, 최근 작업 1h를 시간 환산한다.
  - RNG: 시작 정착민은 `mapGen`, 합류자는 `storyteller`다. `crew`로 모을 수 있다(해석, §2-5).
  - 명령: `setWorkPriority`.
  - 저장: JSON-plain이다. 검증기에 스킬 4표를 더한다.
- **테스트:** `ai.test.ts`(33)는 재사용한다. `aiWorld.test.ts`(22)는 수정한다.
- **크기·위험:** 중간 / 중간. 작업 배정 재작성(§4-1)과 묶여 있다.
- 상세: [`evidence/work_skills_research_jobs.md`](evidence/work_skills_research_jobs.md) ⑦.

### 3-8. 건강·쓰러짐·응급처치
**8a. 건강 코어 — 손봐서 옮김 (A)**
- 위치:
  - `src/sim/health/health.ts`(234, 순수 함수 10개)
  - `health/types.ts`(352)
  - `src/data/healthConfig.ts`(88)
  - 연결 `step.ts:57-155`(`advanceBleeding`·`refreshLifeStates`), `jobPrimitives.ts:60-84`
- 의존: 없음. 다른 시스템이 이것을 읽는다(사기·작업·전투).
- 이유: 단일 HP·출혈·중상·행동불능 모델이고 테스트가 69개다. 옛 5부위 코드는 남아 있지 않다.
- 바꿀 것:
  - 출혈·회복이 매 틱 `1/375`시간 단위다(`step.ts:71`). `dt × (HP/h ÷ 게임 1시간의 초)`로 바꾼다.
  - 출혈은 real(엔진 주석). 회복은 D2.
  - RNG: 건강은 뽑지 않는다. 중상 추첨값은 피해를 주는 쪽이 넘긴다.
  - 저장: JSON-plain이다(`types.ts:78-99`).
- 같이 고칠 것: 뇌진탕의 수면 소진 +40%가 빠져 있다(`healthConfig.ts:15,55`, `docs/spec/health.md:114`, [HEALTH_CHECK B3](HEALTH_CHECK.md#6-1-실제-결함-직접-확인한-것)). 사기 −10은 구현돼 있다(`moodConfig.ts:13`, `moodWorld.ts:70`). 가져갈지는 D14.
- 테스트: `health.test.ts`(69)는 그대로 재사용한다. `healthWorld.test.ts`(32)는 수정한다.

**8b. 치료·의료 작업 — 손봐서 옮김 (B)**
- 위치:
  - `src/sim/world/medicine.ts`(249): 의료 배정·지혈·구출·급식
  - `bedWorld.ts`(34), `autonomy.ts:4-25`(`selectBed`·`selectCaregiver`)
  - `jobs.ts:25-38`(매 틱 `dispatchCare`)
- 의존: 건강, 길찾기(`careNav`), 방(의무실), 작업 배정, 대피 구역(변동 경계).
- 이유: R4 의료 순서·5계층·침대 배정이 명세와 맞다. 다만 병원 침대 +5/+8 회복의 월드 테스트가 없다.
- 바꿀 것:
  - 지혈 30틱·자가 지혈 45/20틱(`combatWorldConfig.ts:47`, `combatConfig.ts:327`)을 초 단위로.
  - 운반자·환자 객체 참조 공유(`medicine.ts:136`)를 정리한다(§2-3).
  - 매 틱 전원 길찾기의 비용(해석).
  - 시계: 전투 중 의료 작업이 도는지가 D2다. 구판은 대피 구역 안에서 돌았다.
- 변동 구역 — 보류: 자가 지혈(`startSelfTend`)과 전투 중 응급 처치 규칙.
- 테스트:
  - 수정: `healthWorld.test.ts` WLD-173/174, `autonomy.test.ts` ⑤.
  - 다시 씀: 대피 구역 단위 테스트(늘 참인 값만 검사).
- 크기·위험: 중간 / 중간.
- 상세: [`evidence/health_medical.md`](evidence/health_medical.md).

### 3-9. 연구
- **위치:**
  - `src/sim/research/research.ts`(119, 순수)
  - `research/types.ts`(241)
  - `src/data/researchConfig.ts`(120)
  - `src/sim/world/researchWorld.ts`(25)
  - 연결 `actionWorkLabor.ts:295-353`, `jobCandidates.ts:602-651`, `commandOps.ts:198-`
- **의존:** 작업 배정, 방(연구실 ×1.25).
- **판정:**
  - 메커니즘(`research.ts`): **그대로 옮김**. 이유: 362줄이 순수하고 JSON-plain이며 테스트가 오라클 수준이다.
  - 연결부: **손봐서 옮김**.
  - 노드 표(`researchConfig.ts`): **변동 구역 — 보류**. 노드 12개 중 9개가 변동 구역 콘텐츠를 해금한다. 내정 전용은 `electricCooking`·`climateControl`·`componentCrafting` 3개뿐이다. 노드 구성은 D7.
- **바꿀 것:**
  - 고정 틱: RP/틱 = RP/h ÷ 375(`actionWorkLabor.ts:324-325`), 세션 2h를 시간 환산한다.
  - RNG: 없음. 시계: colony(엔진 주석).
  - 명령: `setActiveResearch`(거부 순서 `unknownResearch → alreadyResearched → lockedByMilestone → prerequisitesMissing`). 이벤트: `researchCompleted`.
  - 저장: 이미 JSON-plain이다(`research/types.ts:117-127`).
- **테스트:** `research.test.ts`(28)는 재사용한다. 월드 테스트 4개와 `jobs.test.ts:470`은 수정한다.
- **크기·위험:** 작음 / 중간(노드 표가 비면 연구할 것이 없다).
- 상세: [`evidence/work_skills_research_jobs.md`](evidence/work_skills_research_jobs.md) ⑨.

### 3-10. 제작
- **위치:**
  - `src/sim/world/actionLocker.ts`(360), `lockerWorld.ts`(81), `commandLocker.ts`(176)
  - 후보 `jobCandidates.ts:654-721`
  - 작업대 양보 `autonomy.ts:27-31`(`preemptBench`), `jobCandidates.ts:753-791`
  - 레시피 `src/data/combatWorldConfig.ts:33-41`
- **의존:** 전투 사물함(변동), 물류(원격 공제), 전력(사물함 부하, 변동), 작업 배정.
- **판정:**
  - **범용 제작 기제: 다시 씀(작음).** `preemptBench`·`protectProgressAt`(진척 보호 ≥ 0.5)는 **그대로 옮김**.
    - 이유: WLD-206과 R4-05에 맞고 테스트도 좋지만 **범용성이 0**이다.
    - 레시피는 전투 사물함 설정에만 있다(`combatWorldConfig.ts:33-40`).
    - 슬롯은 `building.state['craft0Recipe']` 같은 문자열 키 가방이다(`lockerWorld.ts:14-24`).
    - 전력이 예약 키를 정규식으로 다시 읽는다(`realtime.ts:92-99`).
  - **사물함·레시피(부품·EMP 탄·구급킷): 변동 구역 — 보류.**
- **바꿀 것:**
  - 고정 틱: `workTicks 300`은 틱 수라 30TPS에서 3배 빨라진다.
  - RNG: 없음.
  - 시계: 구판은 소집·전투 전력 때 제작만 멈춘다(`lockerWorld.ts:64-66`). D2.
  - 저장: 타입 있는 슬롯 배열(해석).
- **같이 고칠 것:** 완료 때 공급 주장을 무시한다(`actionLocker.ts:237-273`). 구급킷은 소비처가 없다(`src/sim/items/types.ts:52-56`).
- **테스트:**
  - `autonomy.test.ts` ③ 작업대 양보(7)는 재사용한다.
  - 사물함 제작 테스트는 변동 구역과 함께 보류한다.
- **크기·위험:** 작음 / **판정 보류(D7)**. 기술 위험이 아니라 설계 공백이다. 범용 제작대가 어디 놓일지가 미정이다(D7). 내정 레시피 "강철 → 부품"이 사물함에만 붙어 있다.
- 상세: [`evidence/modules_logistics_craft.md`](evidence/modules_logistics_craft.md) ⑩.

## 4. 공용 기반 카드 (추가함)
내정 코어를 옮기려면 함께 필요한 기반이라 목록에 **추가함**.

### 4-1. 작업 배정·예약 (추가함)
- **위치:**
  - `src/sim/world/jobs.ts`(41, `assignJobs`)
  - **`jobCandidates.ts`(1,081)**: 후보 13종·정렬·양보·작업 생성·예약
  - `jobPrimitives.ts`(210), `jobNeeds.ts`(248, 욕구 선점)
  - `actions.ts`(145, 작업 22종 진척 분배), `actionMove.ts`(366)
  - `types/jobs.ts`(412, Job 유니언 22종)
- **의존:** 거의 모든 내정 시스템과 변동 구역. import 문 17개(서로 다른 모듈 15개), `WorldState` 최상위 필드 15개를 직접 읽는다. 월드 파일 29개가 이것에 기댄다.
- **판정: 다시 씀 (C).**
  - 이유: 예약표와 결정적 정렬은 좋다. 하지만 한 파일이 시스템 11개를 묶고, 전투 작업 4종(`operateLever`·`gearSwap`·`gearReturn`·`lockerCraft`)이 내정 Job 유니언 안에 있다.
  - **'작업 뒤집힘' 교착**이 R8에서 5건 고쳐졌다. **1건은 지금도 재현된다**(레버 ↔ 식사). 원인은 `jobNeeds.ts:126-132`의 선점 예외 목록이다([`evidence/repro_lever_hunger.md`](evidence/repro_lever_hunger.md)).
  - 세이브 검증은 22종 중 5종만 본다.
- **새로 짤 때 살릴 것(해석):**
  - 예약 키 규약.
  - 결정적 정렬 순서.
  - AI-20~25 선점 계층.
  - R8 교착 회귀 테스트 6개(`src/sim/world/lockerHub.test.ts`)를 시나리오로 살린다.
  - 도메인마다 "작업 종류 등록" 훅을 두고, 변동 구역 작업이 등록으로 끼어들게 한다(§8 훅).
- **바꿀 것:**
  - 고정 틱: 작업 진척을 틱 +1에서 `dt`로.
  - RNG: 없음.
  - 시계: D2.
  - 저장: Job 상태는 JSON-plain이지만 22종 전부 검증한다.
- **테스트:** `jobs.test.ts`(40)와 `scenario.test.ts:106-127` 예약 불변식은 시나리오로 다시 쓴다.
- **크기·위험:** 큼 / **높음**. 가장 많은 시스템이 여기에 매달린다.
- 상세: [`evidence/work_skills_research_jobs.md`](evidence/work_skills_research_jobs.md) "(추가함) 작업 배정·예약".

### 4-2. 건설·청사진·철거·지정 (추가함)
- **위치:**
  - `src/sim/map/construction.ts`(714), `buildings.ts`(291), `autoClear*.ts`, `tiles.ts`
  - `structureHealth.ts` 지붕 받침(일반)
  - 월드 `commandMap.ts:161-414`, `actionWorkLabor.ts:31-215`, `structureWorld.ts`(120)
- **판정: 손봐서 옮김 (B, 큼).**
  - 이유: 명세 대조와 테스트 밀도가 매우 높다.
  - 일반 함수 안에 성채·허브 분기가 섞여 있다. 예: 일반 환급 함수가 성채 파일에 있다(`fortWorld.ts:22-48`).
  - 업그레이드(`commandMap.ts:104-159`)·피해·통행 분류는 변동 구역이다.
  - 지붕 받침·업그레이드 비용이 내정인지 변동인지는 D13이다. 수리 비용은 디렉터 결정됨(2026-12-19, 아래).
  - **구조물 파괴·수리 흐름은 디렉터가 2026-12-19에 정한 새 규칙(파손 상태)으로 대체된다. 변동 구역 — 보류.** 새 규칙(결정만 적음): 부서진 건물은 사라지지 않고 '파손' 상태가 된다(지나다닐 수 있는 잔해 바닥, 시야를 막지 않음, 적이 무시함, 기능 없음, 방의 닫힘을 깸, 더 피해받지 않음). 수리하면 되살아난다. 파손 건물 수리비는 재료마다 건설비의 약 30%를 올림한다(올림 방식은 아직 기울어진 안, 확정 아님). 체력이 일부만 깎인 것은 시간만 들고 재료는 들지 않는다. 구판의 '파괴되면 제거·잔해·환급'과 '고정 수리비'는 이 규칙으로 바뀐다.
- **바꿀 것:**
  - 건설 작업량을 시간 환산한다.
  - 맵 캐시를 월드 밖으로 뺀다(E1).
  - 길찾기·방·전력 깃발 재계산(`step.ts:200-260`)과 순서를 맞춘다.
- **테스트:** 맵 순수 테스트는 재사용한다. 월드 테스트는 수정한다.
- 상세: [`evidence/modules_logistics_craft.md`](evidence/modules_logistics_craft.md) 추가 카드.

### 4-3. 길찾기 (추가함)
- **위치:** `src/sim/pathfinding/`
  - `pathfinding.ts`(474): A*, 연결 성분, Tarjan
  - `flowField.ts`(227), `regionGraph.ts`(103), `types.ts`(132)
- **판정: 그대로 옮김 (A).**
  - 이유: 순수 4파일 약 940줄이 `./types` 밖을 import하지 않는다. 동률 처리가 PTH-01~12와 맞고 오라클 테스트가 있다.
  - `buildNav`(`create.ts:317-369`)와 `careNav`(`bedWorld.ts:7-13`)는 **손봐서**: 캐시 자리 E1.
- **바꿀 것:** 형식 배열(힙·격자)은 파생 캐시 안에서만 쓴다. RNG·시계와는 무관하다.
- **테스트:** 그대로 재사용한다.
- 상세: [`evidence/save_pathfinding_map.md`](evidence/save_pathfinding_map.md).

### 4-4. 맵 격자·생성 (추가함)
- **판정:**
  - 격자 표현·레이어·Dirty 깃발·RLE 코덱: **손봐서 옮김**.
  - 지형 생성 규칙(`generateMap` 9단계, MAP-90~93: 해치를 한가운데, 동심원 구역, 송전 지점, 폐허 직물): **판정 보류**. 지도 구조(D5)에 달려 있다.
- **바꿀 것:**
  - `Math.cos`·`Math.hypot`(`src/sim/map/generate.ts:222,238,247`)은 엔진 간 결과 차이 위험이 있다. 정수·표로 바꾸거나 시드 고정 스냅샷 테스트를 둔다(해석).
  - 압축 없는 레이어가 약 358KB다. 세이브 코덱을 얹을지는 엔진 판단이다.
  - RNG는 `map` 스트림(§2-5).
- 상세: [`evidence/save_pathfinding_map.md`](evidence/save_pathfinding_map.md).

### 4-5. 틱 파이프라인·시간·달력·호스트 루프 (추가함)
- **틱 파이프라인: 다시 씀.**
  - 위치: `src/sim/world/step.ts`(416), `hourly.ts`(21), `realtime.ts`(200).
  - 이유: 결정적이고 순서가 고정돼 있지만, 전투와 내정이 한 함수에 섞여 있다. 25틱·375틱 버킷과 이벤트를 틱 안 통로로 쓴다.
  - 새 엔진은 시스템 목록 + 시계 종류로 순서를 정한다(`night-machine/src/core/sim.ts:88-96`). 구판 순서(2a 캐시 → 날씨 → 25틱 전력 → 375틱 식량…)는 **순서 명세로만** 살린다.
- **시간·달력: 손봐서 옮김.**
  - 위치: `calendar.ts`(36), `speeds.ts`(48, 작업·이동 속도 공식).
  - 죽은 키 `hourlyOffsets.power`·`needsMood`(`worldConfig.ts:44`)는 버린다. D1이 핵심이다.
- **호스트 루프: 손봐서 옮김(A).**
  - 위치: `src/host/clock.ts`(48, 고정 틱 누산기), `host.ts`, `runtime.ts`(185).
  - prev/curr 보간(`host.ts:36-40`)은 참조 비교라 다시 쓴다.
  - 배속 1/3/6/12와 일시정지는 D3이다.
- 상세: [`evidence/core_tick_time_rng_commands.md`](evidence/core_tick_time_rng_commands.md) 카드 1~3.

### 4-6. RNG·명령/이벤트·엔티티 모양 (추가함)
- **RNG: 버림.** 새 `ctx.rng(name)`이 대체한다(§2-5). 살릴 것은 추첨 순서 명세다. 크기는 작다(호출부 약 25곳).
  - 위험: 스트림을 나누면 디렉터가 본 "이 시드는 이런 판"이 모두 바뀐다.
- **명령·이벤트: 목록은 손봐서 옮김, 디스패처는 다시 씀.**
  - 위치: `types/commands.ts`(272), `types/events.ts`(286).
  - 내정 명령 21종과 내정 이벤트 34종만 옮긴다. 변동 20/14종은 보류한다(§2-6).
- **엔티티·상태 모양: 다시 씀.**
  - 위치: `types/state.ts`(392), `create.ts`(369).
  - 정규화 테이블 `*ById`는 규약으로 살리고, 상태는 최소부터 쌓는다(새 엔진 규칙).
  - 구판 결함: `removeColonist`(`create.ts:273-304`)가 진형·레버 참조를 지우지 않는다. 상태와 캐시가 섞여 있다.
- 상세: [`evidence/core_tick_time_rng_commands.md`](evidence/core_tick_time_rng_commands.md) 카드 4~6.

### 4-7. 세이브 (추가함)
| 부분 | 판정 | 이유 |
|---|---|---|
| `src/platform/` 저장소 포트·IndexedDB·prefs | 그대로 옮김 | 엔진과 무관한 비동기 키-값 포트 |
| `src/save/saveSlots.ts` 자동 3 + 수동 2 슬롯 | 손봐서 옮김 | 키 접두어만 바꾼다(`src/save/types.ts:105`) |
| `saveEnvelope.ts` 표지·옛 세이브 판정 | 다시 씀 | 새 엔진이 `format`·`version`을 이미 검사한다 |
| `save.ts` `deserializeSave` 캐시 재생성 | 다시 씀 | 엔진 공백 E1 |
| `saveCodec.ts` RLE·희소 레이어 | 손봐서 옮김(선택) | 세이브 크기용. 엔진 판단 |
| 도메인 검증기(식량·건강·자율) | 각 도메인 판정을 따름 | 도메인 옆으로 옮기고 빠진 검사를 채운다 |
| 전투·방벽 검증(`saveValidateCombat.ts`, `save.ts:66-140`) | 변동 구역 — 보류 | |

- 함께 고칠 것: `src/save/transfer.ts:7-12`가 불러오다 난 크래시를 `invalidSave`로 덮는다.
- 상세: [`evidence/save_pathfinding_map.md`](evidence/save_pathfinding_map.md).

### 4-8. UI·앱·렌더 (추가함)
- **판정:**
  - 렌더 본체(2D + GL 두 벌)와 React 화면: **버림**.
  - 앱 배선: **다시 씀**.
  - 내정 표시 모델·카탈로그·호스트 시계: **손봐서 옮김**.
  - 플랫폼: **그대로 옮김**.
  - 조명·암전·전투 HUD: **변동 구역 — 보류**.
- **이유:** 계층 방향은 깨끗하다(sim → UI import 0). 하지만 UI가 시뮬 규칙을 다시 쓴다: `needsFoodStatus.ts:38`, `colonyHub.ts:108-109`, `act1.ts:75`, `TradeSheet.tsx:27-29`, `selection.ts:162`. 옮길 때는 시뮬 쪽 질의 함수를 부르게 한다.
- 새 저장소 규칙상 UI는 나중 단계다(`night-machine/CLAUDE.md` 아키텍처 절). 화면 문구 언어·렌더러 1벌 여부는 화면 설계라 이번엔 묻지 않는다.
- 상세: [`evidence/ui_render.md`](evidence/ui_render.md).

## 5. 의존 그래프

```mermaid
graph TD
  E[엔진 규약 결정<br/>시간 척도 D1 · 시계 배정 D2<br/>파생 캐시 자리 E1 · 세이브 정책 D4] --> M[맵 격자]
  M --> P[길찾기]
  M --> C[건설·청사진]
  M --> PW[전력 코어]
  M --> R[전용방 판정]
  PW --> H[공조·잔열·노출·날씨]
  R --> H
  H --> R2[기능실 인정<br/>잔열이 남은 방]
  HL[건강 코어] --> MO[사기]
  N[욕구] --> MO
  R2 --> MO
  H --> MO
  P --> J[작업 배정·예약<br/>다시 씀]
  N --> J
  HL --> J
  J --> W[작업표 7열·기술]
  J --> C
  J --> L[1×1 모듈·물류]
  PW --> L
  L --> F[식량<br/>작물·부패·조리·정책]
  H --> F
  R2 --> F
  J --> MED[치료·의료 작업]
  P --> MED
  HL --> MED
  J --> RS[연구 메커니즘]
  R2 --> RS
  J --> CR[범용 제작<br/>D7 이후]
  L --> CR
  V[변동 구역<br/>보류] -. 경계 인터페이스 §8 .-> J
  V -.-> PW
  V -.-> HL
```

글로 쓰면(화살표 = "먼저 있어야 함"):
- 엔진 규약 → 맵 격자 → {길찾기, 건설, 전력, 방}
- 전력 + 방 → 공조 → 기능실 인정 → {사기, 조리, 연구, 의료 침대}
- 건강 코어 + 욕구 → 사기
- 길찾기 + 욕구 + 건강 → **작업 배정** → {작업표, 건설, 물류, 의료, 연구, 제작}
- 물류 + 전력 → 식량(냉장)

## 6. 추천 이식 순서
1. **엔진 규약 정리.** 크기는 작지만 모든 것의 선행이다.
   - 디렉터 결정: D1 시간 척도, D2 시계 배정, D4 세이브 정책.
   - 엔진 작업: E1 파생 캐시 자리 + 불러온 뒤 재생성, E2~E5.
2. **맵 격자 + 길찾기.** 길찾기는 그대로 옮긴다. 격자는 typed array를 파생 캐시로 옮기는 첫 연습이 된다. 지도 생성 규칙은 D5 뒤에.
3. **전용방 판정·분류.** 공조(실내 판정)와 전력(실내등 부하)이 방 판정 결과를 읽으므로 먼저 둔다(`src/sim/temp/hvac.ts:22`, `src/sim/world/realtime.ts:85`). 보상 연결은 각 소비처를 옮길 때 붙인다.
4. **전력 코어.** 변동 분기를 걷어낸 차단·축전 코어만 옮긴다. 발전원은 테스트용 가짜 공급으로 둔다(해석).
5. **공조·잔열·노출·날씨.** 전력과 방 판정이 있어야 한다. 날씨 스트림은 D6 뒤에.
6. **욕구 + 건강 코어.** 둘 다 순수 함수 비중이 크고 테스트가 두텁다.
7. **사기.** 어둠 배율은 1.0 고정 질의로 둔다(§8).
8. **작업 배정·예약 재작성 + 작업표 7열·기술.** 가장 크고 위험하다. 앞 단계가 쌓여야 실제 작업을 등록할 수 있다. 교착 회귀 시나리오를 먼저 테스트로 둔다.
9. **건설·청사진 + 1×1 모듈·물류.** 해치 저장고는 D9 뒤에.
10. **식량**(작물 → 냉장·부패 → 조리 → 정책·급식).
11. **치료·의료 작업.**
12. **연구 메커니즘.** 노드 표는 D7 뒤에.
13. **범용 제작.** D7(제작대 자리·레시피) 뒤에.
- 변동 구역(§7)과 UI(§4-8)는 그 뒤다. 변동 구역은 디렉터가 새 설계를 정한 다음 §8 경계에 꽂는다.

## 7. 변동 구역 — 보류 목록 (건강만)
판정은 모두 **변동 구역 — 보류**다. 설계는 결정하지도 제안하지도 않았다. 상세: [`evidence/volatile_zone.md`](evidence/volatile_zone.md).

| 구역 | 주요 위치 | 건강 | 기록 |
|---|---|---|---|
| 전투 코어(사격·명중·피해) | `src/sim/combat/`, `src/sim/world/combatStep.ts`(912줄, import 25) | B | 순수 도메인·config 주입. 결합이 크다. 벤치 `arenaRun.ts`에 R6~R8 규칙이 없다 |
| 적 종류·적 AI(FSM·흐름장 압박) | `src/sim/combat/fsm.ts` 등 | B | PR #69에서 CMB-37 정정 |
| 스토리텔러·습격·경보·예고 | `src/sim/storyteller/` | B | 날씨와 난수 흐름 공유(`step.ts:263-267`) |
| 방벽·성채·구조물 피해·중계기 | `src/sim/map/fortification.ts`(374), `hubs.ts`(251), `src/sim/world/fortWorld.ts` | B | WLD-242 거부 사유 어긋남(`hubs.ts:62-64`), WRP-44 인라인 4곳 |
| 패널/레버 전투 전력 전환 | `src/sim/world/` 전투 전력·`operateLever` | B | **레버 ↔ 식사 교착 재현**(HEALTH_CHECK B1) |
| 발전기 설계(연료·태양광·쉘터 배터리·지원 방전) | `src/data/powerConfig.ts:6-31`, `src/sim/power/support.ts` | B | 전력 코어와 분리 가능 |
| 어둠·조명 | `src/sim/power/balance.ts:27-32,222-230`, `realtime.ts:190-199` | A | 내정 작업 속도에 곱해진다 |
| 수달 무장·사물함·전투 제작 | `actionLocker.ts`, `lockerWorld.ts`, `commandLocker.ts`, `combatWorldConfig.ts` | **C** | 문자열 키 결합, 내정 Job 유니언 침투 |
| 터렛 종류·시야 규칙 | `src/sim/combat/` | B | 경계만 기록 |
| 보조·스펠·엄폐·자가 지혈·소집·대피령 | `src/sim/assist/`, `src/sim/orders/` | B | PR #69 약 5,471줄. Antigravity 독립 검수(REV-07)는 디렉터 지시로 생략, 세션 안 검수(서브에이전트 교차 검수·여러 차례 수정)·로컬 guard-check·CI는 거침. 죽은 `applyHoldGrace`·`postureCovered` |
| (목록 밖) 1막 목표·상단·합류 | `src/sim/world/act1World.ts`, `caravan.ts` | B | **(해석) 목록 밖 — 판정 보류**(D13). 전투 결과 단계 안에서 돈다 |

## 8. 내정 → 전투 최소 인터페이스 (경계만)
> **설계 제안이 아니다.** 지금 구판 코드가 실제로 넘나드는 값과 이벤트를 모아, 내정 코드가 전투 쪽에 원하는 최소한으로 일반화했다. 이름은 설명용이다. 근거는 각 `evidence/` 파일의 "최소 인터페이스" 절이다.

```ts
// 내정이 전투(변동 구역)에서 읽는 것 — 질의
interface CombatQueriesForDomestic {
  isRaidActive(): boolean;                         // 시계 멈춤 판단의 원천 (구판 combat.raid !== null, step.ts:158 등)
  isPawnOnDuty(pawnId): boolean;                   // 징집 중이면 내정 작업 후보에서 뺀다 (jobCandidates 다수)
  isPawnBusyWithCombatErrand(pawnId): boolean;     // 레버·장비 교체 등 (jobNeeds.ts:126-132 선점 예외와 맞물림)
  isPawnEvacuating(pawnId): boolean;               // 대피 구역 / safeZone (bedWorld.ts:7-13 careNav)
  isTileWorkLocked(tile): boolean;                 // 잔해·피격 칸 작업 금지 (combatGating.ts:24-74)
  isStructureRepairAllowed(structureId): boolean;  // 교전 중 수리 (jobCandidates.ts:561-600)
  combatPowerOverride(): { lightsOff: boolean; stoppedPriorities: number[] } | null; // 전투 전력 전환이 내정 차단에 주는 값
  combatPowerDemand(buildingId): number;           // 사물함 등 동적 부하 (balance.ts:560-563)
  isCraftingPausedByCombat(): boolean;             // lockerWorld.ts:64-66
  gaitOverride(pawnId): number | null;             // 이동 속도 덮어쓰기 (gait.ts)
  isRaidWarned(): boolean;                         // 예고 상태
  workLightMultiplier(tile): number;               // 어둠 배율. 조명이 정해지기 전엔 1.0 (realtime.ts:191-199)
}
// 전투가 내정에 알리는 것 — 이벤트
type CombatEventsForDomestic =
  | { type: 'enemyKilled'; commander: boolean }    // 사기 기억
  | { type: 'raidEnded'; outcome: string }         // 사기·작업 재개
  | { type: 'raidWarning' }
  | { type: 'structureDestroyed'; tiles: number[]; kind: string } // 맵 dirty → 길찾기·방·전력 재계산
  // ↑ structureDestroyed와 isTileWorkLocked의 '잔해'는 구판 경계 기록이다. 디렉터의 새 규칙(2026-12-19)에서는 '파손됨/수리됨' 상태 변화로 읽는다.
  | { type: 'combatPowerChanged'; on: boolean }
  | { type: 'actCompleted' };
// 훅
//   onPawnAdded / onPawnRemoved                    — 진형·레버 참조 정리 (구판 removeColonist 빈틈, create.ts:273-304)
//   registerJobKind(...)                           — 전투 작업 4종을 내정 Job 유니언 밖에서 등록

// 반대 방향: 전투가 내정에서 읽는 것
interface DomesticForCombat {
  applyHit(colonistId, hit: { amount; kind; armor; injuryRoll }): void; // 건강 코어 (중상 추첨값은 전투가 뽑아 넘김)
  isColonistDown(colonistId): boolean;
  injuryEffect(colonistId): number;
  stopBleeding(colonistId): void;
  isWounded(colonistId): boolean;
  isPowered(buildingId): boolean; tilePowered(tile): boolean; consumerPowered(id): boolean;
  availableStoredEnergy(netId): number; drawStoredEnergy(netId, amount): void;
  netOf(tile): number | null; netHasBattery(netId): boolean; powerSupply(netId): number;
  moraleMultipliers(colonistId): { work; fireRate; accuracy }; // combatStep.ts:565-574
  dropLoot(tile, items): void;                     // 물류에 떨어뜨리기
}
```

## 9. 결정 목록

### 9-1. 디렉터 결정 (README에 쉬운 말로 다시 적음)
| D | 질문 | 막히는 카드 |
|---|---|---|
| D1 | 게임 1시간(하루)은 1배속에서 실제 몇 초인가. 구판은 37.5초(하루 15분) | 전부 |
| D2 | 전투로 colony 시계가 멈출 때 무엇이 함께 멈추나(§2-2 표의 "?" 줄) | 전부 |
| D3 | 배속 단계(구판 1/3/6/12)와 일시정지, 일시정지 중 명령 반영 | 호스트·명령 |
| D4 | 개발 중 밸런스를 바꾸면 세이브를 버릴지, 살릴지 | 세이브 |
| D5 | 지도 구조가 구판(120×90 개활지·해치 중앙·동심원)과 비슷한가 | 맵 생성 |
| D6 | 날씨 난수를 습격과 계속 공유할지, 따로 둘지 | 공조·날씨 |
| D7 | 내정 연구 노드 구성(지금 12개 중 내정 전용 3개), 범용 제작대 자리와 레시피, 구급킷 소비처 | 연구·제작 |
| D8 | 기능실 4종(주방·침실·의무실·연구실)과 보상을 유지할지 | 방·사기·식량 |
| D9 | 해치 중앙 저장고 구조를 유지할지 | 물류·식량 |
| D10 | 최근 사건 기록장(24시간·200건)을 게임 기능으로 남길지 | 명령·이벤트 |
| D11 | 전력 정산 2.5초 묶음을 유지할지 | 전력 |
| D12 | HUD 전력 요약에 칸 모듈·동적 부하를 넣을지 | 전력 |
| D13 | 상단·합류·중계기, 지붕 받침·업그레이드 비용이 내정인지 변동 구역인지. 수리 비용은 디렉터 결정됨(2026-12-19: 파손 건물은 건설비의 약 30%, 부분 손상은 시간만 — §4-2) | 건설·목록 밖 |
| D14 | 작은 규칙들: 뇌진탕의 수면 소진 +40%(사기 −10은 있음), `tough`·`berserker` 특성, 하역 보호(AI-23), 작물 조건 표본 방식, 급식 때 환자 정책, 전원 행동불능 때 판 종료 | 각 카드 |

### 9-2. 엔진 판단 (메인/엔진 세션 몫, 디렉터 결정 아님)
| E | 공백 | 근거 |
|---|---|---|
| E1 | 해시되지 않는 파생 캐시 자리 + 불러온 뒤 재생성 훅 | 구판 `save.ts:143-266` 캐시 9종 |
| E2 | 일시정지 중 명령 적용 경로 | 구판 `world.md:90`(일시정지 중 배치 즉시 반영) |
| E3 | 같은 틱 안에서 시스템이 앞 시스템의 이벤트를 읽는 통로 | 구판 틱 파이프라인 |
| E4 | 설정 해시 불일치 시 즉시 예외 → 개발 중 완화 여부 | `night-machine/src/core/sim.ts:48-49` |
| E5 | 일부만 성공한 명령의 보고 방식 | 구판 청사진 배치 등 |

## 10. 해석 목록 (분석 세션이 정한 것)
- 시스템 묶음: "식량"을 3a~3d + 욕구 3e로, "건강"을 코어 8a + 의료 8b로 나눴다.
- 추가한 기반 카드: 작업 배정·예약, 욕구, 건설, 길찾기, 맵, 틱·시간·호스트, RNG·명령·엔티티, 세이브, UI·렌더.
- 1막 목표·상단·합류는 변동 구역 목록에 없지만 전투 결과 단계 안에서 돈다. 그래서 "목록 밖 — 판정 보류"로 뒀다.
- 맵 생성 규칙은 변동 구역이 아니지만, 지도 구조 결정에 판정이 달려 "판정 보류"로 뒀다.
- RNG 새 이름(`map`·`crew`·`weather` 등)은 엔진 예시 이름을 따른 분석 세션의 제안이다.
- 크기(작음/중간/큼)는 옮길 줄 수와 연결부 개수로 판단했다.
- 이식 순서 4번(전력 코어)의 "테스트용 가짜 공급"은 발전기 설계를 건드리지 않고 전력 코어를 검증하기 위한 방법 제안이다. 발전기 설계 제안이 아니다.
