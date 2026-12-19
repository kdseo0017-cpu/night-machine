# S4 — 시스템 카드 ⑧ 건강·쓰러짐(행동불능)·응급처치

기준: pocket-rim main `77409c6`, night-machine main `e34500b`(엔진 규약만 근거). 읽기 전용 분석. 단일 파일 테스트 2개만 실행: `src/sim/health/health.test.ts` 69/69 통과, `src/sim/world/healthWorld.test.ts` 32/32 통과.

## 요약 (5줄)
1. **건강 코어(`src/sim/health`)는 A** — 개편 R1 단일 HP·출혈 DoT·중상·행동불능 래치가 순수 함수 234줄, 수치는 전부 `healthConfig`, 테스트 69개가 config에서 값을 유도한다. 옛 5부위 코드는 **죽은 코드 없이 완전히 지워짐**(`partHp`·`bloodLoss`·`capacities` 등은 저장 거부 테스트용 R0 샘플에만 남음).
2. **치료·의료 작업(`src/sim/world/medicine.ts`·`bedWorld.ts`·`autonomy.ts`)은 B** — R4 의료 우선순위(①응급 지혈→②구출→③급식→④지혈)·5계층 투입·병원 침대 배정은 명세대로지만, 병원 침대 +5/+8 HP/h 월드 경로 테스트 없음, 대피 구역 단위 테스트가 실제로는 항상 `true`인 값만 지킴, 뇌진탕 "수면 소진 +40%"(잠금 Q5-2) 미구현.
3. 판정: 건강 코어 `손봐서 옮김`(거의 복사 — `advanceHealth`를 real/colony 두 시스템으로 쪼개고 HP/게임시간 단위를 초로 바꾸는 것만), 의료 작업 `손봐서 옮김`(선택 규칙 순수 함수는 그대로, 배정·이동·운반은 새 작업 시스템에 맞춰 다시 짬).
4. 변동 구역 경계: 피해 입구(`applyDamage`)·쓰러진 정착민 표적 제외·징집 여부·대피 안전 구역·자가 `[지혈]`·사물함 즉시 반납 — 값과 이벤트로만 정리(아래 최소 인터페이스).
5. 가장 큰 결정거리: (a) 회복·의료 작업이 전투 중 멈추는지(콜로니 시계) — 출혈은 새 엔진 코드 주석상 real, (b) "HP/게임시간"을 실제 초로 바꾸는 환산(구판 1게임시간 = 37.5초 at 1×), (c) 전원 행동불능을 `ctx.end('lose')`로 볼지.

---

## ⑧-A 건강 코어 — 구 저장소 이름: `health` 도메인 (`HLT-40`~`53`), `healthById`·`lifeById`, `advanceBleeding`·`refreshLifeStates`(`WLD-170`~`175`)
- 범위: 내정 코어 목록 대상 (단일 HP, 출혈 DoT, 중상, 행동불능, 회복·기상·완치). 적 인간 건강(`HLT-49`)은 변동 구역.

### 위치
- 파일:
  - `src/sim/health/types.ts` (352) — 계약 `HealthState`·`HealthHit`·`HealthContext`·`HealthEnvironment`·`HealthStatus`·`HealthConfig`·`HealthApi`
  - `src/sim/health/health.ts` (234) — 구현(순수 함수 10개)
  - `src/sim/health/index.ts` (2) — 재수출
  - `src/data/healthConfig.ts` (88) — 수치
  - `src/sim/world/step.ts` (416 중 약 100줄) — `colonistRestKind`(57-64), `advanceBleeding`(70-98), `incapacitationCauseKey`(101-105), `refreshLifeStates`(112-155), 파이프라인 호출(337-352)
  - `src/sim/world/jobPrimitives.ts` — `colonistHealthContext`(60-67), `colonistStatus`(70-72), `colonistInjuryEffect`(75-77), `isColonistAble`(80-84)
  - `src/sim/world/saveEnvelope.ts` — `HEALTH_NUMBER_FIELDS`·`isSavedHealth`·`validateHealthSave`(21-59, 호출 171)
  - `src/sim/world/commands.ts:199-220` — `debugDamageColonist`(WLD-172)
  - `src/sim/world/types/events.ts:116-131` — `colonistIncapacitated`·`colonyDefeated`
  - `src/sim/world/types/entities.ts:51-52` — `LifeState`·`LIFE_STATES`
