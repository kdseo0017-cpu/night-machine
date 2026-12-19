# S6 — ⑦ 작업표 7열·기술(스킬) / ⑨ 연구 / (추가함) 작업 배정·예약

기준: pocket-rim main `77409c6`, night-machine main `e34500b`(엔진 규약만 근거). 읽기 전용 분석. 실행한 검증은 `npx vitest run src/sim/research/research.test.ts`(28/28 통과) 1회와, 스크래치패드 탐침 테스트 1개(``evidence/repro_lever_hunger.md``, 저장소 밖, 저장소 파일 변경 없음)뿐이다.

## 요약 (5줄)
1. **⑦ 작업표·기술 — B / 손봐서 옮김:** 순수 도메인 `src/sim/ai`(627줄)는 깨끗하다(난수 주입·config 주입·불변). 다만 죽은 코드(`addWorkedSkill`·`getJobSkill`), 낡은 계약 주석, 스킬→작업열 대응표 하드코딩(`create.ts:216`), AI-23 `unload` 보호 누락(명세 어긋남)이 있다.
2. **⑨ 연구 — A(메커니즘) / 메커니즘은 그대로 옮김, 노드 표는 변동 구역 — 보류:** `src/sim/research`(362줄)는 작고 순수하며 상태가 JSON-plain이다. 그러나 **12노드 중 9개가 변동 구역 콘텐츠(배전반·발전기·방벽·레이더·무장·중계기 등)를 해금**한다. 내정만 해금하는 노드는 `electricCooking`·`climateControl`·`componentCrafting` 3개뿐이다.
3. **작업 배정·예약 — C / 다시 씀:** `jobCandidates.ts` 1,081줄이 import 문 17개, 서로 다른 모듈 15개(sim 도메인 5개 + world 모듈 9개 + 타입), config 7개 구역, WorldState 최상위 필드 15개를 직접 읽는다. 이 계층이 **내정 11개 시스템**(건설·채집, 전력 정비, 물류, 농사, 조리, 연구, 제작, 의료, 욕구, 이동 명령, 전투 행동)을 Job 유니언 22종 하나로 묶는다. world 쪽 비테스트 파일 29개가 이 계층을 import한다.
4. **가장 큰 위험(검증됨):** 배고픈 비징집 정착민이 배전반 레버 담당으로 뽑히면 **레버 작업과 식사가 매 틱 서로를 취소**한다. 400틱 동안 레버가 당겨지지 않았고, 허기는 10→5.3으로 떨어졌으며, 바닥에 식사가 37개 쌓였다(탐침 결과). 대조군(배부름)은 42틱 만에 전환됐다. 원인은 `jobNeeds.ts:113-245`가 `operateLever`를 선점 대상에서 빼지 않은 것이다.
5. **새 엔진 이식의 핵심 결정:** 내정 작업(건설·운반·조리·농사)이 real 시계인지 colony 시계(전투 중 정지)인지. 구판은 비징집 정착민이 습격 중에도 일했다. 작업량 단위 전체(`workTicks`, `workDone += speed`/틱, `baseTilesPerTick`)가 10TPS 틱을 전제한다.

---

## ⑦ 작업표 7열 · 기술(스킬) — 구 저장소 이름: `WorkTypeId`·`workPrioritiesById`·`setWorkPriority`·`SkillId`·`SkillTalent`·`skillXpById`·`gainSkillXp`·`generateColonistProfile`·`preemptBench`·`selectCaregiver`·`R4-05`·`AI-30~33`
- 범위: 내정 코어 목록 대상 (`shooting` 스킬은 값만 변동 구역 경계)

### 위치
- 파일:
  - `src/sim/ai/ai.ts` (246) — 욕구 계층 판정 `getNeedLayers`, 소프트 선점 보호, 스킬 상한·XP, 정착민 생성, `recentlyWorked`
  - `src/sim/ai/types.ts` (379) — 계약: `SkillId`·`SKILL_IDS`(7), `SkillTalent`(3), `NeedLayerId`, `AiConfig`, `AiApi`, `ActivityPolicy`
  - `src/sim/ai/index.ts` (2) — 재수출
  - `src/data/aiConfig.ts` (121) — 스킬·재능·XP 표·생성 가중치·활동 시간·훈련 XP
  - `src/data/workConfig.ts` (49) — 7열 순서, 우선순위 범위 0..3, 13칸 속도표, 운반량, 작업→스킬 대응
  - `src/sim/world/skillsWorld.ts` (51) — `trainSkill`·`trainMedicine` (월드 스킬 표 쓰기)
  - `src/sim/world/aiWorld.ts` (105) — 일과 슬롯 `getColonistScheduleSlot`, 작업→열 `getJobWorkType`, 작업→스킬 `getJobSkill`
  - `src/sim/world/autonomy.ts` (31) — `selectBed`, `selectCaregiver`(의료 5계층), `preemptBench`(작업대 양보)
  - 연결: `src/sim/world/create.ts:207-226`(`spawnColonist` 초기 우선순위 자동 세팅), `src/sim/world/commandOps.ts:158-195`(`setWorkPriority`), `src/sim/world/speeds.ts:35-49`(`getWorkSpeedWithModifiers` 13칸 표), `src/sim/world/types/entities.ts:31-47,124-148`(`WorkTypeId`·`WorkPriority`·`CareCandidate`·`BenchContest`)
- 주요 함수·타입: `getNeedLayers` (`src/sim/ai/ai.ts:32`), `isSoftPreemptProtected` (`ai.ts:60`), `gainSkillXp` (`ai.ts:92`), `getWorkTickXp` (`ai.ts:87`), `generateColonistProfile` (`ai.ts:123`), `recentlyWorked` (`ai.ts:243`), `trainSkill` (`skillsWorld.ts:10`), `getColonistScheduleSlot` (`aiWorld.ts:9`), `getJobWorkType` (`aiWorld.ts:26`), `selectCaregiver` (`autonomy.ts:10`), `preemptBench` (`autonomy.ts:27`), `applyWorkPriorityCommand` (`commandOps.ts:158`)
- config: `src/data/aiConfig.ts:26`(activity: wakeHour 6·freeStartHour 19·normalSleepHours 8·normalWorkHours 12·overworkSleepHours 4·warnAt 0.5·stopAt 0.85), `:27`(training: recentHours 1·shootingDensity 6·selfTend 300·tend 400·rescue 150·feed 100), `:36-45`(skill: maxLevel 12, xpToNext×0.68, baseXpPerHour 100, talents ×1/6·×2/9·×4/12), `:46-120`(generation). `src/data/workConfig.ts:22`(protectProgressAt 0.5), `:23-31`(workTypeOrder 7열), `:32-33`(defaultPriority 3, priorityRange 0..3), `:34`(skillSpeedByLevel 13칸), `:36`(carryCapacity 75), `:37-48`(작업→열·스킬)
- 테스트: `src/sim/ai/ai.test.ts` (33 it — config 스펙, AI-20, AI-23, XP, 생성 오라클), `src/sim/world/aiWorld.test.ts` (22 it), `src/sim/world/autonomy.test.ts` (34 it, 이 카드 관련 약 12 — ③ 작업대 양보 7, ⑤ 의료 배정 3, 수치 고정 2), `src/sim/world/commands.test.ts`(`setWorkPriority` 24회 언급)
- 명세: `docs/spec/autonomy.md` R4-05 §6-1·6-2(SSOT), R4-07, R4-08(해석: 0.68배, ✕=0 / ★○▽=1/2/3, 평시 8/12/4h), `docs/pocket_rim_overhaul_lock.md` Q6. `docs/spec/ai.md`는 **살아 있는 부분**이 AI-20~25(계층 판정 골격), AI-30~33(재능·XP·생성)이다. **폐기된 부분**은 §4-1 일과표 4프리셋(AI-01~05, R4-01 삭제), AI-11 `setSchedulePreset`, `emergencyWork`(§4-9), AI-34 감쇠(R0 삭제), 오락 슬롯 `recreationRest`(R4-01 삭제)다.

