# S3 — ④ 사기 5단계 · ⑤ 전용방(기능실) 4종 시스템 카드

기준: pocket-rim main `77409c6`(줄 번호 전부 이 커밋 기준), 이식 목적지 night-machine `e34500b`의 `src/core/**` 규약만 근거로 씀.

## 요약 (5줄)
1. **사기(④)는 등급 B, 판정 `손봐서 옮김`.** R4-03 수치(5단계 경계·작업/사격/명중 배율·요인 값·래치 20/25·25틱 실수 수렴)는 config와 코드가 명세와 일치하고, 정신 붕괴·몰입·오락 같은 옛 무드 기능은 코드에 남아 있지 않다. 다만 옛 매시 갱신 함수(`advanceMoodHour`·`convergeMood`)와 `moraleCycleTicks`가 **실제 경로에서 안 쓰이는데 테스트만 지키는 죽은 코드**로 남아 있다.
2. **전용방(⑤)도 등급 B, 판정 `손봐서 옮김`.** 실제 4종 = `kitchen`(전용 주방)·`bedroom`(개인 침실)·`infirmary`(전용 의무실)·`lab`(전용 연구실). 방 판정(Flood Fill)과 기능실 분류는 순수 함수라 거의 그대로 쓸 수 있지만, 방 캐시가 `Int32Array`라 새 엔진의 JSON-plain world에 바로 못 넣는다.
3. **테스트 구멍:** 사기 작업 배율·사격/명중 배율, 개인 침실 기억(+10), 의무실 회복 8 HP/h·의무실 사기(+6, 20/h)는 **월드 단계 테스트가 하나도 없다.** 수치 고정과 순수 함수 테스트만 있다.
4. **새 엔진에 맞출 때 가장 큰 일:** `advanceMorale`이 "틱 시작 world ↔ 틱 끝 world" 비교(동료 다운 즉시 반영)를 쓰고, 바닥 취침 기억이 "틱 시작 시 잠자던 사람 Set"을 쓴다. 제자리 mutate 엔진에는 이 이전 스냅샷이 없어서 이벤트나 상태 필드로 다시 짜야 한다.
5. 변동 구역 경계: 사기→사격속도·명중(값만 기록), 전투 이벤트(적 처치·지휘관·승리)→사기, 대피 구역→침대 선택, 방 메타→실내등(조명).

---

## ④ 사기 5단계 — 구 저장소 이름: `Mood`/`mood`(코드), `Morale`(R4 명세·일부 코드), `moodById`, `moraleEvents`, `moraleEffect`, `moraleStep`, `MoodBand`(`excited|good|calm|warn|critical`)
- 범위: 내정 코어 목록 대상 (사격·명중 연결과 전투 공용 이벤트는 변동 구역 경계)
- ⚠ 이름 충돌: `src/sim/combat/morale.ts`(90줄)는 **적 웨이브 사기**(CMB-31~35, 후퇴 판정 — 변동 구역 적 AI)이고 정착민 사기와 무관하다(`src/sim/combat/morale.ts:1-2`).

### 위치
- 파일:
  - `src/sim/mood/types.ts` (283) — 계약: 기억 ID 6종, 요인 ID 23종, 밴드 5종, 상태·입력·config 타입, `MoraleEffect`/`MoraleEvents`/`MoraleInput`
  - `src/sim/mood/mood.ts` (185) — 순수 함수: 상태 생성·기억 기록·요인 판정·목표·수렴·밴드·래치·`moraleStep`
  - `src/sim/mood/index.ts` (2) — re-export
  - `src/sim/world/moodWorld.ts` (179) — 월드 연결: 요인 입력 조립, 재능, 의무실 판정, `advanceMorale`(25틱 수렴 + 전투 이벤트 즉시 가감), 바닥 취침 기억
  - 연결 지점: `src/sim/world/step.ts:287,357-358,388-390`(틱 파이프라인), `src/sim/world/realtime.ts:191-199`(`domesticMultiplier` = 작업 배율), `src/sim/world/combatStep.ts:565-574`(사격·명중 배율), `src/sim/world/actionLifeCook.ts:172-179`(식사 기억)·`:276-286`(수면 기억), `src/sim/world/medicine.ts:167-174`(간호 급식 기억), `src/sim/world/jobNeeds.ts:148`(호화 버프 활성 판정), `src/sim/world/create.ts:144,147,247,295`(초기화·정착민 추가/삭제), `src/sim/world/saveEnvelope.ts:160,204-235`(세이브 검증), `src/sim/world/types/state.ts:336,346`
- 주요 함수·타입:
  - `createMoodState` (`src/sim/mood/mood.ts:24`), `recordMoodMemory` (`:39-46`, 배타 규칙: 호화식 활성 중 일반식 무시·호화식이 일반식 지움·개인 침실↔공용 침대 서로 지움), `getMoodFactors` (`:52-89`), `getMoodTarget` (`:92-96`), `getMoodBand` (`:107-110`) + `moraleIndex` (`:112-116`), `moraleEffect` (`:118-120`), `settleMood` (`:132-159`, 래치·기억 만료), `moraleStep` (`:180-185`, 25틱 실수 수렴·의무실 가속)
  - 죽은 코드: `convergeMood` (`:99-104`), `advanceMoodHour` (`:123-130`), `moraleCycleTicks` (`:176-178`), `TEMPERATURE_FEELS` (`src/sim/mood/types.ts:96`)
  - 월드: `getColonistWorkTalent` (`src/sim/world/moodWorld.ts:19-35`), `inInfirmary` (`:41-46`), `getColonistMoodFactorInput` (`:49-84`), `getColonistMoodFactors`/`getColonistMoodTarget` (`:87-100`), `advanceMorale` (`:103-137`), `floorSleepers` (`:140-149`), `recordEndedFloorSleeps` (`:155-179`)
  - 타입: `MoodState` (`src/sim/mood/types.ts:106-112`), `MoodFactorInput` (`:121-138`), `MoodConfig` (`:186-207`), `MoraleEffect` (`:265-270`), `MoraleEvents` (`:271-276`)
- config: `src/data/moodConfig.ts` (52)
  - `effects` 5행 `:6-11` — `{minimum 0: work 0.7, fireRate 0.8, accuracy -0.08}`, `{20: 0.85, 0.9, 0}`, `{40: 1, 1, 0}`, `{60: 1.08, 1.08, 0}`, `{80: 1.15, 1.15, 0.05}`
  - `infirmaryRisePerHour 20` `:12`, `bonuses {infirmary 6, concussion -10, deepBurn -6, privateBedroom 10}` `:13`, `combat {heatHours 5, kill 1, killCap 5, commander 5, victory 12, victoryHours 24, down -8, downCap 2}` `:14`, `baseMood 50`·`risePerHour 12`·`fallPerHour 8` `:15-17`, `critical {20, 25}` `:18`, `factors` `:19-36`, `memories` 18h/24h `:37-44`, `mealMemoryByItem` `:45-51`
  - 시간 기반: `src/data/worldConfig.ts:43`(`ticksPerGameHour 375`), `:46`(`realtime {ticksPerStep 25, offsets.morale 10}`)