- 주요 함수·타입: `createHealthState`(`health.ts:30`), `applyDamage`(`health.ts:48`), `pickSevereInjury`(`health.ts:85`), `tendWounds`(`health.ts:104`), `advanceHealth`(`health.ts:113`), `getPainLevel`(`health.ts:149`), `evaluateHealth`(`health.ts:157`), `scaleHealthConfig`(`health.ts:221`), `shouldVagrantRetreat`(`health.ts:226`), `getDownRecoveryProgress`(`health.ts:231`).
- config: `src/data/healthConfig.ts:31-88` — `maxHp 100`·`minHp −100`, `bleed{perPhysicalDamage 0.6, maxRatePerHour 60}`, `pain{75/50/25}`, `severeInjury{triggerHpRatio 0.3, cureHp 80, armorConstant 25, baseWeight, armorSlot, effect}`, `recovery{awake 2, floorSleepMin 1, bed 4, medicalBed 5, infirmary 8, medicineBonusPerLevel 0.03}`, `incapacitation{starvation 1, exhaustion 1, wakeMinHp 30, wakeMalnutritionBelow 0.7, wakeExhaustionBelow 0.5}`, `traits`, `enemyScaling`, `enemyRetreat`. 기후 노출 회복 배율은 `src/data/tempConfig.ts:27` `healingMultiplier 0.85`.
- 테스트: `src/sim/health/health.test.ts` (it 69 — `R1 contract & config`·`HLT-41`~`52` describe 13개), `src/sim/world/healthWorld.test.ts` (it 32 — `WLD-170`~`175` describe 7개), `src/sim/world/realtime.test.ts:285`(기후 노출 회복 ×0.85 1건).
- 명세: `docs/spec/health.md` `HLT-40`~`53`(옛 `HLT-01`~`30` 취소선 §4-9), `docs/spec/world.md` §4-21 `WLD-170`~`177`, `docs/spec/realtime.md` `TMP-51`(저체온·열사병 폐기), `docs/pocket_rim_overhaul_lock.md` 대원칙 5·Q3-3·Q5-1·5-2·5-4.

### 의존
- 다른 도메인:
  - 욕구 → 건강: `malnutrition`·`exhaustion`은 needs가 쓰고 건강은 읽기만(행동불능 판정) (`types.ts:88-91`, `health.ts:186-187`). 쓰러지면 needs 쪽에서 "바닥 수면"으로 취급(`needsWorld.ts:65-66`).
  - 기온 → 건강: `climateExposure` ≥ 문턱이면 회복 ×0.85 (`step.ts:79-80`), 심부 화상이면 노출 상승 ×2 (`src/sim/temp/hvac.ts:109`).
  - 건강 → 사기: 통증 단계(`moodWorld.ts:80`), 뇌진탕·심부 화상 여부(`moodWorld.ts:70-71`), 쓰러진 동료 수(`moodWorld.ts:37-39,72`), 의무실 여부(`moodWorld.ts:41-46`).
  - 건강 → 이동·작업 속도: `injuryEffect.moveSpeed`·`workSpeed`(`jobPrimitives.ts:75-77`, `types/api.ts:131-138`).
  - 건강 → 활동 정책: 요양 자동 평시 복귀 `hp ≥ maxHp ∧ 중상 없음 ∧ exhaustion === 0` (`jobNeeds.ts:139-145`).
  - 1막 합류자 HP −10 시작 (`act1World.ts:61`, `recruitmentConfig.ts:18`).
- UI/렌더: `src/ui/healthLine.ts`(HLT-52 한 줄 표시, `getDownRecoveryProgress`), `src/ui/hub/ColonistsPanel.tsx`, `src/ui/sheets/TargetSheet.tsx`, `src/ui/needsFoodStatus.ts`, `src/ui/alerts.ts:164-172`(`colonyDefeated` → 1×+일시정지, `isColonyDefeated` 배너), `src/ui/combatScreen.ts:125`·`src/render/look.ts:349`(적 HP 배율 — 변동 구역), i18n `src/ui/i18n/ko/world.ts:90-91,203-204`. `src/sim/health`는 `./types` 외 import 없음(ARCH-01 깨끗).
- 변동 구역 경계 (값·이벤트만):
  - **피해 입구:** 적 사격 → `resolveShotCycle` → `applyDamage(health, {amount, kind, armor: slotPhysical, injuryRoll}, traits=[], context, healthConfig)` (`src/sim/combat/fsm.ts:123-153`) → 결과를 `healthById`에 다시 씀 (`combatStep.ts:516-518`). `injuryRoll`은 `combat` 스트림(`CMB-17`, `health.md` §7).
  - **쓰러진 정착민 표적 제외:** 표적 후보의 `incapacitated = status.incapacitated || 숨김` (`combatStep.ts:426-445`), 접근 대상 `ableColonists` (`combatStep.ts:124-134`) — 잠금 Q3-3 "적군은 다운된 수달을 타깃에서 제외".
  - **징집 → 활동 'combat':** `battleFormation.drafted` (`jobPrimitives.ts:63`).
  - **중상 효과가 전투로:** `injuryEffect.accuracy`·`fireRate` (`combatStep.ts:573-574`), `damageTaken`은 `applyDamage` 안.
  - **적 건강:** 같은 `HealthState`를 `faction: 'enemy'`로 사용, `advanceEnemyBleeding`(`combatStep.ts:669-681`), `shouldVagrantRetreat`, `scaleHealthConfig` 배율(`combatStep.ts:91-103`) — 변동 구역 — 보류.
  - **연막 자동 반사:** 이번 틱 피격 + 행동불능 아님 (`combatStep.ts:640-646`).
  - **이벤트 출구:** `colonistIncapacitated {colonistId, causes}` (`step.ts:128-133`), `colonyDefeated {colonistCount}` (`step.ts:145-151`).