### 의존
- 다른 도메인:
  - `getNeedLayers` → `../needs` `wantsToEat` (`ai.ts:36-39`) — 욕구 도메인 결합
  - `generateColonistProfile` → `../rng` `nextFloat/nextInt/nextChance/nextWeighted` (`ai.ts:2,127-146`)
  - 스킬 → 작업 속도: `getWorkSpeedWithModifiers(skills[skill], …)` (`actionWorkLabor.ts:47-54,138-145,227-234,316-323,361-367`)
  - 스킬 → 사기: `recentlyWorked`를 `moodWorld.ts:29`가 읽는다(재능 ★+4/✨+8, R4-03)
  - 우선순위 → 의료 배정: `medicine.ts:214`가 `workPrioritiesById[id].doctor`를 읽는다
  - 작업대 양보 → `jobCandidates.ts:753-792 assignOne`이 `preemptBench`를 호출한다
- UI/렌더: `src/ui/colonyHub.ts:121,137`(작업표 기본값 `defaultPriority`), 허브 작업 그리드
- 변동 구역 경계:
  - 전투 → 스킬 XP 쓰기: `combatStep.ts:581-583`(사격 XP = baseXpPerHour × shootingDensity × weapon.cycleTicks ÷ tph → `trainSkill(…,'shooting',…, xp)`), `combatStep.ts:906`(`trainMedicine(selfTend)` — `[지혈]`)
  - 전투가 읽는 값: `skillsById[id].shooting` (`combatStep.ts:572`)
  - 제작 열(`crafting`)의 유일한 작업은 `lockerCraft`(전투 사물함)다(`aiWorld.ts:55-56`, `jobCandidates.ts:654-721`). **제작 열은 100% 변동 구역 콘텐츠에 의존한다.**
  - 의료 계층의 '비징집'은 `isDrafted`(`medicine.ts:192`)로 판정한다.

### 건강
- 등급: **B** — 순수 도메인은 규약을 잘 지키고 테스트(오라클 비교 포함)가 촘촘하다. 대신 죽은 코드, 낡은 계약 주석, world 쪽 하드코딩 대응표, 명세 1건 어긋남이 있다.
- 발견:
  - (중간) **명세 어긋남 AI-23:** 명세 `docs/spec/ai.md:140`은 `unload`의 `toSlot` 단계를 소프트 선점에서 보호한다. 그런데 `ai.ts:60-74`에는 `unload` 분기가 없다. R0(`b8bf219`)가 unload 작업과 함께 이 분기를 지웠고, R3가 `UnloadJob`을 복원할 때(`types/jobs.ts:89-105` "restores pre-R0 WLD-105") 보호는 되살리지 않았다. 그래서 하역하며 들고 가던 짐이 일반 식사 선점에 바닥으로 떨어진다(`cancelJob`의 carry 드롭, `jobPrimitives.ts:162-165`).
  - (중간) **하드코딩 대응표:** `create.ts:216-219`에 스킬→작업열 `columns` 표가 박혀 있다(`shooting → construction` 포함). `create.ts:224-226`에는 초기 우선순위 리터럴 2/1이 있다. R4-05 "주력 ★ · 보조+운반 ○ · 전투원 운반/건설 보조"를 코드로 구현한 것이다. 이 대응은 `workConfig`(`:37-48`, 작업→스킬)와 `aiWorld.ts:26-105`(작업→열·스킬)에 이어 **세 번째 사본**이다.
  - (중간) **작업열·스킬 ID 하드코딩:** `'crafting'`(`jobCandidates.ts:663,774`, `aiWorld.ts:56,91`, `actionLocker.ts:312`), `'doctor'`(`aiWorld.ts:53`), `'medicine'`(`aiWorld.ts:89`, `skillsWorld.ts:50`). `WorkConfig`에는 `crafting`·`doctor` 항목이 없다(`types/config.ts:131-161`). ARCH-18 위반이다.
  - (낮음) 우선순위 코드 1/2/3/0이 리터럴로 흩어져 있다: `autonomy.ts:12,18,21,28`, `saveEnvelope.ts:229`(`[0,1,2,3]`). (해석) 밸런스 수치는 아니고 열거 코드이지만, ★○▽ 이름 상수가 없다.
  - (낮음) **죽은 코드:** `addWorkedSkill`(`ai.ts:115-120`, R4에서 `workedSkillsById`가 `Record<SkillId, tick>`으로 바뀐 뒤 테스트만 호출), `getJobSkill`(`aiWorld.ts:69`, 프로덕션 호출 0 — WorldApi 타입과 테스트만), `SCHEDULE_SLOTS`(`ai/types.ts:32`, 사용 0)
  - (낮음) **죽은 플래그:** `CareCandidate.safeRoute/active/drafted`. 배정기가 항상 `true/true/false`를 넘긴다(`medicine.ts:213`). 실제 대피령 적용은 `careNav`가 통행 칸을 안전 구역으로 잘라서 한다(`bedWorld.ts:7-13`). 따라서 `autonomy.ts:11` 필터와 그 테스트(`autonomy.test.ts:254-260`)는 실제 경로를 지키지 못한다.
  - (낮음) **낡은 계약 주석:** `ai/types.ts:311`(criticalSleep = rest 0이라 적혀 있으나 코드 `ai.ts:47`에는 무리 정책의 탈진 분기가 있다), `ai/types.ts:320-323`(보호 규칙이 서로 모순되고 cook·repair·haul이 빠졌다), `ai/types.ts:329`(상한 버퍼 16,000/27,000/68,000 — 실제는 ×0.68인 10,880/18,360/46,240), `types/config.ts:136-138`("1..4"·"0..4" — 실제 0..3), 테스트 라벨 `aiWorld.test.ts:87`("nightShift"), `aiWorld.test.ts:349`(제목은 "clears"인데 실제로는 유지를 검사)
  - (낮음) `AiConfig.activity`·`training`(`ai/types.ts:224-225`)에 [F]/[T] 근거 주석이 없다. `aiConfig.ts:22` 머리말에도 R4 값 출처가 없다.
  - (낮음) (해석) 의료 계층 4단계에서 `치료 ✕` 요양자를 뺀다(`autonomy.ts:21`, `c.priority !== 0`). R4-05 §6-2 4단계 본문에는 이 제한이 없다.
  - (낮음) (해석) 원석형(prodigy) 초기 자동 세팅의 '주력'은 생성 때의 주력 스킬이 아니라 레벨 최고 스킬이다(`create.ts:221-222`). 원석형은 주력이 1~2레벨이라 다른 스킬과 동률·역전이 가능하다.
  - mutate·비결정·전역: 없음. `addWorkedSkill`의 `sort`는 복사본에 한다(`ai.ts:117-118`). 생성의 `splice`도 지역 복사본이다(`ai.ts:190-194`).
  - 세이브: `workedSkillsById`·`workPrioritiesById`는 검증한다(`saveEnvelope.ts:223-232`). `skillsById`(0..12 범위)·`skillTalentsById`·`skillXpById`·`profileById`는 **검증하지 않는다**(ARCH-13 공백, 중간).