- 테스트:
  - `src/sim/mood/mood.test.ts` (26개) — config 고정, 요인 표, 목표·수렴, 밴드, 래치
  - `src/sim/world/moodWorld.test.ts` (18개) — 기억 기록(월드), 25틱 갱신·래치·이벤트, 월드 조회
  - `src/sim/world/autonomy.test.ts` (전체 34개 중 사기 관련 약 6개: `:20-29`, `:58-86`, `:434-447`)
  - `src/ui/researchMood.test.ts` (23개, UI 모델 — 밴드 경계 `:376-377` 포함)
- 명세: `docs/spec/autonomy.md` R4-03 §4-1·§4-2 (`:26-56`), R4-07 (`:109,114`), R4-08 (`:118` 열기 5h); `docs/pocket_rim_overhaul_lock.md` Q4 (`:148-180`), 대원칙 3 (`:17-19`); 옛 `docs/spec/mood.md` MOOD-01~41

### 옛 무드 명세(`mood.md`) 중 개편으로 폐기·대체된 부분
| 옛 규칙 | 지금 | 근거 |
|---|---|---|
| MOOD-22 링 3색(50/25) | 5단계 5색(80/60/40/20) | `docs/spec/autonomy.md:31-36`, `src/data/moodConfig.ts:6-11` |
| MOOD-23 래치 `<25` / `≥30` | `<20` / `≥25` | `docs/spec/autonomy.md:36`, `src/data/moodConfig.ts:18` |
| MOOD-24 `needsMood` 매시 버킷 `advanceMoodHour` | 25틱 실시간 층(offset 10) `moraleStep` 실수 갱신 | `docs/spec/autonomy.md:29`, `src/sim/world/moodWorld.ts:105,130-131` |
| MOOD-10 16종(`wellFed`, `cold`/`hot`, `ateWithoutTable` 포함) | 23종 — `wellFed` 삭제(R4-01), `cold/hot`→`climateDiscomfort/Disaster`(TMP-51), `ateWithoutTable` 삭제(MOOD-40), 추가: `privateBedroom`·`infirmary`·`concussion`·`deepBurn`·`heat`·`commander`·`victory`·`downedAllies`·`ateLuxuryMeal` | `src/sim/mood/types.ts:40-88` |
| 값 변경: `exhausted −10→−12`, `ateFineMeal +4→+5`, `ateRawFood −3→−4` | | `docs/spec/autonomy.md:40-42`, `src/data/moodConfig.ts:23,26-27` |
| MOOD-30 "4주차" 정신 붕괴·몰입·오락·관계·애도 | **영구 삭제** | `docs/spec/autonomy.md:30` |
| 살아남은 것 | MOOD-01/02 상태·기억, MOOD-11~15 요인 판정, MOOD-16 마법 디버프 없음, MOOD-17 기억 기록, MOOD-20/21 목표·비대칭 수렴(형태), MOOD-41 월드 조회 | |

- 정신 붕괴·몰입·오락·폭식·광란 코드: `grep -rniE "breakdown|mentalBreak|berserk|binge|flow|inspiration|recreation|joy"` 결과 **정착민 쪽 코드 없음**(남은 건 `src/sim/world/types/jobs.ts:397-398` 주석의 "4주차 확장점" 문구와 `src/arch.test.ts:228` 금지 정규식뿐).
- `mood.md`에는 R4가 이 문서를 대체한다는 머리말이 없다(머리말은 R2 `realtime.md` 우선만 적음 — `docs/spec/mood.md:3`). MOOD-10 표도 옛 16종 그대로다(`docs/spec/mood.md:72-91`).

### 의존
- 다른 도메인:
  - 욕구(needs): `getHungerState`·`getMalnutritionStage`·`rest` 읽음 (`src/sim/world/moodWorld.ts:65-67`)
  - 건강(health): `getPainLevel`, `severeInjury`(뇌진탕/심부 화상), `climateExposure` (`:70-71,74-80`), `lifeById === 'incapacitated'`(동료 다운 수 `:37-39`)
  - 온도(temp): `getWeatherKind`(폭염/한파면 재난 −10) (`:61,77`)
  - AI/스킬: `recentlyWorked`·`workedSkillsById`·`skillTalentsById` (`:24-33`)
  - 기능실(⑤): `functionalRooms[...].role === 'infirmary'` (`:44-45`), `'bedroom'`(`src/sim/world/actionLifeCook.ts:279-280`)
  - 식량: `mealMemoryByItem`(식사·간호 급식에서 기억 기록 `src/sim/world/actionLifeCook.ts:176-177`, `src/sim/world/medicine.ts:170-174`), 호화 버프 활성 여부를 식사 정책이 읽음 (`src/sim/world/jobNeeds.ts:148`)
  - 작업 속도: `domesticMultiplier` = 사기 `work` × 어둠 배율 × 노출 배율 (`src/sim/world/realtime.ts:191-199`) → 수확·건설·수리·연구·파종/재배·조리·구조물 수리·사물함 제작에 곱함 (`src/sim/world/actionWorkLabor.ts:48,139,228,317,361`, `src/sim/world/actionLifeCook.ts:315`, `src/sim/world/structureWorld.ts:108`, `src/sim/world/actionLocker.ts:304`). 치료(`tendWork`)·간호 급식에는 걸리지 않는다(`src/sim/world/medicine.ts:81-97`). (해석) 명세는 "작업"이라고만 해서 치료 제외가 명세 위반인지는 판단 불가.
- UI/렌더: `src/ui/researchMood.ts:13,169-174,186-214`(로스터 밴드·시트 요인 칩·목표·추세·경고 아이콘), `src/ui/hud/Roster.tsx:11,24`, `src/render/look.ts:39,254-260`(밴드·요인으로 감정 아이콘), `src/ui/i18n/ko/sheets.ts:214`(신남/활기/평온/침울/무기력), `src/ui/i18n/ko/world.ts:223`·`src/data/viewConfig.ts:400`(`moodCritical` 기록장 문구·색)
- 변동 구역 경계 (값만):
  - **사기 → 사격속도:** `fireRatePenalty = 1 − (1 − 부상.fireRate) × effect.fireRate` (`src/sim/world/combatStep.ts:574`) → 사이클 = `max(1, round(cycleTicks / (1 − penalty)))` (`src/sim/combat/fsm.ts:94-95`). 결과적으로 R4-03 공식 `cycleTicks / fireRateMultiplier`와 같다. 배율 0.8 / 0.9 / 1 / 1.08 / 1.15.
  - **사기 → 명중:** `injuryAccuracyPenalty = 부상.accuracy − effect.accuracy` (`src/sim/world/combatStep.ts:573`) → `(base + skill − penalty) × platform × smoke × disruption` (`src/sim/combat/accuracy.ts:58-65`). 즉 −8%p / +5%p가 이후 배율에 같이 곱해진다. 값: −0.08(0~19), +0.05(80~100).
  - **전투 → 사기:** `enemyKilled` 이벤트(+1/처치, 최대 5스택, 5h) · 처치한 적 종류의 `config.combat.enemies[kind].commander`(+5) · `raidEnded`(+12, 24h, 열기·지휘관 기억 정리) (`src/sim/world/moodWorld.ts:106-121`). 모두 "현재 사기에 즉시 가감" + "목표 요인" 두 갈래로 들어감 (`:116,128` / `src/sim/mood/mood.ts:67-70`).
  - **전투 → 재능 요인:** 습격 중(`world.combat.raid !== null`)이고 징집(`battleFormation.drafted`)이면 사격 재능을 최근 작업으로 침 (`src/sim/world/moodWorld.ts:28`). 사격 XP·최근 작업 기록은 `combatStep.ts:580-584`의 `trainSkill`.
  - 전투 벤치(`src/sim/combat/arenaRun.ts:424-425`)는 정착민 사기를 넣지 않는다(부상만).