### 건강
- 등급: **A** — 순수·결정적·수치 분리, 테스트가 촘촘하고 명세(`HLT-40`~`53`)와 맞음. 남은 것은 문서 표류·주석·계약만 있는 특성 정도.
- 발견:
  - (중간) **잠금 규칙 미구현:** 뇌진탕 "수면 소진 +40%"(`docs/pocket_rim_overhaul_lock.md:200`). `health.md:114`가 "R4로 미룸"이라 했지만 `docs/spec/autonomy.md`(R4)에 이 항목이 없고 코드에도 없음(`concussion`은 사기 −10만 연결 — `src/sim/mood/mood.ts:65`; `grep concussion src/sim/needs` 결과 0건). 사기 −10·심부 화상 −6·노출 ×2는 구현됨.
  - (낮음) **명세 문서 표류:** `health.md` §3 표(51)·`HLT-41`(65)·`HLT-48`(103-104)·§5(195-196)·§6 `incapacitation.temperature`(223)·`world.md` `WLD-170` 원인 키 `temp`(684)·`WLD-175` 필드 목록(696)이 아직 `hypothermia`·`heatstroke`를 적음. 코드는 R2 `TMP-51`(`realtime.md:66`)대로 이미 지움(`types.ts:59-64`, `saveEnvelope.ts:22-29`). `health.md` 머리말이 realtime.md 우선이라 규칙 충돌은 아님. 같은 종류로 `combat.md:149`의 `thermal → 'burn'`(R1에서 `thermal`로 개명)도 낡음.
  - (낮음) **주석 낡음·흔적:** `health.ts:7-8` "R1 1B: minimal compile stub"(실제로는 구현 완료). R2 필드 삭제 흔적으로 빈 줄·들여쓰기 깨짐 `health.ts:37,188,197`, `types.ts:242`.
  - (낮음) **죽은 config 키:** `enemyScaling.heavyRaider 2.5`(`healthConfig.ts:82-84`)를 아무 데서도 읽지 않음(중장 배율은 `combatConfig.ts:252` `healthScale: 2.5 * …` 리터럴로 따로 있음). 테스트만 읽음(`health.test.ts:140,167-168,644,656`).
  - (낮음) **계약만 있는 특성:** `tough`·`berserker`·`hoursSinceCombatEnded`·`painSuppressed` — 월드는 언제나 `traits = []`, `hoursSinceCombatEnded: null`(`jobPrimitives.ts:64`, `combatStep.ts:504`, `commands.ts:211`). 사기는 `painSuppressed`를 보지 않고 `getPainLevel`을 직접 읽음(`moodWorld.ts:80`). 명세가 "특성을 받는 정착민은 아직 없다(계약만)"라고 인정(`health.md:96,98`).
  - (낮음) **생명 상태 판정이 두 갈래:** 행동 가능 여부는 `evaluateHealth` 래치(같은 틱 반영, `jobPrimitives.ts:80-84`), 의료·휴식 판정은 `lifeById` 직접(`medicine.ts:30`, `step.ts:60`). 같은 틱에 쓰러진 정착민이 3단계 의료 배정에서 1틱 늦게 '다운'으로 잡힘. (해석) 해는 없음.
  - (낮음) **세이브 검사 범위:** `isSavedHealth`는 유한 수·중상 태그·노출 0..1만 봄(`saveEnvelope.ts:31-40`). `hp ∈ [minHp, maxHp]`, `bleedRatePerHour ≥ 0`, `healthById`/`lifeById` 키 = `colonistIds` 는 검사 안 함.
  - 비결정·전역·mutate: 없음 (`Math.random`·`Date`·모듈 `let` grep 0건; 모든 반환은 스프레드 복사).
  - 죽은 코드(옛 5부위): **없음.** `partHp`·`bloodLoss`·`capacities`·`computeArmorByPart`·`hitWeight`·`hypothermia` 등 grep 결과는 주석과 `healthWorld.test.ts:561-562`(R0 세이브 거부용 샘플)뿐.

### 판정: 손봐서 옮김 — 순수 함수·계약·config·테스트를 거의 그대로 복사할 수 있다. 다만 새 엔진의 두 시계 때문에 `advanceHealth`(출혈과 회복을 한 함수에서 배타적으로 처리, `health.ts:113-146`)를 real/colony 두 시스템으로 나눠야 하고, "HP/게임시간" 단위의 환산이 필요하다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 출혈·회복은 매 틱 `hours = 1 / ticksPerGameHour`(=1/375) (`step.ts:71`, `combatStep.ts:672`). 단위가 전부 "HP/게임시간"(`types.ts:84`, `healthConfig.ts:35-38,59-66`). 새 엔진은 시계가 초 단위(`night-machine/src/core/types.ts:14-19`, `sim.ts:201-203`)라 `dt`(초) × (HP/시간 ÷ 초/게임시간) 환산 상수가 config에 필요. 구판은 1게임시간 = 375틱 ÷ 10TPS = 37.5초(1×) (`src/data/worldConfig.ts:43,50`). 그 밖의 주기 가정(25틱·375틱 버킷)은 건강에 없음.
- RNG 스트림: 건강은 난수를 뽑지 않는다(`types.ts:11`, `health.md` §7). 중상 추첨값은 호출자가 `combat` 스트림에서 1회 뽑아 넘김(사격 `CMB-17`, 디버그 피해 `commands.ts:204`). (해석) 새 엔진에서도 피해 입구가 `ctx.rng('combat')`에서 뽑아 넘기면 된다. 전투 코드가 바뀌어도 중상 추첨 순서를 지키고 싶으면 별도 `'injury'` 스트림도 가능 — 기술적 선택.
- 전투 중 콜로니 시계 정지 (해석):
  - **real에 둘 것:** 피해 적용(전투 입구), 출혈 DoT — 새 엔진 코드 주석이 출혈을 real로 명시(`night-machine/src/core/types.ts:7-8`, `src/sim/types.ts:24-25`). 행동불능 진입(`hp ≤ 0` 즉시 다운 → 표적 제외)과 래치 평가, 지혈 결과 적용(`tendWounds`). 적 출혈(변동 구역).
  - **colony에 둘 것:** 자연 회복(깨어 있음 +2/바닥 ≥+1/침대 +4/병원 침대 +5/의무실 +8, 치료 보너스), 중상 완치(HP ≥ 80 — 회복의 결과), 기후 노출 회복 ×0.85, 요양 자동 복귀. 근거: 회복 속도가 수면·침대(휴식 형태 `WLD-174`)에 묶인 "게임시간" 수치이고, 굶주림·수면 같은 느린 축과 같은 성격.
  - 나누는 방법: 출혈 > 0이면 회복 0이라는 배타 규칙(`HLT-45`, `health.ts:122-132`)이라 둘로 쪼개도 겹치지 않는다. 단 colony 쪽 시스템이 출혈 중인 대상을 건너뛰어야(그대로 `advanceHealth`를 두 번 부르면 출혈이 두 번 빠짐). 경계 스냅(`health.ts:134-139`)은 양쪽 모두에, 완치(`health.ts:141-142`)는 colony 쪽에.
  - 결과: 전투 중 지혈된(출혈 0) 다운 정착민은 전투가 끝날 때까지 HP가 오르지 않는다 → 전투 중 기상은 HP ≥ 30이었던 경우(탈진 다운 등)만. 이게 의도인지는 디렉터 결정.