### 판정: **손봐서 옮김** — 스킬·재능·XP·생성 규칙과 순수 함수는 그대로 쓸 수 있다. 바꿀 것은 RNG API(구 `RngState` 반환형 → `ctx.rng` mutate형), 일과 슬롯의 시계 출처, 대응표의 config화, world 접착부의 제자리 mutate 전환이다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱:
  - XP: 작업 틱당 `baseXpPerHour / ticksPerGameHour`(`ai.ts:87-89`)를 '게임 시간당 XP × dt(게임시간 환산)'로 바꾼다.
  - 최근 작업 창: `recentHours × tph`(`ai.ts:245`), `workedSkillsById`의 값은 틱 번호다(`skillsWorld.ts:33`). 시계 시각으로 바꾼다.
  - 일과 슬롯: `getGameTime(world.tick).hour`(`aiWorld.ts:14`).
  - 사격 XP의 `cycleTicks / tph`(`combatStep.ts:581-582`)는 변동 구역 경계다.
- RNG 스트림: 시작 정착민은 `mapGen`, 합류자는 `storyteller`를 쓴다(ai.md §7). (해석) 새 엔진에서는 `ctx.rng('crew')` 하나로 통일하자고 제안한다. 엔진 예시 이름에 "crew"가 있다(`night-machine/src/core/types.ts:56`). 구 `nextWeighted`는 인덱스를 돌려주지만 새 `rng.weighted(items, w)`는 항목을 돌려준다(`night-machine/src/core/rng.ts:53`). 추첨 순서는 그대로 옮길 수 있으나 결과값은 달라진다.
- 전투 중 콜로니 시계 정지 (해석):
  - real: 욕구 선점의 '작업 취소/시작' 판정. 정착민은 전투 중에도 움직인다.
  - colony: XP 적립. 단, 그 작업의 진척이 colony 시계면 함께 멈춘다.
  - 일과 슬롯의 '시각'은 colony 시계 시각이 자연스럽다. 다만 어둠(real?)과 출처가 갈리면 문제가 된다. → 디렉터 결정 필요
- 명령/이벤트화:
  - `setWorkPriority{colonistId, workType, priority}` → GameCommand. 거부 사유는 `unknownColonist → invalidWorkType → invalidPriority`이고, 우선순위 0이면 그 열의 현재 작업을 즉시 취소한다(`commandOps.ts:158-195`).
  - (해석) 일괄 열 토글은 없다. UI가 7열 × 정착민 수만큼 명령을 보낸다.
  - 이벤트 후보: 스킬 레벨업(현재 없음 — ai.md §1 "제외"), `commandRejected` → `command.rejected`
- 저장 형식: `profileById` 값의 `null`, `workedSkillsById`의 부분 Record는 JSON-plain이다. `undefined` 저장 지점은 없다. 검증기는 스킬 4표를 추가로 검사해야 한다.
- 순수 함수 → 제자리 mutate: `trainSkill`은 매번 `skillsById`·`skillXpById`·`workedSkillsById` 3표를 복사해 새로 만든다(`skillsWorld.ts:35-40`). 작업 틱마다 호출되므로 mutate 시스템에서는 해당 정착민 칸만 고치면 된다. `gainSkillXp`는 순수로 두고 world 쪽에서 대입하는 것을 권한다.

### 테스트
- 그대로 쓸 것: `ai.test.ts` `AI-20 getNeedLayers`(:217), `AI-23 isSoftPreemptProtected`(:321, unload 결정 후 보강), `AI-30/33 caps and work XP`(:361), `AI-33 gainSkillXp`(:380), `autonomy.test.ts` `⑤ 의료 배정`(:243, safeRoute 케이스는 정리)
- 고쳐 쓸 것:
  - `ai.test.ts` `aiConfig spec`(:84) — config 위치만 `src/config`로 바꾼다
  - `AI-31/32 generateColonistProfile`(:559) — 오라클이 구 `createRng`/`RngState`를 쓴다. 새 `Rng`용 오라클로 바꾸고 고정값도 다시 뽑는다.
  - `autonomy.test.ts` `R4 명세 수치와 해금`(:19) — 여러 도메인 수치가 섞여 있어 카드별로 나눈다
- 다시 써야 할 것:
  - `aiWorld.test.ts` 전부 — `createWorld`/`stepWorld`/`testHelpers` 픽스처와 10TPS 틱 수에 의존한다
  - `autonomy.test.ts` `③ 작업대 양보`(:100-232) — 월드 시나리오다
  - `commands.test.ts`의 `setWorkPriority` 부분 — 명령 핸들러 형식이 바뀐다
- 버릴 것: `ai.test.ts` `AI-33 addWorkedSkill`(:418), `aiWorld.test.ts` `AI-34 deleted`(:349) 중 감쇠 잔재

### 크기·위험: **중간** — 순수부는 작지만 world 접착부(XP 호출 7곳, 초기 우선순위, 의료·작업대 선점)가 여러 파일에 흩어져 있다. 위험: 스킬↔작업열 대응이 3곳에 중복돼 있어 이식 때 한 곳만 고치면 어긋난다.

### 내정 → 전투 최소 인터페이스
- 전투 → 내정: `awardSkillXp(pawnId, skill, baseXp)` — 재능 배율과 '최근 작업' 기록은 내정이 한다(현재 `trainSkill`의 `baseXp` 인자)
- 내정 → 전투(읽기): `skillLevel(pawnId, skill)`, `isRecentlyWorked(pawnId, skill)`(사기 재능 판정에 전투 중 사격 포함 — `moodWorld.ts:29`)
- 전투 → 내정: `isPawnDrafted(pawnId)` — 의료 계층의 '정규 의사' 판정과 작업 배정 제외

### 디렉터 결정 필요
- 제작 열(`crafting`)의 내정 작업이 지금은 전투 사물함 제작뿐이다. 새 게임에서 제작 열을 무엇이 채우는가.
- AI-23 하역(`unload` `toSlot`)의 소프트 선점 보호를 되살릴지(명세 ai.md:140과 코드가 다름).
- 원석형 초기 ★ 열 = 생성 주력 스킬인지, 레벨 최고 스킬인지.

---

## ⑨ 연구 — 구 저장소 이름: `ResearchState`·`RESEARCH_NODE_IDS`·`researchConfig`·`setActiveResearch`·`researchWork`·`researchBench`·`R4-06`·`RES-xx`
- 범위: 내정 코어 목록 대상 (노드 내용 중 일부가 변동 구역 경계)

### 위치
- 파일:
  - `src/sim/research/research.ts` (119) — 순수: 상태·노드 상태·선택 검증·완료·해금 판정·속도식·진척
  - `src/sim/research/types.ts` (241) — 12노드 ID, 그룹, 상태, 거부 사유, 계약 `ResearchApi`
  - `src/sim/research/index.ts` (2)
  - `src/data/researchConfig.ts` (120) — 노드 비용·선행·잠금·표시용 키, 속도(12.5 RP/h, 연구실 ×1.25), 연구대 종류, 세션 2h
  - `src/sim/world/researchWorld.ts` (25) — 연구대 조건(전용 연구실 여부) 판정
  - 연결: `src/sim/world/actionWorkLabor.ts:295-353`(`researchWork` 작업 틱), `src/sim/world/jobCandidates.ts:602-651`(`researchCandidates`), `src/sim/world/commandOps.ts:198-`(`setActiveResearch`·`debugCompleteResearch`), `src/sim/world/realtime.ts:191-200`(`domesticMultiplier` — 사기·어둠·노출 배율)