### 건강
- 등급: **B** — 명세 수치·구조는 맞고 ARCH 위반은 거의 없지만, 죽은 옛 코드와 그걸 지키는 테스트, 월드 단계 효과 테스트 부재, 낡은 주석·테스트 제목이 있다.
- 발견:
  - (중간) **죽은 코드 + 헛도는 테스트:** `moraleCycleTicks`(`src/sim/mood/mood.ts:176-178`)는 실제 사격 경로에서 안 쓰이고(`grep` 결과 테스트 `src/sim/world/autonomy.test.ts:5,67-72`만 사용), 실제 경로는 `combatStep.ts:574` + `fsm.ts:94-95`다. 즉 "사격속도는 반올림하고 최소 한 틱을 보장한다" 테스트는 실제 게임 동작을 지키지 못한다.
  - (중간) **죽은 코드:** `convergeMood`·`advanceMoodHour`(`src/sim/mood/mood.ts:99-104,123-130`)는 옛 MOOD-24 매시 갱신용으로, 실제 경로는 `moraleStep`. `MoodApi` 계약(`src/sim/mood/types.ts:247-261`)과 `mood.test.ts:344-376,390-442`가 여전히 이 둘을 지킨다(래치 로직 `settleMood`는 공유라 그 부분만 간접 보호).
  - (중간) **월드 단계 효과 테스트 없음:** 사기 `work` 배율이 실제 작업 진행에 곱해지는지(`realtime.ts:196`), 사기 `fireRate`/`accuracy`가 사격에 반영되는지(`combatStep.ts:565-574`)를 검사하는 테스트가 없다(`grep domesticMultiplier|moraleEffect` 테스트 0건). 의무실 사기(+6, 20/h)도 월드 단계 테스트 없음(`inInfirmary` 테스트 0건).
  - (낮음) **밴드 이름과 config 행 수의 숨은 결합:** `getMoodBand`가 `MOOD_BANDS[length − 1 − index]`로 이름을 고른다(`src/sim/mood/mood.ts:107-110`). `effects`가 5행이 아니면 맨 위 단계가 `?? 'critical'`로 떨어진다. 둘을 묶는 config 테스트 없음.
  - (낮음) **세이브 가장자리:** `added = Math.min(kills.length, c.killCap − active.length)`(`src/sim/world/moodWorld.ts:115`). 세이브 검증은 `killUntilTicks` 길이를 제한하지 않아(`src/sim/world/saveEnvelope.ts:209`) 손상된 세이브에서 `active.length > killCap`이면 처치 즉시 가감이 음수가 될 수 있다. 요인 쪽은 cap 처리됨(`src/sim/mood/mood.ts:67`, 테스트 `mood.test.ts:312`).
  - (낮음) **명세에 없는 해석:** `mealMemoryByItem.mushroom → ateRawFood`(`src/data/moodConfig.ts:50`). R4-03은 "생 벼·생 고구마"만 적음(`docs/spec/autonomy.md:41`). R3 1B 커밋 `4cbb8b2`에서 들어옴.
  - (낮음) **수치 이중 고정:** 래치 `{20, 25}`가 `mood.test.ts:67`과 `autonomy.test.ts:25` 두 곳에 고정됨(규칙: 한 곳). `autonomy.test.ts:434-447`은 기대값 56/68/60을 config에서 유도하지 않고 숫자로 적음.
  - (낮음) **낡은 문구:** `types.ts:2-4,39`("16 week-2 factors"), `:256`("needsMood-bucket"), `mood.ts:48-49`(본문 없는 MOOD-13 주석), 테스트 제목 `mood.test.ts:70,109`("15 factors… 3 bands"), `moodWorld.test.ts:150`("hourly update in the needsMood bucket") — 본문은 R4로 고쳐졌으나 제목·주석이 옛것. `MoodBand` 타입 순서도 주석("highest first")과 다름(`types.ts:91`).
  - (낮음) **죽은 config 키:** `hourlyOffsets.needsMood`(`src/data/worldConfig.ts:44`)를 `isHourlyDue`로 부르는 곳이 없다(`isHourlyDue` 호출은 temp·food·storyteller뿐 — `step.ts:294,301`, `combatStep.ts:753`).
  - (낮음) ARCH-18 종류 이름 분기: `inInfirmary`가 `kind === 'medicalBed'`로 판정(`src/sim/world/moodWorld.ts:44`).
  - (낮음) 출력 수집 배열 `events.push`(`src/sim/world/moodWorld.ts:133`) — 월드 공통 패턴이라 위반으로 보지 않음(해석).
  - 비결정·전역 가변 상태·`Math.random`: 없음. 난수 미사용(옛 mood.md §7과 동일).
  - 세이브: `moodById`는 `mood`(0~100 유한수)·`criticalLatched`·기억 6키(null|uint32)를 검사(`saveEnvelope.ts:224-235`), `moraleEvents`도 검사(`:208-210`). NaN/Infinity는 `gauge`에서 걸러짐(`:206`). 양호.
  - R4 이후 이 파일들은 PR #69(R6~R8, 독립 검수 생략)에서 건드리지 않았다(`git log -- src/sim/mood src/sim/world/moodWorld.ts src/data/moodConfig.ts` 마지막 = `52e7268` "개편 R4 독립 검수 지적…").

### 판정: 손봐서 옮김 — 순수 도메인(요인 표·목표·래치·`moraleStep`·`moraleEffect`)은 거의 그대로 살릴 수 있다. 월드 연결(`advanceMorale`, 바닥 취침 기억)은 이전 스냅샷 비교에 기대고 있어 이벤트/상태 기반으로 다시 짜야 하고, 틱 단위 상수를 초 단위로 바꿔야 한다. 죽은 옛 함수는 버린다. 사격·명중·전투 이벤트 요인은 경계로만 남긴다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱:
  - 25틱 수렴 주기·offset 10: `src/sim/world/moodWorld.ts:105,131`, `src/data/worldConfig.ts:46`. `moraleStep`은 `updateTicks / ticksPerGameHour` 시간 비율로 계산하므로(`src/sim/mood/mood.ts:182`) "주기 초 / 게임 1시간 초"로 바꾸면 그대로 쓸 수 있다.
  - 게임 시간 → 틱 변환: 기억 길이 `hours × ticksPerGameHour`(`mood.ts:43`), 열기 `heatHours`·승리 `victoryHours`(`moodWorld.ts:111,120`), 최근 재능 1h(`recentlyWorked`, R4-07 "375 미만" `docs/spec/autonomy.md:109`). 새 엔진은 초 단위라 "게임 1시간 = 몇 초"가 config에 있어야 한다(아직 없음).
  - 저장된 값이 절대 틱(10TPS 기준)이다: `memoryUntilTick.*`, `killUntilTicks`, `commanderUntilTick`, `victoryUntilTick`. 새 엔진에선 어느 시계(`colonyTick`/`tick`)의 값인지 정해야 한다.