- 명령/이벤트화:
  - GameCommand 후보: `debug.damageColonist {colonistId, amount, damageKind}` (`WLD-172`, `commands.ts:199-220`, 거부 `unknownColonist`). 그 밖에 건강을 직접 바꾸는 플레이어 명령은 없음(의료는 자동, `combatScreen.test.ts:318` "no command exists yet").
  - GameEvent 후보: `colonist.incapacitated {colonistId, causes}`(`step.ts:128-133`), `colony.defeated {colonistCount}`(`step.ts:145-151`), `overworkWarning`(욕구 쪽, `step.ts:343-349`). 현재 기상·중상 획득·지혈 완료 이벤트는 없음(UI가 상태를 읽음).
  - 구판은 패배 뒤에도 코어가 계속 돈다(`events.ts:127-130`, 테스트 `healthWorld.test.ts:381`). 새 엔진에는 `ctx.end()`가 있어 이후 스텝이 멈춘다(`night-machine/src/core/sim.ts:158-162,150`) — 어느 쪽인지 디렉터 결정.
- 저장 형식: `HealthState`는 숫자·문자열·`null`만(`types.ts:78-99`) — JSON-plain 문제 없음. `undefined`·`NaN`·`Infinity` 저장 가능 지점 없음(`?? Infinity`는 비교 전용, `medicine.ts:142`). `HealthEnvironment.bedRatePerHour?`·`healingMultiplier?`는 선택 필드지만 저장 안 하는 입력. 세이브 검증기는 위 '세이브 검사 범위' 보강 필요. 새 엔진은 버전 다르면 거부라 R0 거부 로직(`saveEnvelope.ts:42-59`)은 필요 없음.
- 순수 → 제자리 mutate 주의점:
  - 참조 동일성으로 "안 바뀜"을 판정하는 곳: `advanceHealth`가 같은 객체 반환(`health.ts:119,144`), `applyDamage` 피해 0이면 같은 객체(`health.ts:55`), 월드 `advanced !== health`(`step.ts:91`), `damaged === health`(`commands.ts:213`), `shot.targetHealth !== targetHealth`(`combatStep.ts:516`). 제자리 수정이면 이 최적화가 의미 없어지고, 이를 검사하는 테스트(`health.test.ts:388-392` "returns the same object" 등)는 고쳐야 함.
  - 틱 전 world와 틱 후 world를 비교하는 곳: 무리 근무 경보가 틱 시작 world의 탈진값과 비교(`step.ts:346`). 제자리 수정이면 이전 값을 따로 들고 있어야 함(욕구 카드와 겹침).
  - (해석) 도메인 함수(`applyDamage` 등)는 새 객체를 돌려주는 순수 함수로 그대로 두고, 시스템이 `state.health[id] = …`로 대입하는 방식이 가장 적게 고친다.

### 테스트
- 그대로 쓸 것: `health.test.ts` 전부(69, config 고정은 `R1 contract & config` 1곳 — `health.test.ts:112-142`), 단 "same object" 단언 몇 개는 mutate 방식에 맞춰 고침.
- 고쳐 쓸 것: `healthWorld.test.ts` `WLD-170`·`171`·`172`·`174`(월드 헬퍼 `step`·`run`·`withHealth`에 기대 — 새 엔진 하네스로), 시간 기대값을 `tph`(틱/게임시간)에서 초 환산으로.
- 다시 써야 할 것: `WLD-175`(R0 5부위 세이브 거부 — 새 엔진은 버전 거부라 불필요), 새로 필요: real/colony 분리 테스트(전투 중 출혈은 흐르고 회복은 멈춤).