- 주요 함수: `getResearchRatePerHour` (`research.ts:83-89`), `addResearchProgress` (`research.ts:92-104`), `isBuildingUnlocked` (`research.ts:78-80`), `getResearchSelectRejection` (`research.ts:46-57`), `getResearchBenchConditions` (`researchWorld.ts:14-24`), `researchWork` (`actionWorkLabor.ts:295`)
- config:
  - `src/data/researchConfig.ts:13-111` 노드
    - `electricCooking` 60, `woodFiredPower` 70, `climateControl` 40, `componentCrafting` 100
    - `solarPower` 150 (선행 wood), `windPower` 150 (`milestoneLocked: true`, :58)
    - `baseDefense` 140, `warningRadar` 120 (선행 wood), `t2LightArms` 180, `t2BasicArmor` 160, `medicineRefining` 180
    - `oldWorldRelay` 225 (선행 radar+component)
  - `:112-115` speed, `:116` benchKinds, `:117-119` sessionHours 2
  - 해금 원천은 `src/data/buildConfig.ts`의 `requiredResearch`다(RES-04 단일 원천)
  - 연구대 전력: `buildConfig.buildings.researchBench.powerDelta = -20`(`autonomy.test.ts:52`가 고정)
- 테스트: `src/sim/research/research.test.ts` (28 it, 통과 확인), `src/sim/world/researchWorld.test.ts` (4 it), `src/sim/world/jobs.test.ts` `WLD-114 research jobs`(:470, 11 it), `autonomy.test.ts:41-56,285`
- 명세: **`docs/spec/autonomy.md` R4-06 §10-3이 SSOT**(12노드·속도식·연구실 +25%), R4-07(연구대는 대기 중에도 20 소비, 무전력이면 연구 안 함), R4-08(중계기 225 RP). `docs/spec/research.md` §4-1(RES-01~05)·RES-20(불결·어둠·온도 배율)은 **개편 전 내용으로 낡았다**(basicCrafting·80 RP 공조 등). RES-10~14·RES-24·RES-25는 지금도 유효하다.

### 의존
- 다른 도메인:
  - 연구 진척 = 작업 속도(스킬 13칸 × 부상 × 영양) × `domesticMultiplier`(사기 × **어둠** × 기후 노출) (`actionWorkLabor.ts:316-323`, `realtime.ts:191-200`)
  - 전용 연구실 = `functionalRooms[roomId].role === 'lab'`(`researchWorld.ts:23`, 파생 캐시)
  - 전력 = 연구대 `readPowerSlots(...).powered`(`actionWorkLabor.ts:305-306`, `jobCandidates.ts:618-619`)
  - 해금 가드 = `isBuildingUnlocked`(명령 앞단 `WLD-115`, UI 카탈로그 `RES-32`)
  - 스킬 XP = `trainSkill(research)`(`actionWorkLabor.ts:327`)
- UI/렌더: `src/ui/hub/ResearchPanel.tsx:32-35`(`upcomingUnlockKeys`·주차 꼬리표), `src/ui/types/researchMood.ts:46-47`
- 변동 구역 경계 — **변동 구역 콘텐츠를 해금하는 노드 목록**(내용 판단 안 함):
  - `woodFiredPower` → `powerPanel`(배전반, `buildConfig.ts:250`), `woodGenerator`(발전기, `:268`), `battery`(`:296`)
  - `solarPower` → `solarPanel`(`:282`) — (해석) '발전기 설계'에 포함된다고 보면 해당
  - `windPower` → 표시 키 `windTurbine`(발전기, 마일스톤 잠금)
  - `baseDefense` → `barricade`(`:164`), `rampartSteel`(`:183`), `gateSteel`(`:201`) + 표시 키 `barbedWire`·`reinforcedBarricade` (방벽)
  - `warningRadar` → `alarmRadar`(`:424`) (습격·경보)
  - `t2LightArms`·`t2BasicArmor` → 표시 키만(무장)
  - `medicineRefining` → 표시 키 `medicine`·`hemostaticPack`·`sterileTile` — R4-06은 "사물함 허브 정제"(사물함 = 변동 구역)
  - `oldWorldRelay` → `oldWorldRelay` 건물(`:440`, 1막 종료·3파 습격 트리거 R7)
  - 내정만: `electricCooking`(`electricStove`, `:329`), `climateControl`(`hvac` `:314`, `freezerRack` `:224`), `componentCrafting`(표시 키 `partsMachining`)
- 그 밖의 경계 값: 연구대 `powered`(전투 전력 모드가 전력망 수요를 바꾼다 — `power/balance.ts:227,247-253`), 어둠 배율 `darknessMultiplier(hour, roomLights[room].powered, 'domestic', …)`(`realtime.ts:197`)

### 건강
- 등급: **A (메커니즘)** — 순수 함수, 입력 불변("변화 없으면 같은 객체"), config 주입, 난수 없음, 오라클 수준의 상태·거부 순서 테스트가 있다. 코드는 SSOT(R4-06)와 맞는다. 감점 요인은 아래 문서·검증기 문제다.
- 발견:
  - (중간) **명세 문서 낡음:** `docs/spec/research.md` RES-01~05 표와 RES-20 공식이 R4 이전 그대로다. R4 규칙은 `autonomy.md` R4-06에만 있다. 새 게임 명세를 쓸 때 혼동 위험이 있다.
  - (낮음) (해석) `windPower`: R4-06은 "1막 전력 3축으로 유지"라고 적었는데, 코드는 `milestoneLocked: true`(4주차 잠금, `researchConfig.ts:58`)이고 풍력 건물이 없다. 발전기 설계는 변동 구역이라 판단을 보류하고 사실만 기록한다.
  - (낮음) 표시 키 중복: `warningRadar.upcomingUnlockKeys = ['warningRadar']`(`researchConfig.ts:75`)인데 실제 `alarmRadar`가 이미 `requiredResearch: 'warningRadar'`다(`buildConfig.ts:424`). RES-05 규칙("콘텐츠가 들어오면 키 삭제")을 어긴 것이다. `baseDefense`의 키도 같은 성격이다(`barricade`가 이미 해금됨).
  - (낮음) 세이브 검증: `progressById` 값을 `rp ≥ 0`만 검사한다(`saveEnvelope.ts:212-214`). 계약상 `0 < rp < cost`(`research/types.ts:122`)이고, `completed` 중복도 검사하지 않는다.
  - (낮음) 낡은 주석: `research/types.ts:129`("four fields" — 실제 2개), `researchWorld.ts:2`(RES-21~23 불결·온도 — 실제로는 연구실만), `research/types.ts:168`("with no penalty")
  - (낮음) 죽은 export: `RESEARCH_UPCOMING_UNLOCK_KEYS`·`RESEARCH_NODE_STATUSES`·`RESEARCH_SELECT_REJECT_REASONS`(`research/types.ts:56,70,96`) — 테스트에서만 쓴다
  - (낮음) 작업 속도 계산식이 작업마다 복붙돼 있다(`actionWorkLabor.ts:47,138,227,316,361` + 조리). 연구에만 해당하는 문제는 아니다.