- RNG 스트림: 없음(구판도 없음). 새 스트림 불필요.
- 전투 중 콜로니 시계 정지 (해석):
  - real 쪽 후보: 사격·명중 배율 조회(전투 중 매 사격), 전투 이벤트 즉시 가감(적 처치·지휘관·승리·동료 다운) — 전투 중 일어나는 사건이라 real 시계 이벤트 처리가 자연스러움.
  - colony 쪽 후보: 식사·수면 기억 만료, 배고픔·피로·영양실조 요인, 재능(최근 1h 작업) — 원천 시스템이 colony 시계.
  - 충돌 지점: 수렴(`moraleStep`)과 열기(5h) 만료를 어느 시계로 돌리느냐에 따라 "전투 내내 사기가 움직이는가"가 달라진다. 지금은 전투 중에도 25틱마다 수렴한다. → 디렉터 결정 필요(아래).
- 명령/이벤트화:
  - 플레이어 직접 명령 없음(정착민 활동 정책 `요양`은 R4-01 별개 시스템).
  - 내보내는 이벤트: `moodCritical {colonistId, mood}`(`src/sim/world/types/events.ts:169`, 발행 `moodWorld.ts:133`) → `GameEvent` 후보 `morale.critical`.
  - 받는 이벤트(경계): `enemyKilled{kind}`, `raidEnded`(`moodWorld.ts:106-107`). 정착민 다운/기상은 지금 `lifeById` 비교로 감지(`:108,128`) → 새 엔진에선 다운/기상 이벤트나 "지난번 다운 수" 상태가 필요.
- 저장 형식: `MoodState`·`MoraleEvents` 모두 숫자·불리언·null·배열이라 JSON-plain OK. `MoodFactorInput.morale?`는 입력 전용(저장 안 됨). `floorSleepers`의 `Set`(`moodWorld.ts:140-149`)은 틱 안 임시값이라 저장 문제 없음. `memoryUntilTick`은 6키 모두 항상 존재(null 허용) — 새 엔진 `canonicalJson`은 `undefined`만 금지하므로 그대로 가능.
- 순수 함수 → 제자리 mutate 시스템 주의점:
  - `advanceMorale(before, world, …)`가 **틱 시작 world(`before`)와 틱 끝 world를 비교**해 동료 다운 변화를 즉시 반영한다(`moodWorld.ts:103,108,127-128`, 호출 `step.ts:358`). mutate 엔진에는 `before`가 없으니 다운/기상 이벤트를 받거나 직전 다운 수를 상태에 둬야 한다.
  - 바닥 취침 기억은 "틱 시작 시 잠자던 사람 Set"과 명령 적용 전 Set을 따로 잡는다(`step.ts:287,357,388-390`). 새 엔진에선 수면 종료 지점(수면 시스템·명령 핸들러)에서 직접 기록하거나 수면 종료 이벤트가 필요하다.
  - 변화 감지를 객체 동일성(`update.state !== state`, `recorded !== mood`, `next === mood`)으로 한다(`moodWorld.ts:134,174`, `actionLifeCook.ts:284`). mutate로 바꾸면 이 분기는 사라지고, 같은 객체 `toBe` 단언 테스트(`mood.test.ts:403,433,439-442`, `moodWorld.test.ts:157,162`)는 다시 써야 한다.
  - 기억 배타 규칙(호화식↔일반식, 개인 침실↔공용 침대)은 `recordMoodMemory` 한 곳에 있으니(`mood.ts:40-45`) 그대로 옮기면 된다.

### 테스트
- 그대로 쓸 것: `mood.test.ts`의 config 고정(`:62-132`, 제목만 수정), MOOD-16 마법 디버프 부재(`:134-186`), MOOD-01/02 상태·기억(`:194-221`), MOOD-10 요인 표(`:223-332`), MOOD-20 목표(`:335-342`), 밴드(`:378-388`); `autonomy.test.ts` `사기 5단계와 래치` config 고정(`:20-29`), `호화식과 생식은 공존…`(`:79-86`).
- 고쳐 쓸 것: `autonomy.test.ts` `한 주기마다 비대칭 수렴…`(`:59-66`, 초 단위로), 래치 테스트(`mood.test.ts:390-442`)를 `advanceMoodHour` 대신 실제 경로(`moraleStep`+`settleMood`)로, `autonomy.test.ts:434-447` 기대값을 config에서 유도하도록(전투 이벤트 경계라 형태는 보류).
- 다시 써야 할 것: `moodWorld.test.ts` 전체(18개 — 구 `step`/`run` 하니스·10TPS·25틱 전제), MOOD-21 `convergeMood` 테스트(`mood.test.ts:344-376`, 죽은 함수), `사격속도는 반올림…`(`autonomy.test.ts:67-72`, 죽은 함수 — 사격 쪽은 변동 구역 보류).
- 새로 필요(현재 없음): 사기 작업 배율이 실제 작업에 곱해지는지, 의무실 +6·20/h가 월드에서 걸리는지, 사기 사격·명중 배율이 전투에 들어가는지(전투 쪽은 설계 확정 뒤).

### 크기·위험: 작음 (도메인 ≈470줄 + 월드 179줄 + config 52줄, 연결부 ≈60줄) — 위험: 이전 스냅샷 비교(동료 다운·바닥 취침)를 이벤트로 바꾸다 즉시 가감 타이밍이 어긋나기 쉽고, 시계 배정(전투 중 수렴 여부)이 정해지지 않으면 기억 만료 단위를 못 정한다.

### 내정 → 전투 최소 인터페이스
(지금 코드가 실제로 쓰는 경계를 일반화한 목록. 설계 제안 아님.)
- 내정이 읽는 값: `isCombatActive(): boolean` (지금 `world.combat.raid !== null` — `moodWorld.ts:28`), `isPawnFighting(pawnId): boolean` (지금 징집 여부 `battleFormation.drafted` — `:28`, 사격 재능 판정용)
- 내정이 받는 이벤트: `enemy.killed { commander: boolean }` (지금 `enemyKilled.payload.kind` → `config.combat.enemies[kind].commander` — `:106,114`), `combat.won` (지금 `raidEnded` — `:107`), `pawn.incapacitated` / `pawn.recovered` (지금 `lifeById` 비교 — `:37-39,128`; 건강 도메인 쪽 값이지만 전투에서 주로 발생)
- 전투에 대해 내정이 기대하는 기록: 사격 사이클 완료 시 `workedSkillsById.shooting` 갱신(재능 요인 입력, `combatStep.ts:580-584`)
- 내정이 전투에 내주는 값: `getMoraleCombatModifiers(pawnId) → { fireRateMultiplier, accuracyAdd }` (지금 `moraleEffect(mood).fireRate/.accuracy` — `combatStep.ts:565,573-574`)

