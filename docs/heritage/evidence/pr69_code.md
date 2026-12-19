# P_pr69_code — PR #69 테스트 외 코드 점검 (sim·data·save·host·platform·scripts)

- 대상: `77409c6`(PR #69 머지, 부모 `0c7f38f`), `.test.ts`를 뺀 76개 파일, +4,680/−293. `src/save`·`src/host`·`src/platform`은 이번 PR에서 바뀐 것이 없다.
- 근거 줄 번호는 모두 `77409c6` 기준. 읽기 전용으로 점검했다(저장소 파일 수정 0, git 상태 변경 0). 직접 돌린 것은 `npx vitest run src/arch.test.ts` 하나뿐이다.

## 요약

1. **결론: 등급 B.** ARCH 위반 0건이고 `src/arch.test.ts`는 29/29 통과했다. 위생 스캔에서 실제 위반은 0건, 틱 순서는 개정된 ARCH-06 본문과 맞다. 발견은 모두 "중간" 이하다.
2. **사용자에게 가장 크게 보이는 것(중간, 정책상 의도된 것):** PR 전 세이브는 `SAVE_FORMAT`과 `schemaVersion`이 그대로여서 "예전 버전 저장 파일이에요"(`legacySaveReset`)가 아니라 "깨진 저장 파일이에요"(`invalidSave`)로 거부된다. 명세 WLD-228·280이 정한 동작이고 R0 이후 계속 지켜 온 정책이다. 문구만 오해를 부른다.
3. **명세와 코드가 어긋난 곳 2건(낮음, 변동 구역):** WLD-242는 래치 뒤 `[이설]`의 거부 사유를 `relayLatched`로 정했는데 코드는 `notRelocatable`을 낸다. WLD-226은 슬로우를 "스펠별 설정"으로 정했는데 코드는 두 스펠 값 중 큰 값 하나를 쓴다. 지금은 두 값이 같아서 동작 차이가 없다.
4. **죽은 코드:** 저장되는 필드 `postureCovered`는 쓰고 검사만 할 뿐 읽는 곳이 없다. 이 밖에 `applyHoldGrace`·`holdGraceMs`(AST-15를 UI에 연결하지 않음), `listSupplyCrates`, `nearestPoweredRampartByTile`, 설정 키 `lineShares.siege`가 실제 코드에서 쓰이지 않는다.
5. **WRP-44 성능 인라인 4곳이 기존 규칙 함수를 복제했다.** 지금은 모두 동치임을 확인했지만, 나중에 규칙을 바꿀 때 한쪽만 고치면 어긋날 위험이 있다.

## 변경 파일 분류표

영역 기준: **내정** = 내정 코어(전력 우선순위 차단·공조·식량·사기·전용방·1×1 모듈·물류·작업표·기술·건강·응급처치·연구·제작), **변동** = 습격·경보·전투·조명/암전·공성 병기·사물함, **공용** = 세이브·틱·월드 틀처럼 양쪽이 같이 쓰는 것, 벤치, 도구. 상단·합류는 두 목록 어디에도 없어 (해석) 공용으로 넣었다.

| 파일 | +/− | 영역 | 한 줄 요약 |
|---|---|---|---|
| scripts/bench-tick.mjs | +50/−0 | 벤치 | WRP-41 틱 벤치 실행기(node `perf_hooks` 시계를 주입) |
| scripts/sim-act1.mjs | +62/−0 | 벤치 | WRP-30 1막 배치 실행기 |
| scripts/viewport-audit.mjs | +54/−15 | 도구 | 화면 감사 보강(고정 대기·재시도 루프) |
| src/data/act1BenchConfig.ts | +127/−0 | 벤치 | 1막 배치·틱 벤치 설정 |
| src/data/assistConfig.ts | +14/−0 | 변동 | AST 자석 조준 설정(`holdGraceMs` 포함) |
| src/data/buildConfig.ts | +17/−0 | 변동 | 옛 세계 중계기 설비(`latchActivation`) |
| src/data/caravanConfig.ts | +55/−0 | 공용 | 상단 방문·가격 변동·긴급 포드 |
| src/data/combatConfig.ts | +70/−0 | 변동 | 스펠 3종·엄폐·지혈·공성 병기 |
| src/data/combatWorldConfig.ts | +2/−0 | 변동 | 공성 병기 잔해 품목 |
| src/data/glRendererConfig.ts | +3/−0 | 변동 | 방 조명 `roomLight` |
| src/data/juiceConfig.ts | +6/−0 | 변동 | 암전 어둡기 시간·농도 |
| src/data/raidPresetConfig.ts | +18/−5 | 변동 | 습격 프리셋 전선·방향 |
| src/data/recruitmentConfig.ts | +21/−0 | 공용 | 합류 상한 8·간격 |
| src/data/researchConfig.ts | +1/−0 | 공용 | 주석 1줄 |
| src/data/storytellerConfig.ts | +25/−7 | 변동 | 중계기 파상·24시간 경고·4방향 |
| src/data/viewConfig.ts | +4/−1 | 변동(경보) | 식량 위기 칩 기준 `alerts` |
| src/data/worldConfig.ts | +6/−0 | 공용 | assist·recruitment·caravan 설정 연결 |
| src/sim/__bench__/act1Batch.ts | +774/−0 | 벤치 | 1막 배치 시뮬·WRP-34 판정 |
| src/sim/__bench__/tickBench.ts | +277/−0 | 벤치 | 틱 시간 측정(시계 주입) |
| src/sim/assist/aim.ts | +218/−0 | 변동 | 자석 조준 코어 + `applyHoldGrace` |
| src/sim/assist/index.ts | +2/−0 | 변동 | export |
| src/sim/assist/types.ts | +90/−0 | 변동 | 조준 계약 |
| src/sim/combat/arenaRun.ts | +2/−2 | 변동 | 지원 집계 맵 키 타입 넓힘 |
| src/sim/combat/fsm.ts | +4/−2 | 변동 | CMB-37 흐름장 끝에서 approach 통과(R8 정정) |
| src/sim/combat/support.ts | +297/−4 | 변동 | 스펠 발동·넉백·방벽 강화·지혈 시간 |
| src/sim/combat/types.ts | +180/−8 | 변동 | 스펠·엄폐·공성 병기 계약 |
| src/sim/map/construction.ts | +2/−1 | 공용 | MAP-128 래치 설비는 꺼진 채 완공 |
| src/sim/map/fortification.ts | +24/−11 | 변동 | `exitBlocked` 계산 인라인(성능) |
| src/sim/map/types/buildings.ts | +4/−1 | 변동 | 건물 종류 `oldWorldRelay` 추가 |
| src/sim/map/types/config.ts | +6/−0 | 공용 | `BuildingSpec.latchActivation` |
| src/sim/orders/shelter.ts | +176/−120 | 변동 | 대피·성채 상태를 typed array로 재작성 + `computeCitadelStatus` |
| src/sim/orders/types.ts | +24/−0 | 변동 | `CitadelStatus` 계약 |
| src/sim/pathfinding/flowField.ts | +46/−31 | 공용 | 흐름장 힙을 typed array로 바꿈(성능) |
| src/sim/power/grid.ts | +121/−1 | 공용(내정 접촉) | 망별 `hasBattery`, 방벽 전원 캐시 |
| src/sim/power/types.ts | +48/−0 | 공용 | `FortPowerApi` 계약 |
| src/sim/storyteller/compose.ts | +25/−10 | 변동 | STY-72/73 경고 굴림·방향 |
| src/sim/storyteller/index.ts | +1/−0 | 변동 | export |
| src/sim/storyteller/relayWaves.ts | +83/−0 | 변동 | 중계기 파상 편성 |
| src/sim/storyteller/schedule.ts | +29/−0 | 변동 | 중계기 구간 스케줄 차단(STY-77/78) |
| src/sim/storyteller/types.ts | +118/−17 | 변동 | 계약 |
| src/sim/world/act1World.ts | +225/−0 | 공용 | 합류·상단·교역·포드·크레딧 |
| src/sim/world/actionLogistics.ts | +2/−1 | 내정(물류) | 선반 적재 시 보급 상자 제외 |
| src/sim/world/caravan.ts | +135/−0 | 공용 | 상단 방문 굴림·교역 평가 |
| src/sim/world/combatGating.ts | +51/−0 | 변동 | 엄폐·지혈 판정, 방벽 밖 엄폐 해제 |
| src/sim/world/combatMoves.ts | +18/−1 | 공용(경계: 사물함) | WLD-205 정정: 장비 반납이 식사·수면 등을 기다림 |
| src/sim/world/combatStep.ts | +155/−21 | 변동 | 사냥·슬로우·기절·엄폐·보급 상자 드롭·스토리텔러 단계 |
| src/sim/world/combatWorld.ts | +96/−6 | 변동 | `fortCache`·`exitFlow`·`huntFlow` 파생 |
| src/sim/world/commandCombat.ts | +136/−2 | 변동 | `activateSpell`·`setColonistCover`·`startSelfTend` |
| src/sim/world/commands.ts | +23/−0 | 공용 | 1막 명령 분기·래치 가드 |
| src/sim/world/create.ts | +45/−3 | 공용 | `buildNav` 인라인(성능), 새 상태 초기값 |
| src/sim/world/farmFood.ts | +2/−1 | 내정(식량) | 보급 상자 부패 처리 |
| src/sim/world/index.ts | +2/−0 | 공용 | export |
| src/sim/world/jobCandidates.ts | +2/−2 | 내정(물류) | `getItemStorageRank` 사용 |
| src/sim/world/medicine.ts | +4/−1 | 내정(건강) + 변동(레버) | WLD-202 정정: 레버 조작자는 간호 배정에서 제외 |
| src/sim/world/raidPreset.ts | +14/−1 | 변동 | 프리셋 전선·방향·`fortCache` |
| src/sim/world/recruitment.ts | +10/−0 | 공용 | `trackCJoinDays` |
| src/sim/world/relay.ts | +132/−0 | 변동 | 중계기 가동·래치·진행 |
| src/sim/world/save.ts | +5/−1 | 공용 | 로드할 때 `fortCache` 재계산 |
| src/sim/world/saveCodec.ts | +1/−0 | 공용 | 직렬화에서 `fortCache` 제외 |
| src/sim/world/saveEnvelope.ts | +3/−0 | 공용 | `validateAct1Save` 호출 |
| src/sim/world/saveValidateAct1.ts | +63/−0 | 공용 | 1막 블록 검사 |
| src/sim/world/saveValidateCombat.ts | +23/−1 | 변동 | 스펠·엄폐·지혈 필드 검사 |
| src/sim/world/shelfIndex.ts | +14/−0 | 내정(물류) | 보급 상자 품목 순위 |
| src/sim/world/step.ts | +19/−3 | 공용 | 파생 캐시 재빌드, 엄폐 해제·지혈 진행 단계 |
| src/sim/world/supply.ts | +61/−2 | 내정(물류) | 보급 상자 생성·조회, 랙 집계에서 제외 |
| src/sim/world/testHelpers.ts | +7/−3 | (테스트 보조 — 판정 제외) | `fortCache` 동반 생성 |
| src/sim/world/types.ts | +1/−0 | 공용 | export |
| src/sim/world/types/act1.ts | +211/−0 | 공용 | 1막 상태·명령 계약 |
| src/sim/world/types/commands.ts | +27/−3 | 공용 | 명령 계약 |
| src/sim/world/types/config.ts | +8/−0 | 공용 | `SimConfig`에 assist·recruitment·caravan 추가 |
| src/sim/world/types/entities.ts | +5/−0 | 내정(물류) | `GroundItem.inCrate` |
| src/sim/world/types/events.ts | +26/−2 | 공용 | 이벤트 계약 |
| src/sim/world/types/preset.ts | +5/−0 | 변동 | 프리셋 `wires`(PWR-80) |
| src/sim/world/types/state.ts | +61/−2 | 공용 | 상태 계약(relay·recruitment·caravan·credits·combat 필드) |
| tools/art/pack.py | +2/−1 | 도구 | 공성 병기 스프라이트 별칭 |

### 내정 코어에 닿은 변경(별도 표시)

- 전력: `src/sim/power/grid.ts:95-126` 망별 `hasBattery` 플래그. 망을 계산하는 방식은 바꾸지 않고 플래그만 더했다.
- 물류: `src/sim/world/supply.ts:290`(랙 집계에서 `inCrate` 제외), `supply.ts:443-475`(`listSupplyCrates`·`addToSupplyCrate`), `actionLogistics.ts`(선반 적재 시 상자 제외), `jobCandidates.ts`(`getItemStorageRank`), `shelfIndex.ts`, `types/entities.ts`(`inCrate`).
- 식량: `farmFood.ts`(보급 상자 부패 처리), `act1World.ts:188-192`(교역으로 창고 차감 — 발견 #6).
- 건강·응급처치: `medicine.ts`(WLD-202 정정 — 레버 조작자는 간호 배정에서 제외), `commandCombat.ts:438-477`·`combatStep.ts`의 `advanceSelfTend`(지혈 시 의료 기술 훈련).
- 경계: `combatMoves.ts:315-335` 장비 반납 대기(WLD-205 정정). 사물함(변동)과 내정 일정이 만나는 곳이다.

## 발견 목록

심각도: 높음(바로 고쳐야 함) / 중간(사용자에게 보이거나 명세 판단이 필요) / 낮음(동작은 맞고 위험만 있음) / 정보.

| # | 심각도 | 종류 | 경로:라인 | 설명 | 변동 구역? |
|---|---|---|---|---|---|
| 1 | 중간 | 세이브 호환 | src/sim/world/saveEnvelope.ts:181-185, src/sim/world/types/save.ts:15,18, src/ui/i18n/ko/hud.ts:194-195 | 이번 PR이 필수 필드를 늘렸지만 `SAVE_FORMAT='pocketRim_v2'`·`CURRENT_SCHEMA_VERSION=1`은 그대로다. 그래서 PR 전 세이브는 `legacySaveReset`("예전 버전 저장 파일이에요")이 아니라 `invalidSave`("깨진 저장 파일이에요")로 떨어진다. 명세 WLD-228(world.md:1222)과 WLD-280(world.md:1290)의 "클린 리셋, 마이그레이션 없음 — 없는 세이브는 `invalidSave`"와 일치한다. `SAVE_FORMAT`은 R0-1B(`7367d51`) 이후 한 번도 바뀌지 않은 정책이다. 명세 위반은 아니고 문구가 오해를 부르는 문제다. | 공용 |
| 2 | 낮음 | 명세 어긋남 | src/sim/world/relay.ts:60-92, src/sim/map/hubs.ts:62-64 | WLD-242(world.md:1237)는 래치 뒤 `[이설]`을 `relayLatched`로 거부하라고 한다. 그런데 `rejectedByRelayLatch`는 `setBuildingEnabled`·demolish·deconstruct만 처리한다. 이설은 중계기 spec에 `relocatableOnly`가 없어서 `hubs.ts:64`의 `notRelocatable`로 거부된다. 거부된다는 결과는 같고 사유 코드만 다르다. | 변동 구역 — 보류 |
| 3 | 낮음 | 명세 어긋남 | src/sim/world/combatStep.ts:254-256,330 | WLD-226(world.md:1220)은 "슬로우 중 이동 진척 × (1 − slowPenalty)(스펠별 설정)"이라고 한다. 코드는 어느 스펠이 걸었든 `Math.max(empPulse.slowPenalty, rampartPulse.slowPenalty)` 하나를 쓴다. 지금은 두 값이 모두 0.3(combatConfig.ts:302,315)이라 동작 차이가 없다. 값이 달라지면 차이가 드러난다. | 변동 구역 — 보류 |
| 4 | 낮음 | 명세에 없는 분기 | src/sim/world/act1World.ts:99-101 | `runRecruitmentHour`는 합류가 없어도 인원이 `cap` 이상이면 바로 `closed=true`로 만든다. WLD-255(world.md:1259)는 "합류 뒤" 상한 래치만 정한다. (해석) 처음부터 8명 이상인 프리셋을 위한 안전장치로 보이고, 결과도 래치와 같다. | 공용 |
| 5 | 낮음 | 틱 순서 표현 | src/sim/world/step.ts:331-332 | CMB-90(combat.md:504)과 WLD-223(world.md:1217)은 방벽을 벗어난 정착민의 엄폐를 "3단계에서" 해제한다고 쓴다. 코드는 4단계(행동) 이동 뒤, 사격 단계 전에 `clearOffRampartCover`를 실행한다. 같은 틱 사격 전에 해제되므로 결과는 오히려 정확하다. 명세 문구만 코드와 다르다. | 변동 구역 — 보류 |
| 6 | 낮음 | 관례 불일치 | src/sim/world/act1World.ts:188-192 | `tradeCaravan`으로 팔아 창고 수량이 0이 돼도 `storageFreshness[kind]`를 지우지 않는다. `actionLogistics.ts:151-154`, `needsWorld.ts:230-233`, `farmFood.ts:417`은 지운다. 남은 값은 부패 루프에서 건너뛰고(farmFood.ts:407) 다음 입고 때 다시 정해지므로 지금은 해가 없다. 다만 값 0과 신선도가 남는다. 내정 코어(식량)에 닿는다. | 아니오 |
| 7 | 낮음 | 죽은 저장 필드 | src/sim/world/commandCombat.ts:471, src/sim/world/types/state.ts:186, src/sim/world/saveValidateCombat.ts:131 | `selfTendById[*].postureCovered`는 쓰고 세이브 검사만 할 뿐, 읽는 곳이 테스트 밖에 하나도 없다. 세이브에 의미 없는 필드가 남는다. | 변동 구역 — 보류 |
| 8 | 낮음 | 죽은 코드 | src/sim/assist/aim.ts:203-215, src/data/assistConfig.ts:12 | `applyHoldGrace`(AST-15)와 `holdGraceMs`는 `src/ui`·`src/app`·`src/render`·`src/host` 어디서도 쓰지 않는다(grep 0건). 실제 게임에서는 꾹 누르기 유예가 적용되지 않는다. | 변동 구역 — 보류 |
| 9 | 낮음 | 죽은 코드 | src/sim/world/supply.ts:443 | `listSupplyCrates`(WLD-270 파생 조회)는 테스트에서만 쓴다. 렌더·UI에는 `inCrate`나 `listSupplyCrates` 참조가 없다. (해석) 보급 상자가 화면에 따로 표시되지 않을 수 있지만, UI는 이번 점검 범위 밖이다. | 아니오(내정 물류) |
| 10 | 낮음 | 죽은 코드 | src/sim/power/grid.ts:197, src/sim/power/types.ts:85 | `nearestPoweredRampartByTile`은 테스트에서만 쓴다. | 변동 구역 — 보류 |
| 11 | 낮음 | 미사용 설정 키 | src/data/storytellerConfig.ts:64, src/sim/storyteller/compose.ts:34, src/sim/storyteller/types.ts:196 | `lineShares.siege: 0`은 읽히지 않는다. siege 몫은 `siegeShare` 인자로 계산한다. 타입이 `Record<EnemyLine, number>`라서 키만 강제된다. | 변동 구역 — 보류 |
| 12 | 정보 | 미사용 export | src/sim/assist/types.ts:11, src/sim/world/types/act1.ts:42, src/sim/world/combatGating.ts:120,137,143 | `AIM_SHAPES`·`JOIN_KINDS`는 테스트에서만 쓴다. `isRampartTile`·`isColonistCovered`·`isSelfTending`은 export만 되어 있고 실제 사용은 `combatGating.ts` 안뿐이다. `WEAPON_IDS`는 이전부터 있던 상수이고 이번 PR은 `ramStrike`만 더했다. | 일부 변동 |
| 13 | 낮음 | 규칙 복제(성능 인라인) | src/sim/world/create.ts:319-352 ↔ src/sim/map/tiles.ts:30-66; src/sim/map/fortification.ts:315-352 ↔ 291-309; src/sim/world/commandCombat.ts:413-437 ↔ src/sim/world/combatGating.ts:120; src/sim/world/commandCombat.ts:358 ↔ `scaleHealthConfig` | WRP-44 등에서 통행·속도, `classifyFortEdge`, 방벽 타일 판정, 체력 스케일을 인라인으로 복제했다. 네 쌍 모두 현재 동치임을 확인했다. 원본만 고치면 어긋날 수 있다. | 일부 변동 |
| 14 | 낮음 | 명세에 없는 분기(테스트용 폴백) | src/sim/combat/support.ts:131-148 | `isEnemyOpen`에 `mapConfig`가 없을 때 쓰는 별도 판정 경로가 있다. 실제 게임은 항상 `mapConfig`를 넘긴다. 테스트용 경로가 실제 규칙과 갈라질 위험이 있다. | 변동 구역 — 보류 |
| 15 | 낮음 | 의미 과적 | src/sim/world/combatStep.ts:437 | 사격 후보 목록에서 숨은 정착민(엄폐·지혈)을 `incapacitated: true`로 표시한다. 같은 필드를 "행동불능" 뜻으로 읽는 다른 소비자가 생기면 오해할 수 있다. 지금은 표적에서 빼는 용도로만 쓴다. | 변동 구역 — 보류 |
| 16 | 낮음 | 한 틱 상태 불일치 | src/sim/world/act1World.ts:63, src/sim/world/step.ts(`refreshLifeStates` → `resolveCombatOutcomes` 순서) | 생존자 합류는 5단계 `refreshLifeStates` 뒤에 실행된다. 그래서 합류자는 다음 틱 1~4단계 동안 `lifeById='active'`이면서 체력은 깎인 상태다. 작업 배정은 `isColonistAble`(health 기반)이 막지만, `lifeById`를 직접 읽는 코드에는 한 틱 동안 '활동 중'으로 보인다. (해석) 영향은 미미하다. | 공용 |
| 17 | 낮음 | 경계 사례 | src/sim/world/act1World.ts:56 | `listRaidSpawnTilesForDirection(...)[0]!`은 그 방향 가장자리에 통행 가능한 칸이 없으면 `undefined`가 되어 위치가 깨진다. 지금 맵 생성기에서는 일어나지 않는 것으로 보이지만 막는 장치가 없다. | 공용 |
| 18 | 낮음 | 설정 공유 | src/sim/combat/accuracy.ts:61 | EMP 명중 감소는 스펠 전용 키가 아니라 공용 `config.support.disruption.accuracyPenalty`(0.3, combatConfig.ts:283)를 쓴다. 스펠 수치만 따로 튜닝하기 어렵다. | 변동 구역 — 보류 |
| 19 | 낮음 | 세이브 검사 공백 | src/sim/world/saveValidateAct1.ts:27-63, src/sim/world/relay.ts:127 | 설정의 `relay.waveHours.length`와 `waves.length`가 같은지 아무도 검사하지 않는다(`advanceRelay`는 `waves.length`를 쓴다). `pressure.hunting`은 plain object인지만 본다(combat.md:70 명세대로). `storageFreshness` 무검사는 이전부터다. | 일부 변동 |
| 20 | 정보 | 명세 침묵 | src/sim/world/relay.ts:110-132 | 진행도가 이미 목표에 닿았으면 중계기가 파괴된 뒤에도 완료 처리가 된다. 명세에 이 경우가 없다. | 변동 구역 — 보류 |
| 21 | 정보 | RNG 스트림 공유 | src/sim/world/act1World.ts, src/sim/world/caravan.ts:23-67 | 합류와 상단 굴림이 `storyteller` 스트림을 같이 쓴다(WLD-256 명세대로). 그래서 PR 전과 같은 시드라도 날씨·습격 순서가 달라진다. 결정성(같은 시드 → 같은 결과)은 유지된다. | 공용 |
| 22 | 정보 | 문서 낡음 | src/data/viewConfig.ts:272-279 | `alerts` JSDoc이 `causeChips` 설명과 필드 사이에 끼어 `causeChips`가 문서를 잃었다. `alerts` 설명의 "in the hatch"도 WRP-02 계산 범위(해치+바닥+랙)와 다르다. | 변동(경보) — 보류 |
| 23 | 정보 | 문서 낡음 | src/sim/__bench__/act1Batch.ts:266-275 | `judgeAct1Batch`에 JSDoc이 두 개 붙어 있다. 앞의 것은 "at least one seed"인데 실제 판정은 "EVERY" 시드다. | 벤치 |
| 24 | 정보 | 기본값 중복 | src/sim/__bench__/tickBench.ts:185 | `ticksPerSample = 2` 기본값이 설정과 겹친다. 호출부(265·268)는 설정값을 넘기므로 실제 영향은 없다. | 벤치 |
| 25 | 정보 | 도구 안정성 | scripts/viewport-audit.mjs | 고정 `waitForTimeout`과 재시도 루프에 기대고 있어, 느린 환경에서 결과가 흔들릴 수 있다. | 도구 |

### 확인했지만 문제가 아니었던 것

- 입력 mutate: 새 코드의 `delete`는 모두 지역 복사본에만 쓴다. 0건.
- 하드코딩 수치: 새 sim 줄의 숫자 리터럴은 수학 상수(0.5·2·4·16), enum 코드, `1e-9` epsilon뿐이다. 밸런스 수치는 모두 `src/data`에서 온다.
- 비결정·모듈 상태: 0건. 모듈 수준 컨테이너는 `combatMoves.ts:315` `GEAR_RETURN_WAITS_FOR`, `caravan.ts:82` `ITEM_KINDS`뿐이고 둘 다 불변 `ReadonlySet`이다.
- sim에서 UI import: 0건(arch.test가 강제).
- `huntFlow` 재사용 창(combatStep.ts:236-248): CMB-37(combat.md:200)이 명시한 규칙이다. nav가 재빌드되면 `withoutCombatNav`로 함께 버려진다(combatWorld.ts:62-66, 90-94).
- 성능 인라인의 동치(발견 #13): `buildNav`↔`isTilePassable/getTileSpeed`, `computeColonistExitBlocked`↔`classifyFortEdge`를 줄 단위로 대조했다.
- 상단 굴림 순서(caravan.ts:21,30): 설정 키 순서(`Object.keys`)를 따른다. 명세의 "설정 표 순서"이고 결정적이다.

### 틱 순서 (ARCH-06) 판정

`step.ts`의 실행 순서는 다음과 같다. 2a `rebuildDerivedCaches`(`ordersGrid`·성채·`fortCache` 포함) → 온도·전력·열 → 식량 → `refreshCombatNav` → `runEnemyPhase` → 정착민 전투 이동 → 작업 배정·`enforceEvacuation` → 4단계 행동 → `syncCarriedPatients` → **새로 추가된 `clearOffRampartCover`·`advanceSelfTend`(331-332)** → `runShotPhase` → 출혈 → 욕구 → `refreshLifeStates` → `resolveCombatOutcomes`(그 안에서 `advanceRelay` → 스토리텔러 → `runRecruitmentHour` → `runCaravanHour`) → 연막·강화장 만료 → 사기 → 6단계 재빌드.

개정된 ARCH-06 본문과 맞는다. 명세 문구의 "3단계"와 다른 점은 발견 #5에 적었다.

## 세이브 호환 판정

- **스키마 버전:** `CURRENT_SCHEMA_VERSION = 1`, `SAVE_FORMAT = 'pocketRim_v2'` 둘 다 바뀌지 않았다(types/save.ts:15,18).
- **새 필수 필드:** `relay`·`recruitment`·`caravan`·`credits`·`storyteller.relayWavesComposed`·`relayCompletionHandled`·`plannedRaid.directions`·`relayWave`(saveValidateAct1.ts:27-63), `combat.spellReadyAtTick`·`reinforceFields`·`coveredById`·`selfTendById`(saveValidateCombat.ts 약 113-132).
- **새 선택 필드:** `stunnedUntilTick`·`slowedUntilTick`(있을 때만 정수 검사), `GroundItem.inCrate`(있으면 반드시 `true`, saveValidateAct1.ts:59-62), `pressure.hunting`(plain object인지만 검사).
- **파생 캐시:** `fortCache`는 직렬화에서 빠지고(saveCodec.ts:122) 로드할 때 `computeFortDerived`로 다시 만든다(save.ts:249-264). `combatNav`(`exitFlow`·`huntFlow` 포함)도 저장하지 않는다. 저장 → 로드 → 재저장이 같은 구조를 유지한다.
- **PR 전 세이브를 로드하면:** 형식이 같아 `saveFormat` 분기(saveEnvelope.ts:181-183)를 통과한다. 이후 새 필수 필드 검사에서 `invalidSave`로 거부된다. 결과는 **클린 리셋(명세 의도)이지만, 사용자 문구는 "깨진 저장 파일이에요"다**(발견 #1). 마이그레이션이 없으므로 저장 데이터를 몰래 바꾸는 위험은 없다.
- **판정:** 명세에 맞다. 남은 위험은 사용자 문구 하나뿐이다. 슬롯 UI가 `invalidSave`를 받은 슬롯을 지우는지는 조사하지 않았다(아래 「조사하지 못한 것」).

## `src/arch.test.ts`가 강제하는 것

실행 결과: `npx vitest run src/arch.test.ts` → 1개 파일, **29개 테스트 통과**. 주석은 지우고 검사하며, `*.test.ts`는 스캔하지 않는다.

- **ARCH-01 (63-67줄):** `src/sim`·`src/data`에서 다음을 금지한다. `window|document|globalThis|requestAnimationFrame|cancelAnimationFrame|setTimeout|setInterval|localStorage|sessionStorage|indexedDB|navigator|HTMLCanvasElement|CanvasRenderingContext2D|performance`, 그리고 `Math.random|Date.now`.
- **import 경계:** sim·data는 sim·data·vitest만 import한다(69). 도메인별 규칙은 AI(80), RES(91), MOOD(102), MAP의 research 금지(113), PTH(124), CMB(138 — map·pathfinding·power·health·assist·rng 허용), STY(154)다. data는 data와 `sim/**/types`만 import한다(168).
- **ARCH-12 (178):** `stepWorld`는 host만 호출한다.
- **ARCH-16 (182-206):** 타일 크기 곱셈, 색 리터럴, canvas 변환, 렌더 결정성을 본다. ARCH-15(194)는 canvas에 글자를 직접 그리지 못하게 한다.
- **ARCH-17 (208·212):** 한글은 ui/i18n 안에만, SVG는 아이콘 카탈로그 안에만 둔다.
- **ARCH-18 (217):** 플랫폼 API는 `src/platform`에서만 쓴다.
- **R0·R5 잔재:** prefs 키(222), 옛 심볼(227), ORD-71(232), STY-64(236), 허브 kind 문자열(241).
- **이번 PR이 추가한 3개:** assist는 자기 모듈과 map·combat·power의 types만 import한다(247). AST-07 심볼은 0건이어야 한다(260). ORD-83 `outsideCitadelMask`는 `sim/orders` 안에서만 쓴다(264).
- **ARCH-04 (269):** rAF는 host·app에서만 쓴다.
- **빈틈(정보):** 정규식에 `new Date(`가 없다. grep으로 따로 찾아 보니 0건이었다. `tsconfig.sim.json`(lib ES2022, `types: []`)도 `npm run typecheck`에 들어 있어서 DOM 타입을 쓰면 컴파일 단계에서도 막힌다.

## 저장소 전체 위생 스캔

명령: `grep -rnE 'Math\.random|Date\.now|performance\.now|setTimeout|setInterval|requestAnimationFrame|window\.|document\.' src/sim src/data`

| 위치 | 구분 | 내용 | 판정 |
|---|---|---|---|
| src/sim/world/gait.test.ts:543 | 테스트 | 주석 속 단어 "window," | 위반 아님 |
| src/sim/__bench__/act1Batch.ts:27 | 벤치 | 주석 속 "per window." | 위반 아님 |
| src/sim/rng/rng.test.ts:222 | 테스트 | 테스트 이름 속 문자열 | 위반 아님 |
| src/sim/rng/types.ts:5 | 실제 코드(주석) | 주석 속 언급 | 위반 아님 |

- 모듈 수준 `let`·`var`: `src/sim`·`src/data` 모두 0건.
- 모듈 수준 컨테이너: `combatMoves.ts:315`·`caravan.ts:82`(불변 `ReadonlySet`), `structureWorld.test.ts:100`(테스트). `new Map`은 모두 함수 안에서만 만든다.
- `new Date|Date(|crypto.|process.|require(`: sim·data에서 0건.
- 벤치: `act1Batch.ts`·`tickBench.ts`는 시계를 인자(`now`)로 받고 `performance`라는 단어도 쓰지 않는다. 실제 측정은 `scripts/*.mjs`가 node `perf_hooks`로 한다. 입력 mutate도 없다. 게임 코드는 `__bench__`를 import하지 않는다(`src/data/benchConfig.ts:1`·`combatBenchConfig.ts:1`의 타입 import만 있고, arch 규칙상 허용).
- **결론: 실제 위반 0건.**

## 조사하지 못한 것

- 새 sim API(`listSupplyCrates`·`applyHoldGrace`·경보·조명)를 UI·렌더·app이 어떻게 쓰는지. 범위 밖이라 사용 여부 grep만 했다.
- 테스트 파일이 충분한지. 다른 에이전트 담당이다.
- 전체 `npm test`·`npm run typecheck`. 메인 세션이 돌린다.
- 슬롯 UI(`src/app/hooks` 등)가 `invalidSave`를 받은 슬롯을 지우는지, 그대로 남기는지.
- 벤치의 실제 실행 시간과 WRP-42 p99 게이트 수치. 벤치를 돌리지 않았다.
- `src/sim/world/fixtures/*.json`. 규칙상 열지 않았다.
- 맵 생성기가 네 방향 가장자리마다 통행 가능한 칸을 항상 보장하는지(발견 #17).

## 디렉터 결정이 필요할 수 있는 것

1. PR 전 세이브가 "깨진 저장 파일이에요"로 보이는 문제(발견 #1). 지금처럼 둘지, 아니면 필수 필드가 늘 때 `SAVE_FORMAT`을 올리거나 문구를 바꿔 "예전 버전" 경로로 보낼지. 현재 명세(WLD-228·280)는 `invalidSave`를 명시한다.
2. 변동 구역 항목(#2·#3·#7·#8·#11·#20)은 건강 상태만 기록했고 판단은 보류한다. 명세 문구를 코드에 맞출지, 코드를 명세에 맞출지는 변동 구역이 확정된 뒤 정하면 된다.