### 판정: **그대로 옮김(메커니즘 `src/sim/research/*`) + 손봐서 옮김(월드 접착: 작업·후보·명령) + 노드 표는 `변동 구역 — 보류`(12노드 중 9개)**
— 상태·선택·완료·해금·속도식은 엔진 독립이다. 노드 목록·비용·선행은 새 게임 콘텐츠라서 디렉터가 다시 정해야 한다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: RP/틱 = RP/h ÷ 375(`actionWorkLabor.ts:324-325`), 세션 = `sessionHours × tph` 틱(`:347-348`, `ResearchJob.sessionTicks`). 'RP/게임시간 × dt'와 '세션 게임초'로 바꾼다. (해석) colony 시계의 '초'와 '게임 시간'의 환산 비율은 새로 정해야 한다(구판 1틱 = 9.6 게임초).
- RNG: 없음(research.md §7).
- 전투 중 시계 (해석): 연구 진척은 **colony**다(엔진 문서에 '연구'가 colony 시계로 명시 — `night-machine/src/core/types.ts:8-10`). 연구원의 이동과 작업 배정은 real이다. 그러면 전투 중 연구원은 연구대에 앉아 있어도 진척이 없다.
- 명령/이벤트화: `setActiveResearch{nodeId|null}`(null이면 연구 작업 전부 취소, `commandOps.ts:198-`), `debugCompleteResearch{nodeId}`(디버그) → GameCommand. 거부 사유는 `unknownResearch → alreadyResearched → lockedByMilestone → prerequisitesMissing`이다. 이벤트 `researchCompleted{nodeId}` → GameEvent.
- 저장 형식: `ResearchState`는 이미 JSON-plain이다(`research/types.ts:117-127`, 부분 Record, 삭제로 0 표현). 위험 지점 없음.
- 순수 → mutate: `addResearchProgress`는 순수로 두고 시스템이 `state.research = result.state`로 대입한다. 완료 시 '같은 틱 뒤 순번 연구원은 진척 없이 종료' 규칙(`actionWorkLabor.ts:339-343`)은 순회 순서에 의존하므로 시스템 순서에서 지켜야 한다.

### 테스트
- 그대로 쓸 것: `research.test.ts` `RES-10/11`(:256), `RES-12/13`(:301), `RES-14`(:351), `RES-20`(:372), `RES-24`(:394), `RES module surface`(:241)
- 고쳐 쓸 것: `research.test.ts` `RES config spec`(:48)·`RES data invariants`(:138) — 노드 표가 바뀌면 고정값을 다시 정한다(변동 구역 노드 보류). `autonomy.test.ts` `연구 12노드`(:41)
- 다시 써야 할 것: `jobs.test.ts` `WLD-114 research jobs`(:470, 11 it — 월드 시나리오·틱 수), `researchWorld.test.ts` 연구실 판정(:43-70 — 방 판정 픽스처), `autonomy.test.ts:285`
- 버릴 것: `researchWorld.test.ts` `RES-22 darkness (deleted)`(:35)

### 크기·위험: **작음** — 메커니즘 362줄 + 접착 약 150줄. 위험: 노드 표의 3/4가 변동 구역에 묶여 있어서 전투 재설계가 끝나기 전에는 연구 트리를 확정할 수 없다.

### 내정 → 전투 최소 인터페이스
- 내정 → 전투: `isResearchCompleted(nodeId): boolean`(또는 `isBuildingUnlocked(requiredResearch)`) — 전투 건물·무장 해금 가드용
- 전투 → 내정: `buildingPowered(benchId): boolean`(전력 상태의 결과만), `workLightMultiplier(pawnId|tile): number`(어둠·조명 규칙의 결과만 — 현재 `darknessMultiplier`)

### 디렉터 결정 필요
- 새 게임의 연구 노드 구성: 12개 중 9개가 변동 구역 콘텐츠를 해금한다(위 목록).
- colony 시계의 초 ↔ 게임 시간 환산(RP/h·세션 시간의 기준).

---

## (추가함) 작업 배정·예약 — 구 저장소 이름: `assignJobs`·`assignOne`·`pickAvailable`·`JobCandidate`·`reservations`·`cancelJob`·`preemptForNeeds`·`runColonistActions`·`moveAlong`·`Job`·`ARCH-08`·`WLD-40~52`·`WLD-110`
- 범위: 추가함(공용 기반)

### 위치
- 파일:
  - `src/sim/world/jobs.ts` (41) — 배정 단계 진입점 `assignJobs`: 욕구 선점 → 의료 배정 → 빈 정착민마다 `assignOne`
  - `src/sim/world/jobCandidates.ts` (1,081) — 13종 후보 생성, 정렬, 작업대 양보, 작업 생성·예약
  - `src/sim/world/jobPrimitives.ts` (210) — 기하, 건강 문맥, `setJob`·`releaseReservation`·`dropItem`·`cancelJob`, `isTravelStage`
  - `src/sim/world/jobNeeds.ts` (248) — AI-20~25 욕구 선점 적용, 식사·수면 작업 시작, 요양 자동 복귀
  - `src/sim/world/actions.ts` (145) — 4단계: 이동 → 도착 → 작업 진척 분배(22종)
  - `src/sim/world/actionWorkLabor.ts` (419) — 채집·건설·수리·연구·파종·수확 진척
  - `src/sim/world/actionMove.ts` (366) — 경로 추종, 재경로, 방벽 모서리 대기, 밀어내기 `displace`
  - `src/sim/world/types/jobs.ts` (412) — Job 유니언 22종과 단계·예약 키 문서
  - 함께 끌려오는 파일: `supply.ts`(475, 공급원·청구), `farmFood.ts`(447, 파종·수확·조리 후보), `actionLogistics.ts`(314), `actionLifeCook.ts`(349), `medicine.ts`(249, 의료 배정), `actionLocker.ts`(360), `combatGating.ts`(164), `combatMoves.ts`(일부), `bedWorld.ts`(34), `gait.ts`(66). 합계 약 5,000줄.
- 주요 함수·타입:
  - `assignJobs` (`jobs.ts:26-39`)
  - `assignOne` (`jobCandidates.ts:753-792`), `pickAvailable` (`:794-1080`), `sortCandidates` (`:176-188`), `isCandidateCombatBlocked` (`:139-160`), `candidateTiles` (`:164-174`), `applyAssignment` (`:723-750`)
  - `preemptForNeeds` (`jobNeeds.ts:113-248`)
  - `cancelJob` (`jobPrimitives.ts:131-167`)
  - `runColonistActions` (`actions.ts:117-145`), `moveAlong` (`actionMove.ts:218-319`)
  - `Job` (`types/jobs.ts:361-383`)
- config: `config.work`(16회 참조), `config.build`(31), `config.map`(14), `config.power`(6: 연료 발전기·수리 비용), `config.combatWorld`(3: 사물함 종류·제작 레시피), `config.food`(1), `config.research`(1) — `jobCandidates.ts`가 **7개 구역**을 읽는다
- 테스트: `src/sim/world/jobs.test.ts` (40 it), `aiWorld.test.ts` (22 it, 선점 부분), `autonomy.test.ts` `③ 작업대 양보`(7 it), `scenario.test.ts`(`checkInvariants` 예약 불변식 `:106-127`), `stockpile.test.ts`·`foodLogistics.test.ts`·`structureWorld.test.ts`·`lockerHub.test.ts`(각 도메인 작업)
- 명세: `docs/ARCHITECTURE.md:102-110` ARCH-08(예약 잠금표 + 우선순위 작업 큐, 쓰러짐·징집·취소 시 예약 즉시 해제 불변식), `docs/spec/world.md` WLD-40~52(후보·정렬·예약·작업 루프), WLD-110(욕구 선점), `ai.md` AI-20~25, `autonomy.md` R4-05 §6-2(작업대 양보), R4-07

### 결합도 (수치)
- `jobCandidates.ts`의 import는 **15개 모듈**이다(같은 모듈을 두 번 import한 곳이 있어 import 문은 17개):
  - sim 도메인 **5개** — `../map`(함수 12개), `../map/types`, `../food/types`, `../items/types`(×2), `../pathfinding`, `../power`
  - world 모듈 **9개** — `./autonomy`, `./combatGating`(함수 7개), `./farmFood`, `./lockerWorld`(2), `./jobPrimitives`, `./structureFeature`, `./shelfIndex`(2), `./supply`(7), `./types`(×2)