### 디렉터 결정 필요
1. 전투 중(콜로니 시계 정지 중) 사기 수렴·기억 만료·열기(5h) 만료를 계속 돌릴지 멈출지. 지금 구판은 전투 중에도 25틱마다 수렴한다(`moodWorld.ts:105`).
2. 새 엔진의 "게임 1시간 = 몇 초"(기억 18h/24h, +12/h·−8/h·+20/h, 열기 5h, 최근 재능 1h를 옮기려면 필요).
3. 사기 → 사격속도·명중 연결, 전투 공용 이벤트 요인(처치 열기·지휘관·승리·동료 다운)을 새 전투 설계에서 유지할지(변동 구역 — 현재 값만 기록).
4. 생식 기억에 버섯을 넣은 것(`moodConfig.ts:50`)이 명세 문구에 없음 — 확인 필요.
5. 사기 작업 배율이 치료(`tendWork`)·간호 급식에는 안 걸리는 현재 동작을 유지할지(명세 "작업"의 범위가 적혀 있지 않음).

---

## ⑤ 전용방(기능실) 4종 — 구 저장소 이름: 방 판정 `computeRooms`(MAP-40), 방 메타 `functionalRooms`/`DerivedRoomMeta`(MAP-100), 역할 `FunctionalRoomRole` = `'kitchen' | 'bedroom' | 'infirmary' | 'lab' | 'none'`, 설비 역할 `roomFixture`, 침대 선택 `availableBed`/`selectBed`
- 범위: 내정 코어 목록 대상 (방 메타의 조명 필드와 실내등은 변동 구역 경계)

### 4종과 보상 (실제 코드 기준)
| 명세 이름 | 코드 역할 | 성립 조건 (`classifyFunctionalRoom`, `src/sim/map/functionalRooms.ts:3-17`) | 보상 (코드) |
|---|---|---|---|
| 전용 주방 | `kitchen` | 실내 + 전 타일 바닥 + 공조기 제외 핵심 설비 중 화로(`electricStove`) ≥1, 핵심 설비가 전부 "보호된 화로" 또는 냉동 랙(`freezerRack`, 보호 불필요) (`:7-11`) | 조리 속도 ×(1+0.3) (`src/sim/food/food.ts:160-162`, `src/data/foodConfig.ts:92`, 판정 `src/sim/world/farmFood.ts:97-100`, 적용 `src/sim/world/actionLifeCook.ts:295-`) · 호화식은 주방 화로에서만 (`src/data/foodConfig.ts:64`, `src/sim/food/food.ts:148`) |
| 개인 침실 | `bedroom` | 핵심 설비가 정확히 일반 침대 1개, 보호됨 (`:12-13`) | 침대에서 휴식 100으로 깨면 `privateBedroom` +10(18h) 기억, 공용 침대는 `wellRested` +5 — 서로 배타 (`src/sim/world/actionLifeCook.ts:276-286`, `src/sim/mood/mood.ts:41-42`, `src/data/moodConfig.ts:13,20`) · 건강한 수면 침대 선택에서 우선 (`src/sim/world/bedWorld.ts:29-30`, `src/sim/world/autonomy.ts:4-8`) |
| 전용 의무실 | `infirmary` | 핵심 설비가 전부 병원 침대(`medicalBed`, 복수 허용), 전부 보호됨, 일반 침대 금지 (`:12,14`) | 회복 8 HP/h(일반 병원 침대 5) (`src/sim/world/step.ts:85-88`, `src/data/healthConfig.ts:63-64`) · 다운/요양 중 그 침대 위면 사기 +6, 상승 수렴 20/h (`src/sim/world/moodWorld.ts:41-46,69,130-131`) · 환자 침대 선택 1순위 (`bedWorld.ts:30`, `autonomy.ts:5-7`) |
| 전용 연구실 | `lab` | 핵심 설비가 전부 연구대(`researchBench`), 전부 보호됨 (`:12,15`) | 연구 속도 ×1.25 (`src/sim/research/research.ts:82-88`, `src/data/researchConfig.ts:114`, 판정 `src/sim/world/researchWorld.ts:14-25`) |

- 공통: 실내(`indoor`) 아님·바닥 미완이면 `none`(`:4`), 공조기(`hvac`)는 핵심 설비에서 뺌(`:5`), 공조기 말고 핵심 설비가 없으면 `none`(`:6`), `other`(창고 랙·버섯 랙·발전기·배터리·배전반·사물함·레이더·중계기 등 `roomFixture` 없는 건물)이 있으면 `none`.
- "보호" = 그 설비 점유 칸 전체의 잔열(`thermalBuffer.values`) > 0 (`functionalRooms.ts:42,47-50`). 즉 **공조기 가동(전력)이 끊겨 잔열이 다 빠지면 기능실이 풀린다**(테스트 `src/sim/world/realtime.test.ts:434-450`).
- 전선(`wire`)은 구조물이라 설비로 세지 않음(공존 허용 — 명세 `docs/spec/realtime.md:49`). 방벽·성문은 `roomBoundary: false`(`src/data/buildConfig.ts:71`)라 방을 나누지 않음.
- 명세에 있으나 미구현: `medicineRefining`의 **멸균 바닥**(전용 의무실 추가 회복 보너스, `docs/spec/autonomy.md:103`)은 연구 해금 예정 키(`sterileTile`, `src/data/researchConfig.ts:99`)만 있고 효과 코드 없음(`grep sterile` 결과).
- 침대 "배정": **고정 소유 개념이 없다.** 잘 때마다 후보를 다시 고르고 `reservations['bed:<id>']`로 잠근다(`src/sim/world/needsWorld.ts:277-283`). 건강한 수면은 병원 침대 제외 → 전용(침실) → 거리 → id 순, 환자(`요양`)는 병원 침대 → 전용(의무실) → 거리 → id 순(`autonomy.ts:4-8`). 명세 순서(`docs/spec/autonomy.md:45`)와 일치.

### 위치
- 파일:
  - `src/sim/map/rooms.ts` (117) — MAP-40 방 판정: 경계 표시 → 가장자리에서 실외 Flood Fill → 남은 칸을 row-major 순서로 방 번호 매김 → 지붕 비율로 실내 판정 → 닫힌 문 목록
  - `src/sim/map/functionalRooms.ts` (68) — MAP-100 기능실 분류와 방 메타(실내·타일 수·바닥·대표 타일·전력망·등 수·조명 부하·역할)
  - `src/sim/world/bedWorld.ts` (34) — 대피 구역 안 길찾기 격자(`careNav`), 침대 후보 수집(`availableBed`)
  - `src/sim/world/autonomy.ts:4-8` — `selectBed` 정렬
  - 연결 지점: `src/sim/world/step.ts:172-260`(dirty 플래그 → 방 재계산·`roomFormed` 이벤트·`deriveRooms`), `src/sim/world/realtime.ts:24-69,184-188`(방 메타 재계산: 공조 dirty·수동 OFF·잔열 활성 비트 변화), `src/sim/temp/hvac.ts:110-118`(`findFormedRooms`), `src/sim/map/buildings.ts:164-172`(건물 완공·철거 시 dirty 플래그), `src/sim/map/structureHealth.ts:147,278`(파괴·지붕 붕괴 시 room 플래그), `src/sim/world/save.ts:181-195,226-262`·`src/sim/world/saveCodec.ts:103-131`(저장 제외·로드 시 재구축)
  - 보상 소비처: `src/sim/world/farmFood.ts:97-100`, `src/sim/world/actionLifeCook.ts:276-286`, `src/sim/world/step.ts:85-88`, `src/sim/world/moodWorld.ts:41-46`, `src/sim/world/researchWorld.ts:23-24`, `src/sim/world/bedWorld.ts:29-30`