### 크기·위험: 작음 — 위험: 시계 분리와 시간 단위 환산을 잘못 잡으면 출혈 속도(0→−100까지 구판 약 62초 at 1×)가 통째로 달라진다.

---

## ⑧-B 치료·의료 작업 — 구 저장소 이름: `medicine.ts`(`dispatchCare`, `tend`·`rescue`·`feed` 잡), `bedWorld.ts`(`careNav`·`availableBed`), `autonomy.ts`(`selectBed`·`selectCaregiver`), `trainMedicine`; 명세 `WLD-137`→`WLD-173`, R4-02·R4-04·R4-05
- 범위: 내정 코어 목록 대상 (구조·이송, 치료=응급 지혈, 병원 침대, 의료 우선순위, 의료 급식). 자가 `[지혈]` 명령은 변동 구역.

### 위치
- 파일:
  - `src/sim/world/medicine.ts` (249) — 의료 배정·지혈·구출·급식 잡 진행
  - `src/sim/world/bedWorld.ts` (34) — 대피 구역 안 길찾기망 `careNav`(7-13), 빈 침대 고르기 `availableBed`(15-34)
  - `src/sim/world/autonomy.ts` (31) — `selectBed`(4-8), `selectCaregiver`(10-25)
  - `src/sim/world/skillsWorld.ts` (51) — `trainMedicine`(44-51)
  - `src/sim/world/jobs.ts:25-38` — `assignJobs`가 매 틱 `dispatchCare` 호출
  - `src/sim/world/actions.ts`·`actionMove.ts` — 잡 진행 연결(`arriveTend`·`tendWork`·`arriveRescue`·`advanceFeed`·`tendGoals`·`rescueGoals`·`feedGoals`)
  - `src/sim/world/step.ts:328` — `syncCarriedPatients`
  - `src/sim/world/types/jobs.ts:279-300,404-412` — `TendJob`·`RescueJob`·`FeedJob`; `types/entities.ts:125-142` — `BedCandidate`·`CareCandidate`·`CareTask`
  - `src/sim/world/saveEnvelope.ts:238-245` — `feed` 잡 모양 검사
- 주요 함수: `needsTend`(`medicine.ts:33-37`), `isDownedBleeding`(40-42), `tendWork`(81-98), `arriveRescue`(106-124), `syncCarriedPatients`(127-139), `needsFeed`(141-143), `advanceFeed`(151-179), `dispatchPatient`(181-224), `dispatchCare`(226-249).
- config: `src/data/combatWorldConfig.ts:47` `tendWorkTicks 30`, `src/data/aiConfig.ts:27` `training{selfTend 300, tend 400, rescue 150, feed 100}`, `src/data/needsConfig.ts:37` `feedBelow 50`, `healthConfig.ts:63-64` `medicalBedPerHour 5`·`infirmaryPerHour 8`, 우선순위 기호 1/2/3/0 = ★/○/▽/✕(`autonomy.md:118` R4-08).
- 테스트: `healthWorld.test.ts` `WLD-173`(it 5 — 지혈·자가 지혈 없음·Stabilize Here·순서 ①→③·②→③), `WLD-174`(it 3), `autonomy.test.ts` `⑤ 의료 배정`(it 3, 250-266) + 월드 it 5건(290 급식, 314 요양 복귀, 325 잠든 의사, 338 병원 침대 배정, 449 자가 지혈 XP), `lockerHub.test.ts:517`(R8 레버 작업자 회귀).
- 명세: `docs/spec/world.md:420-427`(`WLD-137`), `:692`(`WLD-173`), `:694`(`WLD-174`), `docs/spec/autonomy.md:19-24`(R4-02), `:59-64`(R4-04), `:76-91`(R4-05 5계층), `:107-114`(R4-07), `docs/pocket_rim_overhaul_lock.md:141-144,165-169,210-214`.

### 의존
- 다른 도메인: 건강(`tendWounds` — `medicine.ts:95`), 길찾기(`findPathToAny` — `medicine.ts:66,200`), 욕구(`getEatPlan`·`takeFoodUnit`·`startMeal`·`eatFood` — `medicine.ts:158,168`), 사기(식사 기억 `recordMoodMemory` — `medicine.ts:174`), 스킬(`trainMedicine` — `medicine.ts:97,123,178`), 방 역할(`functionalRooms` 의무실·침실 — `bedWorld.ts:29`, `step.ts:87`), 예약 키 `patient:<id>`·`bed:<id>`(`medicine.ts:17-23`, `jobPrimitives.ts:137-139`). 요양 정책이 병원 침대 자격을 줌(`needsWorld.ts:280`).
- UI/렌더: 직접 없음. 전투 화면이 쓰러진 동료를 "구조", 다친 동료를 "치료" 대상으로 이름만 표시(`src/ui/combatScreen.ts:303`, 명령 `null`).
- 변동 구역 경계:
  - **대피 안전 구역:** `getEvacuationZone`(`combatGating.ts:99-108`, `shelter.safeZone`) → 의료 길찾기망이 구역 밖 칸을 막음(`bedWorld.ts:7-13`), 진행 중 의료 잡이 구역을 벗어나면 취소(`medicine.ts:228-236`). 환자 칸이 구역 밖이면 의료 자체가 안 됨(`medicine.ts:184`) — 이것이 지금 코드에서 "전투 중 구조 가능 여부"를 정하는 값.
  - **징집:** 징집된 정착민은 의료 담당 후보에서 빠지고(`medicine.ts:192`), 징집된 활동 중 출혈자는 의사 지혈 대상이 아님(`medicine.ts:36`) — 그들은 자가 `[지혈]`로.
  - **자가 `[지혈]`(전투 명령, `combat.md` §11 `CMB-93`~`95` — 지시문이 말한 `orders.md` §11은 대피령 절):** `startSelfTend`(`commandCombat.ts:442-475`) → `combat.selfTendById` → `advanceSelfTend`가 같은 `tendWounds` + `trainMedicine('selfTend')` 호출(`combatStep.ts:885-912`). 지혈 중엔 사격 안 함(`combatStep.ts:563`). (해석) 출혈을 멈추는 메커니즘(`tendWounds`)은 내정, 그것을 부르는 전투 명령 트리거는 경계.
  - **레버 작업자:** 의료 배정이 `operateLever` 잡을 빼앗지 않음(R8 정정, `medicine.ts:194-197`).
  - **사물함 즉시 반납:** 다운·요양·출혈·중상이면 장비를 바로 내려놓음(`lockerWorld.ts:56-61`, `WLD-205`) — 건강 상태를 읽기만.