- 같은 파일이 WorldState 최상위 필드 **15개**를 직접 읽는다: `map`, `nav`, `reservations`, `workPrioritiesById`, `jobById`, `skillsById`, `items`, `storage`, `shelfIndex`, `research`, `movementById`, `logisticsCooldown`, `combat`, `tick`, `colonistIds`. 헬퍼를 거치면 `shelter`·`battleFormation`까지 닿는다.
- `JobCandidate` 인터페이스는 필드 22개 중 11개가 선택(optional)이다(`:99-133`). 모든 작업 종류의 데이터를 한 구조에 담은 합집합이다.
- 팬인: world 비테스트 파일 **29개**가 `jobPrimitives`/`jobs`/`jobCandidates`/`jobNeeds`를 import하고, **27개**가 `jobById`를 직접 읽거나 쓴다.
- 묶는 시스템 **11개**와 담당 Job 종류(22종):

  | 시스템 | Job 종류 |
  |---|---|
  | 건설·채집 | `harvest`(mine·chop·forage·deconstruct·demolish), `deliver`, `build`, `repairStructure` |
  | 전력 설비 정비 | `repair`(고장 수리), `refuel`(연료 발전기 — 변동 구역) |
  | 물류·저장 | `haul`, `unload` |
  | 농사 | `sow`, `harvestCrop` |
  | 조리 | `cook` |
  | 연구 | `research` |
  | 제작 | `lockerCraft`(변동 구역) |
  | 의료 | `feed`, `tend`, `rescue` — `dispatchCare`, `medicine.ts:226-249` |
  | 욕구 | `eat`, `sleep` |
  | 플레이어 이동 | `move` |
  | 전투 행동 | `operateLever`, `gearSwap`, `gearReturn`, 소집·대피 `move` — `combatMoves.ts` |

  변동 구역 전용 종류는 4개다(`types/jobs.ts:302-359`).

### 의존
- 다른 도메인: 위 결합도 절 참고. 후보 생성은 각 도메인의 월드 표현을 직접 읽는다: 지정 `map.designations`, 청사진 `map.blueprints`, 선반 `shelfIndex`, 전력 슬롯 `readPowerSlots`, 사물함 `readLockerCraftSlots`, 화로 bill(`farmFood`).
- 틱 순서(`step.ts:306-326`): ③ 적 단계 → **전투 정착민 이동**(`runColonistCombatMoves`: 레버 → 장비 반납 → 대형 → 대피령) → 잔해 동결 작업 해제 → **`assignJobs`** → `enforceEvacuation(…, false)` → ④ 정착민 행동.
- UI/렌더: 직접 없음. 이동·작업 상태는 렌더가 읽는다.
- 변동 구역 경계 — 전투·대피가 작업을 끊는 방식:
  - **징집:** 징집되는 순간 `takeOnDuty`가 `cancelJob`을 호출한다(`commandCombat.ts:88-90`). 징집자는 욕구 선점(`jobNeeds.ts:128`), 작업 배정(`jobs.ts:33`), 의료 배정(`medicine.ts:192`)에서 빠진다. 건강 문맥은 `activity:'combat'`이 된다(`jobPrimitives.ts:63`).
  - **해산:** `releaseFromDuty`는 `move`·`gearSwap`만 취소하고 장비 반납을 시작한다(`commandCombat.ts:76-85`). 반납(`gearReturn`)은 식사·수면·의료·이동 중이면 기다린다(`combatMoves.ts:315,329`).
  - **대피령:**
    - 후보 단계: 목표·공급원·목적지 칸이 모두 안전 구역 안이어야 한다(`jobCandidates.ts:836-840`, `candidateTiles` `:164-174`).
    - 단계 ③ 끝: 경로 끝이 구역 밖이면 취소한다(`combatMoves.ts:381-396`, `step.ts:316`).
    - 의료: `careNav`가 통행 칸을 구역으로 자르고(`bedWorld.ts:7-13`), 진행 중인 의료 작업도 구역을 벗어나면 취소한다(`medicine.ts:232-236`).
    - 구역 밖 정착민: 같은 단계에서 구역 쪽 `move`로 끌려간다(`combatMoves.ts:389-391`).
  - **습격 활성:** 구조물 수리 후보를 만들지 않고(`jobCandidates.ts:569`) 진척도 멈춘다(`combatGating.ts:87-89`). 잔해 위 채집·납품·건설은 해제된다(`step.ts:157-168`) — 후보 단계(`jobCandidates.ts:139-160`)와 진척 단계(`actions.ts:96,128`) 양쪽에서.
  - **피격 칸 수리 잠금(CMB-44):** 건설·수리 후보를 제외하고 진척을 멈춘다(`combatGating.ts:24-27,77-92`).
  - **소집·전투 전력:** 사물함 제작 후보를 만들지 않는다(`lockerWorld.ts:64-66`, `jobCandidates.ts:662`).
  - **레버 담당:** 전투 단계가 아무 정착민의 작업이든 `cancelJob`한 뒤 `operateLever`를 준다(`combatMoves.ts:243-300`). R8에서 의료 배정은 레버 담당을 건드리지 않게 고쳤다(`medicine.ts:194-196`). **욕구 선점은 고치지 않았다**(아래 버그).
  - **방벽 모서리:** 이동 중 오르기·내리기 대기(`actionMove.ts:250-251,273-291`, `classifyFortEdge`)와 막힘 재경로.
  - **연료 발전기:** 재급유 후보(`jobCandidates.ts:428-496`, `getPowerRole === 'fuelGenerator'`).