- 주요 함수·타입: `computeRooms` (`src/sim/map/rooms.ts:4`), `classifyFunctionalRoom` (`src/sim/map/functionalRooms.ts:3`), `computeFunctionalRooms` (`:19`), `deriveRooms` (`src/sim/world/realtime.ts:34`), `findFormedRooms` (`src/sim/temp/hvac.ts:113`), `availableBed` (`src/sim/world/bedWorld.ts:15`), `selectBed` (`src/sim/world/autonomy.ts:4`), 타입 `FunctionalRoomRole`·`RoomFixture`·`DerivedRoomMeta`·`FunctionalRoomCache` (`src/sim/map/types/structures.ts:282-294`), `FunctionalRoomApi` (`src/sim/map/types/api.ts:569-575`), `MapState.roomIdByTile: Int32Array`·`rooms`·`enclosedDoors` (`src/sim/map/types/state.ts:83-86`), `BedCandidate` (`src/sim/world/types/entities.ts:125-130`)
- config: `src/data/mapConfig.ts:98-99` `rooms.indoorRoofRatio 0.75`; `src/data/buildConfig.ts` `roomBoundary`(벽 `:108`, 문 `:119`, 방벽 기본값 `false` `:71`), `roomFixture`(창고 랙 `other` `:217`, 냉동 랙 `:227`, 버섯 랙 `other` `:236`, 공조기 `:301`, 화로 `:319`, 연구대 `:334`, 침대 `:349`, 병원 침대 `:364`); 보상 수치 `src/data/foodConfig.ts:64,92`, `src/data/moodConfig.ts:12-13`, `src/data/healthConfig.ts:63-64`, `src/data/researchConfig.ts:114`; 조명(변동 구역) `src/data/powerConfig.ts:41` `tilesPerLamp 25, powerPerLamp 4`
- 맵 크기: `src/data/mapConfig.ts:29-30` `width 120, height 90`. **방 판정 코드는 크기를 하드코딩하지 않는다**(`map.width`/`map.height`만 읽음 — `rooms.ts:5-7`). 다만 "실외 = 격자 가장자리의 비경계 칸에서 Flood Fill로 닿는 칸"이라는 정의(`rooms.ts:45-69`)라 **사각형 격자와 그 테두리를 '바깥'으로 본다는 가정**이 박혀 있다. 테스트 하나가 120×90 생성 맵을 씀(`src/sim/map/rooms.test.ts:107-`).
- 테스트:
  - `src/sim/map/rooms.test.ts` (8개) — MAP-40 순수 함수
  - `src/sim/world/realtime.test.ts` 중 3개: 분류기(`:269-283`), 충전·잔열로 연구실 성립/수동 정지 해제(`:434-450`), ARCH-18 설비 역할 설정 우선(`:495-506`)
  - `src/sim/world/researchWorld.test.ts` (4개, 연구실 보너스 `:63-69`)
  - `src/sim/food/food.test.ts` FOOD-55 (`:114`, `:309-312`, `:355`), `src/sim/world/foodLogistics.test.ts:699`(주방 없으면 호화식 안 함)
  - `src/sim/world/autonomy.test.ts:88-98`(`selectBed` 순서), `:338-350`(평시 수면은 병원 침대 제외), `:285-288`(연구실 배율 — 순수 함수)
  - `src/sim/health/health.test.ts:131`(회복 수치 고정)
- 명세: `docs/spec/realtime.md` MAP-100(`:45-51`), 해석(R2)(`:85` "해당 종류 모두의 점유 칸 전체가 보호"), 검수 보완(`:93`); `docs/spec/map.md` MAP-40(`:213`)·MAP-41(`:216`)·MAP-42(`:217`); `docs/spec/foodLogistics.md` FOOD-55(`:138-142`); `docs/spec/autonomy.md` R4-03 §4-2 의무실(`:43-47`)·R4-06 연구실(`:104`)·R4-07(`:113` "전용실은 realtime.md의 기능실 판정을 재사용"); `docs/pocket_rim_overhaul_lock.md` 대원칙 6(`:25-27`)

### 의존
- 다른 도메인:
  - 공조/잔열(temp): `thermalBuffer.values`(보호 판정 입력 `functionalRooms.ts:42,47`), 방 메타 재계산 트리거가 공조 dirty 플래그·잔열 활성 비트 변화에 걸려 있음(`realtime.ts:46-53,184-188`)
  - 전력망(power): `powerGrid.netByTile`(방 메타 `powerNetId`, `functionalRooms.ts:34-38`)
  - 건설(map): `roomBoundary`·`roomFixture` 속성, 바닥·지붕 구조물, dirty 플래그(`buildings.ts:164-172`). 침대·병원 침대는 `passable: true`라 완공 시 `room` 플래그를 안 켜고 `hvac` 플래그만 켠다 → 기능실 역할 갱신이 **공조 dirty 경로(`step.ts:293` → `refreshCoverage`)에 얹혀** 있다.
  - 식량·사기·건강·연구: 위 보상 표
  - 경로(pathfinding): `availableBed`가 후보 침대마다 `findPathToAny`로 거리 계산(`bedWorld.ts:27`)
- UI/렌더: `src/ui/powerTemp.test.ts`·`src/ui/act1WrapUi.test.ts`·`src/ui/needsFood.test.ts`·`src/render/gl/glRenderer.test.ts`가 `functionalRooms`를 참조(보호 렌즈·조명 표시 — 이번 조사에서 본문은 안 봄). `roomFormed` 기록장 문구 `src/ui/i18n/ko/world.ts:206`.
- 변동 구역 경계:
  - **조명:** 방 메타에 `lampCount`·`lightPowerDraw`·`powerNetId`가 같이 계산됨(`functionalRooms.ts:54-63`) → 실내등 부하·전투 소등(`src/sim/power/balance.ts:227,398`), `roomLights`를 방 번호가 바뀌어도 대표 타일로 이어 붙임(`realtime.ts:34-45`, 저장 `saveCodec.ts:103-106`), 어둠 작업 배율(`realtime.ts:192-197`).
  - **대피 구역:** 습격 중 대피 구역이 있으면 침대 후보를 그 구역 안 길로만 찾음(`bedWorld.ts:7-13`, `getEvacuationZone`).
  - **구조물 파괴:** 전투로 벽·문이 부서지거나 지붕이 무너지면 `room` 플래그 → 방 재계산 → 기능실이 풀릴 수 있음(`structureHealth.ts:147,278`).
  - 전투 → 방 메타 직접 의존은 그 밖에 없음(방벽은 방 경계가 아님 — `buildConfig.ts:71`).