### 건강
- 등급: **B** — 규칙(R4 의료 순서·5계층·침대 배정 순서)은 명세와 맞고 결정적이지만, 중요한 월드 경로 일부가 테스트로 안 지켜지고, 매 틱 길찾기 비용과 특수 예외 목록이 있다.
- 발견:
  - (중간) **병원 침대 회복 경로 테스트 없음:** `advanceBleeding`의 병원 침대 +5 / 의무실 +8 분기(`step.ts:84-90`)를 검사하는 테스트가 없음(`medicalBedPerHour`·`infirmaryPerHour`는 config 고정 `health.test.ts:131`에만 등장). `advanceHealth`의 `env.bedRatePerHour` 분기(`health.ts:128`)도 단위 테스트 없음.
  - (중간) **대피 구역 테스트가 실제 경로를 거의 못 지킴:** `selectCaregiver`는 `safeRoute`로 거르지만(`autonomy.ts:11`) 실제 배정은 항상 `safeRoute: true`를 넣음(`medicine.ts:213`) — 진짜 거르기는 `careNav`. 단위 테스트 "각 계층에서 안전 구역을 벗어나는 경로를 제외한다"(`autonomy.test.ts:254-260`)는 실제로 생기지 않는 `false`만 검사. 월드 수준은 1건(`autonomy.test.ts:334-336`, 환자가 구역 밖)뿐이고 진행 중 잡 취소(`medicine.ts:228-236`)·구출 목적 침대가 구역 밖인 경우는 테스트 없음.
  - (중간) **매 틱 길찾기 반복:** `dispatchCare`가 10TPS 매 틱, 예약 안 된 대상 환자마다 정착민 전원 길찾기(`medicine.ts:191-216`), `careNav`가 호출마다 맵 크기 `Uint8Array` 새로 만듦(`bedWorld.ts:10`), `getEvacuationZone`도 호출마다 `Set`을 새로 만듦(`combatGating.ts:102`). 의사가 없거나 닿지 못하면 매 틱 반복. 30TPS면 3배. (해석) 정확성 문제는 아니고 비용 위험.
  - (낮음) **특수 예외 목록:** `dispatchPatient`가 빼앗지 않을 잡을 종류로 나열(`feed`·`rescue`·`tend`·`move`·`operateLever` — `medicine.ts:196-197`). R8에서 레버 작업이 매 틱 뒤집히는 버그를 이 목록에 하나 더해 막음(Antigravity 독립 검수를 디렉터 지시로 생략하고 세션 안 검수만 거친 PR #69 구간, `git diff 0c7f38f 77409c6 -- src/sim/world/medicine.ts`). 같은 유형(자기 단계가 다음 틱 같은 사람을 다시 고르는 잡)이 더 있는지는 확인하지 못함.
  - (낮음) **급식이 따로 만든 식사 로직:** `advanceFeed`가 일반 식사(`actionLifeCook.ts:186-247`)와 별도로 `startMeal`+`eatFood`+식사 기억을 직접 호출(`medicine.ts:167-177`) — 1회 1단위, `mealEaten` 이벤트 없음. 지금은 같은 정책 함수를 써서 결과가 같지만 둘이 갈라질 위험.
  - (낮음) **5계층 세부 해석(코드가 정한 것):** ① 깨어 있는 정규 의사 안에서 ★→○ 다음 의학 높은 순→거리 순(`autonomy.ts:14-15`); 잠든 정규 의사가 있으면 응급 외 작업은 보조(▽)로 내려가지 않고 기다림(`autonomy.ts:17` — 명세 "정규 의사 0명일 때"의 문자 그대로 해석); 잠든 ▽ 보조는 4계층 조건 "가용 수달 0명" 계산에서 빠짐(`autonomy.ts:18`); 요양 중인 ✕ 수달은 4·5계층 어디서도 뽑히지 않음(`autonomy.ts:21,24`); 같은 값이면 `colonistIds` 순(안정 정렬). 명세(`autonomy.md:84-89`)가 정하지 않은 부분.
  - (낮음) **지혈 소요가 실력 무관:** 의사 지혈은 매 틱 +1로 30틱 고정(`medicine.ts:88-89`) — 의학 레벨·팔 부상 작업 속도 반영 없음. 명세 `[T 30]`(`world.md:424`)과는 일치. 자가 지혈은 의학 레벨로 45→20틱(`combat.md:507`).
  - (낮음) **급식은 침대 위 환자만:** 침대가 없어 바닥에 쓰러진 굶은 환자는 급식 대상 아님(`medicine.ts:141-143`) — 잠금 Q3-3 문구 "침대에 누운"과 일치, 다만 침대 0개면 아사 다운이 풀리지 않는 구멍(`health.md:281`에 적힌 옛 구멍의 남은 형태).
  - (낮음) **세이브:** `tend`·`rescue` 잡은 모양 검사 없음(`feed`만 — `saveEnvelope.ts:238-245`; `saveValidateCombat.ts:134-160`도 전투 잡만).
  - (낮음) **구급킷:** 사물함에서 만들고(`combatWorldConfig.ts:38-43`) 상단이 팔지만(`caravanConfig.ts:33`) 소비처가 없음 — `world.md:786`이 이미 "결정 필요"로 남김.
  - 비결정·전역·입력 mutate: 없음. `selectBed` 마지막 타이브레이크 `id`(`autonomy.ts:7`), `Object.values(buildingsById)`는 숫자 키 오름차순이라 결정적(`bedWorld.ts:19`). `reservations[...] = id`·`delete selfTendById[id]`는 새로 만든 지역 복사본에만(`medicine.ts:221-222`, `combatStep.ts:889-907`).

### 판정: 손봐서 옮김 — 규칙 판정 순수 함수(`selectCaregiver`·`selectBed`·`needsTend`/`isDownedBleeding`/`needsFeed` 조건·의료 순서 4단)는 거의 그대로 옮길 수 있다. 배정(`dispatchPatient`)·잡 진행(`tendWork`·`arriveRescue`·`advanceFeed`)·운반 동기화는 구판 잡·예약·길찾기·`careNav` 형태에 묶여 있어 새 작업/이동 시스템에 맞춰 다시 짜야 한다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: `tendWorkTicks 30`(=3초 at 10TPS, `combatWorldConfig.ts:47`), 자가 지혈 `maxTicks 45`/`minTicks 20`(=4.5/2.0초 — 잠금 Q5-3은 초로 적음, `combatConfig.ts:327`, `overhaul_lock.md:206`), 급식 진행 `eatTicksPerUnit` 틱(`medicine.ts:166`), 매 틱 +1 진행(`medicine.ts:88`). 모두 초 단위 config로.
- RNG: 없음(배정은 결정적 정렬).
- 전투 중 콜로니 시계 정지 (해석): 구판은 습격 중에도 의료가 돈다(대피 구역 안으로만 — `medicine.ts:228-236`). 새 엔진에서 의사 지혈·구출을 real로 둘지 colony로 둘지는 "전투 중 쓰러진 정착민을 구할 수 있는가"를 바꾸는 설계 문제 → 디렉터 결정. 급식(`feed`)은 배고픔(colony)에 묶여 colony가 자연스러움. 의학 경험치는 행동을 따라감. 병원 침대 회복은 ⑧-A의 회복과 같이 colony.
- 명령/이벤트화: 플레이어 진입점은 직접 없음(자동). 영향을 주는 입력은 다른 카드 소관 — 작업 우선순위 `doctor` 열, 활동 정책 `convalesce`, `startSelfTend`(변동 구역). 이벤트는 현재 없음(지혈·구출·급식 완료 이벤트 없음).
- 저장 형식: 잡 상태는 숫자·문자열이라 JSON-plain. 주의: `syncCarriedPatients`가 운반자와 환자의 위치에 **같은 객체 참조**를 넣음(`medicine.ts:136`) — 제자리 수정 엔진에서 한쪽을 고치면 다른 쪽도 바뀌고, 저장/불러오기 뒤에는 참조가 끊김. 새로 짤 때 값 복사로. `careNav`의 `Uint8Array`·`getEvacuationZone`의 `Set`은 파생값이라 상태에 넣지 말 것(새 엔진 `canonicalJson`이 typed array를 거부).
- 순수 → 제자리 mutate 주의점: `dispatchCare`는 첫 루프에서 잡을 취소한 뒤 같은 틱 안에서 다시 배정(`medicine.ts:229-247`) — 순서 의존이 있으니 같은 순서 유지. 예약 해제는 `cancelJob`이 `patient:`·`bed:` 키를 함께 푸는 데 기댐(`jobPrimitives.ts:137-139`).

### 테스트
- 그대로 쓸 것: `autonomy.test.ts` `⑤ 의료 배정`의 `selectCaregiver` 테스트 2개(250-253, 261-266) — 순수 함수라 바로 이식(단 `safeRoute` 테스트 254-260은 실제 경로를 안 지키므로 고쳐 씀).
- 고쳐 쓸 것: `healthWorld.test.ts` `WLD-173`(5)·`WLD-174` 침대 회복(3), `autonomy.test.ts:290`(급식→기상), `:325`(잠든 의사 기상), `:338`(병원 침대 배정) — 새 하네스로.
- 다시 써야 할 것/새로: 병원 침대 +5·의무실 +8 월드 회복, 대피 구역 진행 중 잡 취소·구출 침대가 구역 밖, 순서 ③급식 vs ④지혈, 전투 중 시계 분리 결정에 따른 의료 동작.

### 크기·위험: 중간 — 위험: 의료 배정은 잡·예약·길찾기·대피 구역·징집과 얽혀 있어, 새 작업 시스템이 정해지기 전에 옮기면 두 번 짜게 된다.

---

## 내정 → 전투 최소 인터페이스 (두 카드 공통; 지금 코드가 실제로 쓰는 경계를 일반화한 것, 설계 제안 아님)
- **피해 입구 하나:** `applyHit(colonistId, { amount, kind: 'physical' | 'thermal', armor: { body, helmet }, injuryRoll })` — 전투가 피해량·방어도·추첨값을 정하고, 건강이 HP·출혈·중상을 정함(현재 `fsm.ts:140-152`, `commands.ts:207-213`).
- **쓰러짐 질의:** `isColonistDown(id): boolean`(래치 + 같은 틱 `hp ≤ 0` 반영 — 현재 `isColonistAble` 반대값, `jobPrimitives.ts:80-84`) — 표적 제외·행동 제외에 씀.
- **중상 효과 질의:** `injuryEffect(id) → { accuracy, fireRate, moveSpeed, damageTaken }`(`HLT-51`, `jobPrimitives.ts:75-77`).
- **출혈 멈춤 하나:** `stopBleeding(id, medicineLevel)`(= `tendWounds`) — 의사 지혈과 전투 자가 지혈이 같이 씀(`medicine.ts:95`, `combatStep.ts:904`). 전투 쪽은 "누가 언제"만 정함.
- **전투 쪽에서 받아야 하는 값:** `isCombatActive()`(새 엔진 `state.combat`), `isDrafted(id)`(의료 담당 후보 제외·의사 지혈 대상 제외·활동 'combat'), `careZone(): 타일 집합 | null`(의료 길찾기·환자·목적 침대 제한 — 현재 `getEvacuationZone`), `isSelfTending(id)`(사격 중단 — 전투 내부).
- **내정이 내보내는 이벤트:** `colonist.incapacitated { colonistId, causes }`, `colony.defeated { colonistCount }`(또는 런 종료 — 결정 필요).
- **부상자 판정(사물함 즉시 반납 등):** `isWounded(id)` = 다운 ∨ 요양 ∨ 출혈 > 0 ∨ 중상(`lockerWorld.ts:56-61`의 조건을 그대로 일반화).

## 디렉터 결정 필요
1. **두 시계 배치:** 출혈은 새 엔진 주석상 real(`night-machine/src/core/types.ts:7-8`). 자연 회복·중상 완치·병원 침대 회복은 전투 중 멈추는 colony로 둘지(그러면 전투 중엔 지혈만 되고 HP는 안 오름)?
2. **전투 중 의료 작업:** 의사의 응급 지혈·구출·급식이 전투 중에도 돌아야 하는지(구판은 대피 구역 안에서 돎). 쓰러진 출혈 환자를 전투 중 구할 수 있는지가 이것으로 정해짐.
3. **시간 환산:** "HP/게임시간" 수치(출혈 상한 60/h, 회복 2·4·5·8/h)를 실제 몇 초 기준으로 옮길지. 구판은 1게임시간 = 37.5초(1×)라 출혈 상한이면 0→−100까지 약 62초.
4. **전원 행동불능:** 구판은 이벤트 + 앱 일시정지·배너, 코어는 계속 돎. 새 엔진의 `end('lose')`(스텝 정지)로 볼지.
5. **뇌진탕 "수면 소진 +40%"**(잠금 Q5-2): 구판에서 R4로 미뤘다가 빠짐. 새 게임에 가져갈지.
6. **구급킷 소비 규칙:** 구판에 소비처 없음(`world.md:786`에 이미 결정 필요로 남음).
7. **`tough`·`berserker` 특성:** 계약만 있고 받는 정착민 없음. 새 게임에 둘지.
8. (변동 구역 — 보류, 기록만) 적 인간 건강(`faction: 'enemy'` 즉사·중장 배율·부랑 퇴각)을 건강 모듈에 계속 둘지는 전투 재설계 뒤.

## 조사하지 못한 것
- 전체 `npm test`는 돌리지 않음(지시대로). `autonomy.test.ts`·`lockerHub.test.ts`·`realtime.test.ts`는 실행하지 않고 읽기만 함.
- `dispatchCare` 실제 비용(틱당 ms)은 측정하지 않음 — 위험은 코드 읽기로만 판단.
- 의료 배정이 `operateLever` 말고도 "다음 틱 같은 사람을 다시 고르는" 잡(예: `gearReturn`)과 서로 뒤집히는지 확인하지 못함.
- `src/ui/hub/ColonistsPanel.tsx`·`src/ui/sheets/TargetSheet.tsx`의 건강 표시 세부는 읽지 않음(존재만 확인).
- 구글 드라이브 설계 문서·평가 보고서는 이 임무 범위가 아니어서 보지 않음.
- `src/sim/__bench__/act1Batch.ts`·`sim15d.ts`의 행동불능 측정 경로는 grep 수준만 확인.