### 건강
- 등급: **C** — 동작하는 예약표·결정적 정렬·불변식 테스트가 있다. 하지만 1천 줄짜리 후보 파일이 11개 시스템과 변동 구역에 넓게 결합돼 있고, 검증된 경계 버그 1건, 세이브 검증 공백, 반복 전체 탐색 비용이 있다.
- 발견:
  - **(높음, 검증됨) 레버 담당 ↔ 욕구 선점의 매 틱 상호 취소**
    - 원인: `preemptForNeeds`는 `eat`·`move`·`feed`·`tend`·`rescue`만 건너뛴다(`jobNeeds.ts:130-132`). `operateLever`는 소프트 보호 대상도 아니다(`ai.ts:60-74` default false). 그래서 강제 계층이든 소프트 계층이든 식사·수면이 켜진 레버 담당의 작업을 취소한다. 다음 틱 전투 단계는 담당의 작업이 레버가 아니라며 다시 뽑고, 가장 가까운 같은 정착민을 골라 식사를 취소한다(`combatMoves.ts:230-243`).
    - 탐침(``evidence/repro_lever_hunger.md``, W0 + 배전반 + 전원 허기 10 + 간편식 50, `toggleCombatPower on`):
      - 400틱 동안 `combatPowerMode` false. 담당 c1은 매 틱 `eat/eat/progress 0`으로 다시 시작했다.
      - 허기는 10→5.3으로 떨어졌고, 바닥 식사 묶음은 0→37로 늘었다(취소 때마다 들고 있던 1개를 드롭).
      - 대조군(허기 정상)은 42틱 만에 전환됐다.
    - 영향: 첫 습격 때 배전반 전환이 무기한 지연되고, 담당자가 굶는다.
  - (중간) **세이브 검증 공백(ARCH-13):** Job 22종 중 `feed`(`saveEnvelope.ts:237-245`)와 전투 4종(`saveValidateCombat.ts:134-160`)만 검증한다. 내정 작업 17종, `reservations`의 키↔보유자 일관성, `movementById`, `carryById`, `logisticsCooldown`은 형태를 검사하지 않는다.
  - (중간) **예약 불변식 테스트의 범위:** `scenario.test.ts:106-127`은 "예약 키 = 그 정착민 작업의 `reservedKey`"만 검사한다. 보조 예약(`haul.slotKey`, `rescue`의 `bed:`, `jobPrimitives.ts:139-141`)이 있는 상황은 다루지 못한다(그 시나리오에는 선반·구출이 없다). ARCH-08 불변식이 일반화돼 있지 않다.
  - (중간) **비용 구조:**
    - 빈 정착민마다 매 틱 `pickAvailable`이 모든 지정·청사진·바닥 묶음·건물을 훑는다(`:805-834`). `getSupplyClaims`도 모든 작업을 돈다.
    - 작업대 경합이 있으면 `pickAvailable`을 더 돌린다(`assignOne` `:786-790`).
    - 30TPS에서는 호출이 3배가 된다. (해석) 배정 주기 제한이나 이벤트 구동이 필요하다.
    - 의료 배정은 환자 × 정착민마다 경로 탐색을 하고, 급식은 그 안에서 또 탐색한다(`medicine.ts:200-206`). `careNav`는 호출마다 새 `Uint8Array`를 만든다(`bedWorld.ts:10`).
  - (중간) **숨은 규칙 (해석, 명세 본문에 없음):**
    - 평시 19~21시만 새 작업을 받지 않는 '자유시간'으로 처리한다. 06시 자유 슬롯에는 일한다(`jobNeeds.ts:199`).
    - 요양자는 일반 식사에도 깬다(`jobNeeds.ts:181`).
    - 의료 작업(`feed/tend/rescue`) 중인 정착민은 강제 욕구로도 선점하지 않는다(`jobNeeds.ts:130`).
    - 요양→평시 자동 복귀(정책 쓰기)가 작업 선점 함수 안에서 일어나고, 자던 사람을 깨운다(`jobNeeds.ts:139-146`) — 정책 도메인 상태를 작업 계층이 쓴다.
  - (낮음) 하드코딩: `'crafting'` 열(`jobCandidates.ts:663,774`), 후보 종류 순서표(`:83-97`, WLD-42 명세 순서), `JobCandidate` 기본값 리터럴(0·null) 반복.
  - (낮음) 스타일·구조: `jobs.ts:41` import가 파일 끝에 있다. `work()`는 if 사슬이라 새 Job 종류를 빠뜨려도 타입 검사가 못 잡는다(`actions.ts:93-113` — `arrive`·`isTravelStage`는 망라 switch). 작업 속도 계산 6중 복붙(`actionWorkLabor.ts:47,138,227,316,361` + 조리).
  - mutate: 인자 변경은 없다. 지역 배열 정렬(`sortCandidates` `:177`)과 이벤트 누적 배열 `events.push`(`actions.ts`·`actionWorkLabor.ts` 전반)는 저장소 관례 범위다.
  - 비결정: 없음. `Object.keys` 순회 결과는 완전 정렬(우선순위 → 열 → 거리 → 목표 → 종류 → 층 → seq)로 타이브레이크되고, 건물은 id로 정렬한다. (해석) `Math.hypot`(`actionMove.ts:298`)은 ECMAScript상 '구현 근사' 함수라 브라우저 엔진 간 리플레이 해시가 미세하게 어긋날 수 있다(낮음).
  - 전역: 없음. `GEAR_RETURN_WAITS_FOR`(`combatMoves.ts:315`)는 상수 Set이다.

### 판정: **다시 씀** — 규칙(WLD-40~52 정렬·예약 키·취소 시 드롭, AI-20~25 계층 적용, R4-05 작업대 양보 규칙, 대피 필터)과 테스트 시나리오는 살린다. 코드는 '도메인별 후보 공급자 + 작업 처리기 등록' 구조로 새로 짜는 것을 권한다. 지금 구조는 새 도메인과 전투 재설계가 들어올 때마다 1천 줄 파일과 22종 유니언 switch 4곳(`arrive`, `work`, `jobGoals`, `isTravelStage`)을 함께 고쳐야 한다. `jobPrimitives`의 `cancelJob`·`releaseReservation`·`isTravelStage` 의미와 `sortCandidates` 정렬 키는 **손봐서 옮김**.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱:
  - 작업량이 전부 '틱' 단위다 — `workDone += speed`/틱, config의 `workTicks`·`tendWorkTicks`·`leverTicks`·`gearSwapTicks`·`eatTicksPerUnit`.
  - 이동은 `baseTilesPerTick`(`speeds.ts:14-16`)이다.
  - 모서리 대기는 `readyAtTick = tick + climbTicks`(`actionMove.ts:281`)이다.
  - 물류 쿨다운은 `lastTick`(`jobCandidates.ts:743-748`)이다.
  - 연구 세션은 `sessionHours × tph`, 열매 재생은 `regrowHours × tph`(`actionWorkLabor.ts:102`)다.
  - 모두 '초 × dt'로 바꿔야 한다. 30TPS에서 `workDone`은 실수 누적이 된다.
- RNG 스트림: 없음. 선택은 완전 결정적 정렬이다.
- 전투 중 콜로니 시계 정지 (해석):
  - real: 이동, 배정·예약·취소(대피·징집 반응), 레버·장비 작업
  - colony 후보: 연구 진척, 작물·부패
  - **건설·운반·조리·채집 진척을 어느 시계에 둘지는 디렉터 결정**이다. colony에 두면 전투 중 비징집 정착민의 내정 작업이 멈추고, 구판 동작(습격 중에도 일함)과 달라진다.
- 명령/이벤트화:
  - 플레이어 진입점 GameCommand 후보: `moveColonist`(→ `move` 작업, 진행 작업 취소), `setWorkPriority`, `designateHarvest`·`cancelDesignations`, `placeBlueprints`·`cancelBlueprints`, `designateRepair`, `setActiveResearch`(`types/commands.ts:30-99`)
  - 이벤트 후보: `harvestCompleted`, `buildingCompleted`, `structureCompleted`, `buildingRepaired`, `researchCompleted`, `hubRelocated`·`hubUpgraded`(`actionWorkLabor.ts:114-205,281-286,331-336`)
  - (해석) 작업 시작·취소 이벤트는 지금 없다. 리플레이 디버깅에 유용할 수 있다.
- 저장 형식:
  - 저장되는 상태(`jobById`, `reservations`, `movementById{path, edgeWait?}`, `carryById`, `logisticsCooldown`)는 JSON-plain이다. `edgeWait`가 없으면 키 자체를 생략한다(`actionMove.ts:213`).
  - **배정 계층이 읽는 파생 캐시**(`nav`의 typed array, `shelfIndex`, `functionalRooms`, `roomLights`, `powerGrid`)는 WorldState 안에 있지만 저장 때 빼낸다(`saveCodec.ts:111-123`). 새 엔진은 world 전체가 `canonicalJson` 대상이므로 이 캐시를 state 밖(시스템 내부 캐시)으로 옮기거나 JSON-plain으로 바꿔야 한다.
  - 일시 `Set`(`preemptForNeeds.resting` `jobNeeds.ts:118`, `getEvacuationZone` `combatGating.ts:99-108`)은 저장되지 않으니 문제없다.