### 건강
- 등급: **B** — Flood Fill·분류는 명세와 맞고 순수·결정적이며 분류기 테스트도 있다. 그러나 보상 연결(침실 기억·의무실 회복/사기)은 월드 단계 테스트가 없고, 역할 갱신이 공조 플래그에 기대며, 죽은 방 관련 함수가 하나 있다.
- 발견:
  - (중간) **보상 연결 테스트 없음:** 개인 침실 → `privateBedroom` 기억(`actionLifeCook.ts:279-280`) 테스트 0건(`grep privateBedroom|bedroom` 테스트는 키 목록·분류기뿐). 전용 의무실 → 8 HP/h(`step.ts:86-88`)·사기 +6/20h(`moodWorld.ts:41-46`)도 월드 단계 테스트 0건. `privateBedroom ↔ wellRested` 배타(`mood.ts:42`)도 테스트 없음. 주방·연구실은 순수 함수 + 일부 월드 테스트 있음.
  - (낮음) **역할 갱신이 공조 dirty에 얹힘:** 통과 가능한 설비(침대·병원 침대 등) 완공은 `room` 플래그를 안 켜고 `hvac`만 켬(`buildings.ts:164-172`). 기능실 재분류는 `refreshCoverage`(`realtime.ts:46-53`)가 `dirtyFlags.hvac`일 때 해 준다. 동작은 하지만 "방 메타 갱신 = 공조 갱신"이라는 숨은 결합이다(명세는 "바닥·설비·방·망·보호 경계 변화에 맞춰 갱신" — `docs/spec/realtime.md:50`).
  - (낮음) **죽은 코드:** `getStoveHygiene`(`src/sim/food/food.ts:165-195`)는 "RES-21 연구대 오염 판정용으로 남김"이라 적혀 있으나(`food.ts:4`) R4-06에서 오염 감점이 삭제됐고 호출처가 없다(계약 확인용 `_hygiene` `:208`만).
  - (낮음) ARCH-18 종류 이름 분기: `bed.kind !== 'bed'`·`'medicalBed'`(`bedWorld.ts:20-21`), `bed?.kind === 'medicalBed'`(`step.ts:86`), `kind === 'medicalBed'`(`moodWorld.ts:44`). 분류기 자체는 설정의 `roomFixture` 역할을 읽음(테스트 `realtime.test.ts:495-506`).
  - (낮음) 성능: `availableBed`가 후보 침대마다 경로 탐색(`bedWorld.ts:27`), 대피 중엔 매번 `Uint8Array` 새로 만듦(`:10`). 침대 수가 적어 지금은 문제 아님(해석).
  - (낮음) 방 번호는 재계산 때마다 row-major 첫 칸 순으로 다시 매겨진다(`rooms.ts:71-107`). 방 번호를 키로 쓰는 캐시(`functionalRooms`, `roomLights`)는 재계산 때 대표 타일로 다시 잇는다(`realtime.ts:34-45`). 방 번호를 저장 상태에 들고 있는 곳은 없음(확인 범위 내).
  - 명세 일치: 실내 0.75, 바닥 전부, 핵심 설비 보호, 공조기·전선 허용, 주방 냉동 랙 허용, 침실 침대 1개, 의무실 병원 침대 ≥1(일반 침대 금지), 연구실 연구대, 그 외 `none` — 모두 일치(`functionalRooms.ts:3-17` ↔ `docs/spec/realtime.md:47-50`, `docs/spec/foodLogistics.md:140-142`).
  - 하드코딩 수치·`Math.random`·전역 가변 상태: 없음. Flood Fill 순서 고정(상·좌·우·하, row-major — `rooms.ts:9-21,75`)이라 결정적.
  - 세이브: 방 캐시·기능실·조명 캐시는 저장하지 않고 로드 때 다시 만든다(`saveCodec.ts:111-131`, `save.ts:212-262`). 조명 재점등 시각만 대표 타일 키로 저장(`saveCodec.ts:103-106`). 양호.
  - R4 이후 PR #69에서 이 파일들은 안 바뀜(`git log -- src/sim/map/rooms.ts src/sim/map/functionalRooms.ts src/sim/world/bedWorld.ts` 마지막 = `4234fbc` R4).

### 판정: 손봐서 옮김 — `computeRooms`·`classifyFunctionalRoom`·`selectBed`는 파일을 거의 그대로 옮길 수 있는 순수 함수다. 다만 결과가 typed array이고, 재계산을 dirty 플래그·공조 갱신 경로에 맡기고 있으며, 방 메타에 조명 필드(변동 구역)가 섞여 있어 연결부·저장 형식·갱신 시점을 고쳐야 한다. 보상 4종은 각 소비 시스템(조리·수면 기억·회복·연구)으로 옮길 때 같이 붙인다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 방 판정·분류 자체는 틱 주기 가정이 없다(변경 시 재계산). 간접적으로 잔열 활성 비트 변화가 25틱 offset 5(`runThermal`, `step.ts:298`)에서만 일어나므로 "공조가 꺼진 뒤 기능실이 풀리는 시점"이 25틱 층에 묶여 있다(`realtime.ts:184-188`). 보상 수치는 시간당(HP/h, 회복 수렴 /h) 또는 배율이라 초 단위 환산만 필요.
- RNG 스트림: 없음.
- 전투 중 콜로니 시계 정지 (해석): 방 판정은 시계와 무관(맵 변화 때 계산)이라 어느 시계에도 안 묶어도 된다. 보상 소비처는 원천 시스템을 따른다 — 조리·연구·수면 기억은 colony 후보, 의무실 회복은 회복 시스템의 시계를 따름(새 엔진 규약은 "출혈 = real"만 명시, 회복은 미정).
- 명령/이벤트화: 플레이어 진입점은 직접 없음(건설·철거·바닥·지붕·설비 ON/OFF 명령이 dirty를 일으킴). 이벤트: `roomFormed {roomId, tileCount, x, y}`(`src/sim/world/types/events.ts:102`, 발행 `step.ts:208-219`) → `GameEvent` 후보 `room.formed`. 기능실 역할이 생기거나 풀릴 때 내는 이벤트는 **지금 없음**(사실).
- 저장 형식(JSON-plain):
  - `MapState.roomIdByTile: Int32Array`(`src/sim/map/types/state.ts:83`), 계산 안의 `Uint8Array`/`Int32Array`(`rooms.ts:23,46-47,72`), 입력 `thermalValues: Float32Array`·`netByTile: Int32Array`(`src/sim/map/types/api.ts:573-574`). 새 엔진은 `hashWorld`가 world 전체를 `canonicalJson`으로 해시하고 typed array에서 throw한다(`night-machine/src/core/serialize.ts:117-143`). 지금 엔진 `World`에는 "해시·저장에서 빠지는 파생 캐시 칸"이 없다(`night-machine/src/core/types.ts:38-48`). → (해석) 방 캐시를 `number[]`로 state에 두거나(10,800칸) world 밖 재구축 캐시로 둘지 엔진 쪽에서 정해야 한다(아래 "조사하지 못한 것/메인 세션 판단" 참고).
  - `functionalRooms`는 숫자 키 `Record`라 JSON은 가능하나(키가 문자열로 바뀜) 파생값이라 저장 대상 아님. 분류 중 임시 `Map`(`functionalRooms.ts:24`)·`deriveRooms`의 `Map`(`realtime.ts:36`)은 지역 변수라 문제 없음.