- 순수 → 제자리 mutate 주의점:
  - `assignOne`의 작업대 양보는 '시험 월드(trial)를 만들어 다시 고른 뒤, 원하는 작업대가 아니면 버린다'(`jobCandidates.ts:786-790`)는 **불변 복사에 기대는 알고리즘**이다. mutate로 바꾸면 되돌리기(rollback) 대신 '양보 시 고를 후보를 먼저 계산 → 확정할 때만 취소'로 바꿔야 한다.
  - `dispatchCare`·`preemptForNeeds`도 "시도 → 실패 시 원래 world"(`jobNeeds.ts:171-177` `beginEat`가 null 반환) 패턴을 쓴다.
  - 단계 시작 스냅샷 `stageStart`(`step.ts:321`)도 `structuredClone` 비용이 든다.

### 테스트
- 그대로 쓸 것(의도·시나리오 단위): 없음 — 전부 `createWorld`/`stepWorld`/`testHelpers` 월드 픽스처와 10TPS 틱 수에 묶여 있다.
- 고쳐 쓸 것:
  - `scenario.test.ts` `checkInvariants`(:106-127) — 보조 예약 키를 포함해 일반화하고, 새 엔진의 매 틱 불변식 검사로 옮긴다
  - `jobs.test.ts` `WLD-40~44 reservations and job selection`(:54, 9 it) — 시나리오(한 대상 한 명, 가까운 순, 열 순서, 우선순위 0 차단, 납품량 제한, 스킬 허들)는 그대로 두고 픽스처를 바꾼다
- 다시 써야 할 것:
  - `jobs.test.ts` `WLD-45~50 work loop`(:161), `second leg unreachable`(:248, 회귀 4건 — 꼭 살림), `WLD-51 reservation release invariant`(:338), `WLD-114 research jobs`(:470), `W2-4.5 demolition ghost`(:656)
  - `aiWorld.test.ts` `AI-20/23/25 pre-emption`(:246)
  - `autonomy.test.ts` `③ 작업대 양보`(:100-232)
- 추가해야 할 것: '전투가 준 작업(레버·장비)은 욕구 소프트 선점에서 보호 / 강제 선점 시 전투 쪽이 다른 담당을 고름' 회귀 테스트 — 위 버그

### 크기·위험: **큼** — 핵심 2,922줄 + 끌려오는 약 2,500줄, 11개 시스템, 변동 구역 4종 작업과 대피·습격 게이트에 얽혀 있다. 위험: 전투 행동이 내정 작업을 빼앗는 경로(레버·소집·대피)가 여러 곳에 흩어져 있다. 서로 우선순위 계약 없이 매 틱 `cancelJob`을 호출하므로 같은 종류의 진동 버그가 재발하기 쉽다.

### 내정 → 전투 최소 인터페이스 (지금 코드가 실제로 쓰는 경계를 일반화한 것 — 설계 제안 아님)
- 읽기(내정이 전투에게 묻는 값):
  - `isPawnDrafted(pawnId): boolean` — 배정·욕구 선점·의료 제외, 건강 문맥(`jobs.ts:33`, `jobNeeds.ts:128`, `jobPrimitives.ts:63`)
  - `evacuationZone(): ReadonlySet<Tile> | null` — 후보 필터, 의료 경로, 경로 끝 검사(`combatGating.ts:99`)
  - `isRaidActive(): boolean` — 구조물 수리 중단, 잔해 작업 해제(`jobCandidates.ts:569`, `step.ts:157-168`)
  - `isTileCombatLocked(tile): boolean` — 피격 칸 건설·수리 잠금(`combatGating.ts:24-27`)
  - `isDebrisFrozen(tile): boolean` — 습격 잔해(`combatGating.ts:61`, `step.ts:163-165`)
  - `isCombatCraftingPaused(): boolean` — 제작 열 정지(`lockerWorld.ts:64-66`)
  - `pawnCombatClaim(pawnId): 'none' | 'claimed'` — 전투가 그 정착민을 행동(레버·장비·대형 이동)에 쓰는 중인지. **지금은 없어서 위 버그가 난다.** 현재는 Job 종류(`operateLever` 등)로 간접 판정한다.
- 이벤트·호출(전투가 내정에 알리는 것):
  - `pawnTakenByCombat(pawnId)` → 내정이 그 정착민의 작업·예약을 해제한다(현재 `takeOnDuty` → `cancelJob`, `commandCombat.ts:88-90`)
  - `pawnReleasedFromCombat(pawnId)` → 내정 배정 복귀(현재 `releaseFromDuty`, `commandCombat.ts:76-85`)
  - `awardSkillXp(pawnId, skill, baseXp)` — 사격·자가 지혈(`combatStep.ts:583,906`)
- 전력·조명·발전기(변동 구역) 결과값만: `buildingPowered(id)`, `workLightMultiplier(pawnId)`, `refuelRequests(): {buildingId, fuelItem, amount}[]`(현재 연료 발전기 슬롯 직접 읽기, `jobCandidates.ts:448-457`)

### 디렉터 결정 필요
- 전투 중(colony 시계 정지) 비징집 정착민의 내정 작업(건설·운반·조리·채집)을 계속할지(real) 멈출지(colony).
- 요양자 기상·의료 작업 비선점·저녁만 자유시간 같은 숨은 해석 규칙을 새 게임 명세로 가져갈지.

---

## 디렉터 결정 필요 (모음)
1. 전투 중 colony 시계가 멈출 때 내정 작업 진척(건설·운반·조리·채집·제작)을 real에 둘지 colony에 둘지. 구판은 습격 중에도 일했다.
2. colony 시계 '초' ↔ 게임 시간 환산. 연구 RP/h, XP/h, 세션 2h, 최근 작업 1h, 작업량(구 1틱 = 9.6 게임초)의 기준이 된다.
3. 새 게임 연구 노드 구성: 12개 중 9개가 변동 구역 콘텐츠를 해금한다(⑨ 카드 목록).
4. 제작 열의 내정 콘텐츠: 지금은 전투 사물함 제작뿐이다.
5. 하역(`unload`) 중 소프트 선점 보호 복원 여부(ai.md:140 ↔ `ai.ts:60-74`).
6. 원석형 초기 ★ 열의 기준(생성 주력 vs 최고 레벨).
7. 숨은 해석 규칙의 존속 여부: 평시 19~21시만 작업 금지, 요양자 일반 식사 기상, 의료 작업 비선점, 의료 4단계 ✕ 요양자 제외.

## 조사하지 못한 것
- `npm test` 전체와 이 카드의 월드 테스트 파일(`jobs.test.ts`·`aiWorld.test.ts`·`autonomy.test.ts`)은 돌리지 않았다. CPU 분담 규칙에 따랐고, 메인 세션 몫이다. `research.test.ts`만 돌렸다(28/28).
- 레버 버그는 강제 계층(허기 10) 한 조건만 탐침했다. 소프트 계층(허기 15~25), `criticalSleep`(rest 0), 소집 경로(`source: 'muster'`)는 코드 읽기로만 같은 경로라고 판단했다(해석).
- `farmFood.ts`(파종·수확·조리 후보), `supply.ts`(공급원·청구), `actionLogistics.ts`, `actionLifeCook.ts`, `medicine.ts`의 내부 규칙은 경계 확인 수준으로만 읽었다. 각자 물류·조리·의료 카드 몫이다.
- 작업 배정 비용은 측정하지 않았다(PR #69 커밋 메시지의 "틱 p99 < 8ms"만 확인). 30TPS 환산 부하는 추정이다.
- `docs/spec/world.md` WLD-40~52 본문과 정렬 키 순서를 한 줄씩 대조하지는 않았다(WLD-42/43 요지만 대조).
- UI(작업표 7열 토글 화면 `src/ui/hub/*`)는 열지 않았다.
- `Math.hypot`의 브라우저 간 리플레이 차이는 이론상 위험으로만 적었다(검증 안 함).