- 순수 함수 → 제자리 mutate 시스템 주의점: `computeRooms`는 새 배열을 반환하는 순수 함수로 두고 "방 시스템"이 dirty일 때 호출해 캐시만 덮어쓰면 된다. 구판은 "한 번 만든 배열은 제자리 수정 금지, 변경 시 새 배열"(MAP-42 `docs/spec/map.md:217`) 규칙과 객체 동일성으로 변화 감지를 하므로(`realtime.ts:184-188`의 `thermalBuffer !== world.thermalBuffer`), mutate 엔진에선 명시적 dirty 플래그가 필요하다. `roomFormed`는 재계산 전 스냅샷(`prev`)과 비교해서 내므로(`step.ts:204-219`, `hvac.ts:113-118`) 재계산 직전 복사본이 있어야 한다.

### 테스트
- 그대로 쓸 것: `rooms.test.ts`의 MAP-40 순수 테스트 7개(`:21-105`, 맵 테스트 헬퍼만 맞춤), `realtime.test.ts:269-283` 분류기, `:495-506` 설정 역할 우선, `food.test.ts` FOOD-55 순수(`:309-312`, `:355`), `autonomy.test.ts:88-98` `selectBed`, `autonomy.test.ts:285-288` 연구실 배율.
- 고쳐 쓸 것: `researchWorld.test.ts`(4개, 월드 하니스), `foodLogistics.test.ts:699`, `autonomy.test.ts:338-350`(월드 하니스·대피 구역 경계).
- 다시 써야 할 것: `rooms.test.ts:107-114`(구 120×90 맵 생성기 의존), `realtime.test.ts:434-450`(배터리·공조·잔열·명령이 얽힌 월드 테스트 — 공조/전력 이식 후).
- 새로 필요(현재 없음): 개인 침실 기억, 전용 의무실 회복·사기, 설비 완공 후 역할이 다음 틱에 갱신되는지(공조 플래그 경로).

### 크기·위험: 작음 (`rooms.ts` 117 + `functionalRooms.ts` 68 + `bedWorld.ts` 34 + `selectBed` 5 + 연결부 ≈120줄) — 위험: "보호 = 공조 잔열 > 0" 조건 때문에 공조·전력(일부 변동 구역)을 먼저 옮기지 않으면 기능실이 하나도 성립하지 않고, typed array 캐시의 저장 방식을 엔진에서 먼저 정해야 한다.

### 내정 → 전투 최소 인터페이스
(지금 코드가 실제로 쓰는 경계를 일반화한 목록. 설계 제안 아님.)
- 내정이 읽는 값: `evacuationZone(): TileIndex[] | null` 또는 `isTileSafe(tile): boolean` (지금 `getEvacuationZone` — `bedWorld.ts:8`)
- 내정이 받는 신호: `map.structureChanged`(벽·문 파괴, 지붕 붕괴 → 방 재계산; 지금 `dirtyFlags.room` — `structureHealth.ts:147,278`)
- 조명 쪽(변동 구역)이 방에서 읽어 가는 값: `roomIndoor`, `roomTileCount`, `roomPowerNet`, `roomFirstTile`(지금 `DerivedRoomMeta`의 `indoor`·`tileCount`·`powerNetId`·`firstTile`, 그리고 `lampCount`·`lightPowerDraw` — `functionalRooms.ts:55-63`). 내정 작업 속도가 조명에서 읽는 값: `isTileLit(tile, hour): boolean`(지금 `roomLights[room].powered` — `realtime.ts:192-197`)

### 디렉터 결정 필요
1. 기능실 4종(주방·침실·의무실·연구실)과 각 보상(조리 +30%·호화식 해금 / 사기 +10 / 회복 8 HP/h·사기 +6·20/h / 연구 +25%)을 새 게임에서 쓸지.
2. 기능실 성립 조건에 "핵심 설비 칸의 공조 잔열 > 0"이 들어 있다는 사실 — 새 게임의 공조·전력 설계에서 이 조건을 유지할지.
3. 방 판정의 '바깥'이 "사각형 격자 테두리에서 Flood Fill로 닿는 칸"으로 정의돼 있다는 사실(`rooms.ts:45-69`) — 새 게임 기지 격자에서 이 정의를 그대로 쓸지(판단은 하지 않음, 사실만 기록).
4. 멸균 바닥(전용 의무실 추가 보너스, `medicineRefining`)은 명세에만 있고 구현이 없다 — 가져갈지.
5. 침대 고정 소유(배정) 개념이 없고 잘 때마다 고른다는 현재 동작을 유지할지.

---

## 조사하지 못한 것 (정직하게)
- 테스트를 실제로 돌리지 않았다(공통 지시: 전체 테스트는 메인 세션). 위 "테스트 없음" 판단은 `grep` 기반이다(함수·키 이름 검색). 간접 경로로 검사하는 테스트가 이름 없이 있을 가능성은 남는다.
- UI 쪽(`src/ui/powerTemp.test.ts`, `src/ui/act1WrapUi.test.ts`, `src/ui/needsFood.test.ts`, `src/render/gl/glRenderer.test.ts`)의 `functionalRooms` 사용 본문은 읽지 않았다.
- `combatStep.ts`의 사격 경로는 사기 값이 들어가는 줄(`:565-574`)만 확인했고, 변동 구역이라 그 밖은 건강 평가하지 않았다. `src/sim/combat/types.ts:1214-1215` 계약 주석은 "`fireRatePenalty <= 0`이면 기본 cycleTicks"라 적혀 있는데 구현(`fsm.ts:95`)은 음수(사기 신남 +15%)에도 공식을 그대로 적용해 연사가 빨라진다 — 주석과 구현이 다르다는 사실만 기록(변동 구역 — 보류).
- `src/sim/world/needsWorld.ts`의 수면 시작 판단 전체, `colonistRestKind`, 의무실 회복이 `advanceHealth` 안에서 어떻게 쓰이는지(`src/sim/health/**`)는 이번 범위 밖이라 연결 줄만 봤다.
- 공조 잔열(`thermalBuffer`)과 전력망(`netByTile`)의 typed array 저장·재구축은 ⑤의 입력이지만 그 시스템 자체는 보지 않았다(다른 카드 담당으로 봄).
- 메인 세션 판단 거리(디렉터 결정 아님, 엔진 쪽): 새 엔진 `World`에 해시·저장에서 빠지는 파생 캐시 칸이 없다(`night-machine/src/core/types.ts:38-48`, `serialize.ts:12-38`). 방 캐시·잔열·전력망 같은 구판 typed array 파생값을 (a) plain 배열로 state에 넣어 해시에 포함할지, (b) world 밖 재구축 캐시로 둘지 정해야 ⑤를 옮길 수 있다. (해석) 이건 게임 설계가 아니라 엔진 규약 문제라 디렉터 목록에서 뺐다.

