# T_tests — PR #69(`77409c6`, 부모 `0c7f38f`) 테스트 단언 약화 판정

## 요약
- 판정 대상 22개(수정된 테스트 21개 + 헬퍼 `src/sim/world/testHelpers.ts`)를 **하나도 빠짐없이** 판정했다. 결과: **정상 21 · 의심 1 · 약화 0**.
- **의심 1건 = `src/sim/world/combatWorld.test.ts`**. 기존 단언은 바뀐 것까지 모두 같은 PR의 명세에 근거가 있다. 다만 새로 넣은 테스트 `the hunt field is cached …`(`combatWorld.test.ts:969`)의 핵심 단언이 `if` 안에 들어 있어(`:978`), 조건이 거짓이면 아무것도 확인하지 않고 통과할 수 있다(경미).
- 지워진 테스트 0개, 지워진 파일 0개. 이름이 바뀐 `it` 10개(storyteller 4 · combatWorld 2 · combatScreen 4)는 모두 같은 규칙을 새 명세에 맞춰 다시 쓴 것이다. `skip`/`only`/`todo`/`fails` 추가 0건, 스냅숏 변경 0건, 기존 테스트의 타임아웃 증가 0건, vitest 설정이나 `package.json`의 test 스크립트 변경 0건.
- 기대값이 바뀐 곳은 모두 같은 PR의 명세·설정 변경과 짝이 맞는다(`STY-70`~`79`, `MAP-127`/`128`, `CMB-100`~`103`, `WLD-230`/`246`~`249`/`280`, `WRP-20`/`21`/`44`, `CMB-37` R8 정정, `CMB-80`~`82`). 범위 단언을 정확값으로 바꾼 곳(STY-20 → STY-72)과, 동치 비교 테스트를 새로 넣은 곳(fortWorld)도 있어서 전체적으로는 강화 쪽이다.
- 참고(메인 세션 기록 `(세션 임시 폴더 — 보존 안 됨)`): test1~3과 typecheck가 모두 exit 0이었다. 나는 테스트를 직접 돌리지 않았다.

## 판정표 (22행)

`it`·`expect` 수는 지시대로 `grep -cE '\b(it|test)(\.each)?\('`와 `grep -o 'expect('`로 셌다. `.test(` 정규식 호출 줄도 세어지므로 근사값이다. 실제로 늘거나 준 `it`은 요약 칸에 적었다.

| # | 파일 | +/− 줄 | it 전→후 | expect 전→후 | 바뀐 단언 요약 | 근거(명세/설정 규칙 ID, 경로:라인) | 판정 |
|---|---|---|---|---|---|---|---|
| 1 | `src/arch.test.ts` | +22/−0 | 34→38 (실제 새 it 3개, +1은 `.test(spec)` 줄) | 34→39 | 새 정적 검사 3개: `sim/assist` import 경계, `assistSettings` 류 심볼 0건, `outsideCitadelMask`는 `sim/orders` 안에서만 사용. 기존 단언 변경 없음 | `docs/spec/assist.md:258`(AST-07 폐기), `docs/spec/assist.md:268`(ARCH-01 경계), `docs/spec/orders.md:355`(ORD-83) | 정상(강화) |
| 2 | `src/render/gl/glRenderer.test.ts` | +42/−0 | 50→52 | 244→250 | 새 describe 2개: 방 실내등 블롭 수 = `lampCount`(불 꺼진 방은 0), 레버를 당기면 암전 효과 1개(수명 = `durationsMs.blackout`). `if (room === undefined) return;`(`:1054`)은 바로 앞 `expect(room).toBeDefined()`(`:1053`) 뒤의 타입 좁히기라서 헛통과하지 않는다 | `docs/spec/act1Wrap.md:30`(WRP-20), `:31`(WRP-21); `src/data/glRendererConfig.ts:347`, `src/data/juiceConfig.ts:80` | 정상(추가) |
| 3 | `src/render/look.test.ts` | +2/−1 | 41→41 | 188→188 | `BUILDING_KIND_IDS` 길이 11→12 | `docs/spec/map.md:458`(MAP-127 `oldWorldRelay`), `src/data/buildConfig.ts:430` | 정상 |
| 4 | `src/render/visuals.test.ts` | +5/−2 | 48→48 | 117→117 | ① Simple LOD 색 표에 `oldWorldRelay: '#9AA59A'` 추가(`:210`). 이 값은 `PALETTE.radarSimple`(`src/render/visuals/palette.ts:363`)과 같다 ② 모양으로 구분하는 검사에서 `oldWorldRelay`를 뺐다(`:376`, 전 `0c7f38f:…:373`) ③ `FIXED_KINDS` 길이 5→6(`:425`, 전 `:422`) | `docs/spec/map.md:458`(MAP-127 2×2). 그림은 레이더 것을 빌린다(`src/render/visuals/structures.ts:103`) | 정상(아래 "참고" 4) |
| 5 | `src/sim/combat/combatConfig.test.ts` | +17/−2 | 14→14 | 62→65 | 구조물 피해 표에 `ramStrike: 60` 추가. 적 표에 `siegeRam` 행 추가, 공통 루프에서는 `siegeRam`을 빼고(`:103`) 대신 6개 필드를 따로 고정(`:92`~`99`). `ammoPerShot > 0` 루프에서 `ramStrike`를 빼고(`:190`) `toBe(0)`·`usesShootingSkill false`를 따로 고정(`:191`~`192`) | `docs/spec/combat.md:517`(CMB-100), `:518`(CMB-101); `src/data/combatConfig.ts:142`, `:245` | 정상(아래 "참고" 5) |
| 6 | `src/sim/combat/fsm.test.ts` | +14/−0 | 22→23 | 53→56 | 새 it 1개: 흐름장 끝에서 표적이 없는 `approach` 적은 압박 규칙으로 넘어간다(`skirmish`/`assault`). 기존 `approach` 단언(`:87`)은 그대로 | `docs/spec/combat.md:199`(CMB-37 4번 "개편 R8 정정"), `docs/spec/act1Wrap.md:69`(디렉터 일괄 승인 — `CMB-37` 사냥 규칙) | 정상(추가) |
| 7 | `src/sim/map/generate.test.ts` | +10/−1 | 44→44 | 226→229 | 크기 표에 `oldWorldRelay: [2,2]`. `maxPerBase !== null` 목록에 `oldWorldRelay` 추가(`toEqual` 유지). `latchActivation` 종류 = `['oldWorldRelay']`, 전력 −100, 연구 `oldWorldRelay` | `docs/spec/map.md:458`(MAP-127 `[F −100]`, `maxPerBase 1`), `:459`(MAP-128); `src/data/buildConfig.ts:430`~`443` | 정상 |
| 8 | `src/sim/map/structureHealth.test.ts` | +2/−1 | 19→19 | 113→113 | 건물 체력 루프가 "모두 150"에서 "`oldWorldRelay`만 400, 나머지 150"으로 바뀜 | `docs/spec/map.md:458`(MAP-127 `maxHp [T 400]`), `src/data/buildConfig.ts:442` | 정상 |
| 9 | `src/sim/storyteller/storyteller.test.ts` | +301/−33 | 47→63 (+20/−4, 4개는 새 명세에 맞춘 재작성) | 135→186 | config 스펙 `toEqual`: `mtbDays` 6→4.5, `leadHours` 8→24, `radarLeadHours` 범위 → `signLeadHours 24`, `relay` 블록, 공성 계열, `maxUnits` 12→24. STY-20: 레이더 `h` 범위 단언 → **정확값** `toBe(signLeadHours*HOUR)`(`:333`, 전 `0c7f38f:…:294`~`295`). 방향 오라클 추가. STY-62 3개는 `GATE_DEPS`(리드 1h)를 쓴다(`:693`, 아래 "참고" 1). 새 it 16개(STY-70/74/76/77/78/79) | `docs/spec/storyteller.md:165`(STY-70), `:167`(STY-71), `:169`(STY-72), `:171`(STY-73), `:174`(STY-74), `:180`(STY-75), `:182`(STY-76), `:185`(STY-77), `:190`(STY-78), `:192`(STY-79), §7 난수표; `src/data/storytellerConfig.ts:24`·`29`·`34`·`37`·`64`·`68` | 정상(STY-20은 강화) |
| 10 | `src/sim/world/combatWorld.test.ts` | +90/−8 | 38→40 (+4/−2, 새 것 중 1개는 `for` 3회라 실행 수 +4) | 182→190 | ① 전리품 표에 `siegeRam` ② `buildCombatNav`: `exitFlow`가 이제 `null`이고 `ensureExitFlow`로 만든 흐름장이 즉시 계산한 것과 같다(`:324`~`325`, 전 `:308`). 키 목록에 `huntFlow` 추가 ③ 개시 배치: 기대 칸이 `entranceTiles` → `listRaidSpawnTilesForDirection(…,'north')`(`:664`, 전 `:645`) ④ 예고: 레이더 없음 `[detector]` → `[sign, detector]`, 꺼진 레이더 `[]` → `['sign']`(`:875`, 전 `:851`) ⑤ 새 사냥 테스트 4개. **그중 캐시 테스트의 핵심 단언이 `if` 안에 있다(`:978`)** | `docs/spec/combat.md` CMB-103(`:520`), `docs/spec/act1Wrap.md:51`(WRP-44 ① exitFlow는 첫 퇴각 때만), `docs/spec/world.md:1245`(WLD-247), `:1247`(WLD-249 `source:'sign'`), `docs/spec/combat.md:199`~`200`(CMB-37 사냥·`huntFlow` 캐시) | **의심(경미)** |
| 11 | `src/sim/world/fortWorld.test.ts` | +39/−2 | 27→29 | 104→108 | 새 동치 테스트 2개: `buildNav`의 passable/moveCost = `isTilePassable`/`1÷getTileSpeed`(모든 칸), 최적화한 exit 비트 = `classifyFortEdge==='blocked'`(모든 칸, `blockedSides > 0` 확인 포함). −2는 import 줄 | `docs/spec/act1Wrap.md:51`(WRP-44 ③ "같은 값 — `fortWorld.test` 동치 테스트") | 정상(강화) |
| 12 | `src/sim/world/gait.test.ts` | +2/−0 | 30→30 | 67→67 | `PlannedRaid` 픽스처에 필수 필드 `directions:['north']`, `relayWave:null` 추가(단언 변경 없음) | `docs/spec/storyteller.md:171`(STY-73), `:182`(STY-76) | 정상 |
| 13 | `src/sim/world/lockerHub.test.ts` | +136/−0 | 70→76 | 224→243 | 새 it 6개(레버 작업자를 의료 배정이 가로채지 않음 · 배고픈/의사 정착민이 방벽 위에서 해제됐을 때 작업이 뒤집히지 않음 · 대피 이동/플레이어 이동을 반납이 취소하지 않음 · 식사 중 부상자 즉시 해제) + 헬퍼 `edgeWaitRestarted`. 기존 단언 변경 없음. `runUntil`은 시간이 넘으면 throw한다(`testHelpers.ts:121`) → 마지막 줄 `runUntil(…)`도 실제 확인이다 | `docs/spec/world.md:729`(WLD-202 R8 정정), `:741`·`742`(WLD-205 R8 정정·정정 2), `docs/spec/act1Wrap.md:69`(디렉터 일괄 승인) | 정상(추가) |
| 14 | `src/sim/world/raidPreset.test.ts` | +16/−0 | 17→18 | 109→112 | 새 회귀 it 1개: 경보 시작에 소집해도 하루 안에 습격이 끝나고 패배하지 않는다. 기존 단언(`:54`~`55` 웨이브 5~6명 범위 등)은 그대로 | `docs/spec/world.md:671`(WLD-168 메모 해소 — 웨이브 5명), `docs/spec/act1Wrap.md:69`(디렉터 일괄 승인 "습격 프리셋 웨이브 5명"); `src/data/raidPresetConfig.ts:31` | 정상(아래 "참고" 2) |
| 15 | `src/sim/world/save.test.ts` | +3/−0 | 17→17 | 83→84 | 오라클에서 `fortCache`를 빼고(`delete expected.fortCache`) `'fortCache' in save.world === false` 단언을 추가 | `docs/spec/world.md:1224`(WLD-230 "세이브하지 않는다") | 정상(강화) |
| 16 | `src/sim/world/saveV1.test.ts` | +1/−1 | 21→21 | 69→69 | 로드 검사용 `planned` 픽스처에 `directions`·`relayWave` 추가(검증기가 새 필수 필드를 검사하므로) | `docs/spec/world.md:1290`(WLD-280, 클린 리셋·마이그레이션 없음) | 정상 |
| 17 | `src/sim/world/structureWorld.test.ts` | +2/−2 | 17→17 | 72→72 | `buildCombatNav(...).exitFlow` → `ensureExitFlow(buildCombatNav(...))…exitFlow!`. 기대값(`door`)은 같다 | `docs/spec/act1Wrap.md:51`(WRP-44 ①) | 정상 |
| 18 | `src/ui/catalog.test.ts` | +23/−0 | 43→43 | 144→144 | 카탈로그가 덮어야 할 거부 사유 13개(R6·R7)와 이벤트 종류 7개(R7)를 목록에 추가. 검사 대상만 넓어졌다 | `docs/spec/combat.md:503`(CMB-83 거부 사유), `docs/spec/world.md` WLD-241/242/264/265(거부)·WLD-241/244/254/262~265(이벤트) | 정상(강화) |
| 19 | `src/ui/combatHud.test.ts` | +52/−2 | 33→35 | 126→138 | 배너 `toEqual` 유지. `at`: 해치 중심 → 주공 칸 중심, `intel:'scan'`, `directions` 추가. 소집 시트 `wave`에 `phase` 추가. 새 it 2개(레이더 없는 `sign` 단계: 적 수·카운트다운 숨김, 감지기 전까지 링 고정) | `docs/spec/storyteller.md:174`(STY-74), `docs/spec/world.md:1246`(WLD-248), `:1283`(경보 배너 sign/scan 규칙, R7 검수 B2) | 정상 |
| 20 | `src/ui/combatScreen.test.ts` | +26/−24 | 40→40 (4개 재작성) | 139→141 | 스펠 카드가 임시 펄스(`weakPulse`/`strongPulse`) + 잠긴 카드에서 실제 3종(`empPulse`/`rampartPulse`/`emergencyReinforce`)으로 바뀜. 잠긴 카드의 `toEqual` 단언(전 `:368`~`382`)은 사라지고 `pulse`·`provisional`·`cost` 3장 배열 단언으로 바뀜. 비용 루프의 `if (card.pulse === null) continue`(`:391`, 전부터 있음)는 이제 건너뛰는 카드가 없어 3장을 모두 검사한다 | `docs/spec/combat.md:500`~`502`(CMB-80/81/82 — 긴급 보강이 실제 스펠이 됨), `:508`(CMB-94 `spellReadyAtTick`) | 정상 |
| 21 | `src/ui/needsFood.test.ts` | +1/−0 | 8→8 | 27→27 | 건물 시트 헤더 픽스처에 `relay: null` 필드 추가(단언 변경 없음) | `docs/spec/world.md:1282`(§12-6 중계기 설비 정보 패널) — 시트 모델 타입에 `relay` 필드가 생겨 맞춘 것 | 정상 |
| 22 | `src/sim/world/testHelpers.ts` (헬퍼) | +7/−3 | 0→0 | 5→5 | `withBuilt`(깃발 깨끗한 경로)와 `withBuildings`가 `fortCache: computeFortDerived(map, powerGrid, cfg)`를 함께 만든다(`:200`·`209`, `:271`·`274`) | `docs/spec/world.md:1224`(WLD-230), 생산 코드 `src/sim/world/create.ts:132`, `src/sim/world/combatWorld.ts:162`~`166` | 정상(필요한 수정 — 아래 "참고" 3) |

## 의심 파일 상세

### `src/sim/world/combatWorld.test.ts` — 의심(경미)
**바뀐 기존 단언은 문제가 없다.**
- `0c7f38f:src/sim/world/combatWorld.test.ts:851` `expect(eventsOf(off.events, 'raidWarning')).toEqual([])` ↔ `combatWorld.test.ts:875` `…map((e) => e.payload.source)).toEqual(['sign'])`. 단언이 느슨해진 것이 아니라 명세가 바뀌었다(`WLD-249`: 레이더가 없으면 `source:'sign'` 1건, `docs/spec/world.md:1247`). `'radar'`가 나오지 않는다는 것도 `toEqual`이 여전히 지킨다.
- `0c7f38f:…:308` `flowPlain(nav.exitFlow)` 동치 ↔ `:324`~`325` `exitFlow === null` + `ensureExitFlow(...)` 동치. 즉시 계산하던 것을 늦게 계산하게 바꾼 최적화(`WRP-44` ①, `docs/spec/act1Wrap.md:51`)이고, 같은 흐름장인지는 계속 비교한다.
- `0c7f38f:…:645` `const spawns = entranceTiles(B.map)` ↔ `:664` `listRaidSpawnTilesForDirection(B.map, cfg, 'north')`. 기대값을 구현 함수로 계산하게 됐다(자기 참조 오라클). 하지만 그 함수의 정렬 규칙(변의 가운데부터, 그 변 안에서만)은 새 파일 `src/sim/world/act1World.test.ts:267`~`279`이 따로 고정한다. 그래서 약화로 보지 않는다(`WLD-246`/`247`, `docs/spec/world.md:1244`~`1245`).

**의심 근거: 새 테스트의 조건부 단언.**
```ts
// combatWorld.test.ts:969~981 (PR #69 신규)
it('the hunt field is cached on the combat nav while the colonist goal set is unchanged', () => {
  …
  const first = must(w.combatNav).huntFlow;
  expect(first).not.toBeNull();
  …
  const next = stepWorld(w, [], cfg).world;
  if (must(next.combatNav).huntFlow !== null && must(next.combatNav).huntFlow!.goals.join() === first!.goals.join()) {
    expect(must(next.combatNav).huntFlow!.field).toBe(first!.field);   // ← 조건이 거짓이면 실행되지 않는다
  }
});
```
- 구현(`src/sim/world/combatStep.ts:238`~`248`)은 "목표 집합이 같을 때" **또는** "만든 지 `realtime.ticksPerStep` 안일 때" 캐시를 다시 쓴다(`docs/spec/combat.md:200`).
- (해석) 캐시를 매번 새로 만드는 버그가 생기더라도, 그 사이 정착민이 움직여 목표 집합이 바뀌면 `if`가 거짓이 되어 테스트는 아무것도 확인하지 않고 통과한다. 목표 집합이 그대로인 경우에만 버그를 잡는다. "실시간 단계 안이면 재사용" 갈래는 이 테스트로 확실히 지켜지지 않는다.
- 같은 describe의 루프 안 `if (e.pressure.hunting === true) expect(e.aiState).not.toBe('approach')`(`:961`)도 조건부다. 다만 루프 뒤에 `expect(left || attacks > 0).toBe(true)`·`expect(returns).toBe(0)`(`:964`~`965`)가 조건 없이 있어 테스트 전체가 헛통과하지는 않는다.
- 판정 이유: 기존 보호가 줄어든 것은 아니다(새 기능의 새 테스트). 하지만 지시서의 약화 신호인 "`if`로 감싼 단언"에 해당하고, 조건이 거짓일 때 헛통과할 수 있어 "의심(경미)"으로 둔다. 실제 실행에서 이 `if`에 들어가는지는 계측하지 않았다(아래 "조사하지 못한 것").

## 정상이지만 눈여겨볼 점 (참고)
1. **storyteller STY-62 3개 테스트의 전제 변경** — `0c7f38f:src/sim/storyteller/storyteller.test.ts:640`·`653`·`668`의 `deps`(생산 리드 8h)가 `storyteller.test.ts:696`·`709`·`724`에서 `GATE_DEPS = depsWith({ compose: { leadHours: 1 } })`(`:693`)로 바뀌었다. 전제 단언 `w.deadlineTick - LEAD > t`도 `GATE_LEAD`로 바뀌었다(`:728`, 전 `:672`). 이유: 생산 리드가 24h가 되면(`STY-71`, `docs/spec/storyteller.md:167`) 같은 버킷에서 조성이 일어나 `nextRaidTick`이 `null`이 되고 읽을 수 없게 된다. `STY-62` 목표 시각 식(`docs/spec/storyteller.md:146`~`149`)은 리드와 무관하다. 생산 리드 24h로 "목표 계산 → 같은 버킷 조성" 상호작용을 보는 테스트(`:738` `STY-62 then STY-12 in the same bucket`)는 `deps` 그대로 남아 있다. → 정상. (해석) 다만 "사물함을 일찍 지음 → 자연 시각" 경로를 생산 리드로 확인하는 테스트는 이제 없다(조성 뒤의 `plannedRaid.arrivalTick`으로 확인할 수 있었다).
2. **raidPreset 회귀 테스트와 같은 PR의 config 완화** — 새 회귀 테스트(`raidPreset.test.ts:291`~`304`)는 같은 PR에서 프리셋 웨이브를 6명에서 5명으로 줄인 뒤에야 통과한다(`src/data/raidPresetConfig.ts:31`; 사격 2·지원 1 → 돌격 3). 명세에 실측 경위가 있고(`docs/spec/world.md:671` "옛 구성에서 실패 확인"), 디렉터 일괄 승인 기록이 있다(`docs/spec/act1Wrap.md:69`, 2026-12-19). 기존 범위 단언 `5 ≤ 길이 ≤ 6`(`raidPreset.test.ts:54`~`55`)은 이 PR에서 바뀌지 않았다. → 정상.
3. **testHelpers의 `fortCache`** — `fortCache`는 이 PR에서 처음 생겼다(`git grep fortCache 0c7f38f -- src` 0건). `getFortDerived`는 캐시가 있고 깃발 `power`/`safeZone`이 꺼져 있으면 캐시를 그대로 돌려준다(`src/sim/world/combatWorld.ts:164`). 헬퍼를 고치지 않았다면 `createWorld`가 만든 캐시(`src/sim/world/create.ts:132`)가 구조물을 덧붙인 뒤에도 낡은 채로, 깃발은 깨끗한(`CLEAN`) 상태로 남았을 것이다. 그러면 테스트가 낡은 값을 읽었을 것이다. 이번 수정은 테스트 전제를 생산 경로(`step.ts:258`의 재계산 결과)와 맞추는 필요한 수정이다. `dirty=true` 경로는 `ALL_DIRTY`라서 즉석 계산되므로 영향이 없다. (해석) 다만 2단계 `rebuildDerivedCaches`가 깃발이 켜진 틱에 `fortCache`를 실제로 갱신하는지를 직접 확인하는 테스트는 찾지 못했다(`grep fortCache|getFortDerived *.test.ts` 결과: `src/ui/r6Ui.test.ts:54`~`85`는 프리셋 캐시와 깃발이 켜졌을 때의 즉석 계산, `src/sim/world/r6World.test.ts:311`~`313`은 저장·로드 재생성만 본다).
4. **visuals의 relay 제외** — `medicalBed`는 빼면서 `bed`와 같은 그림이라는 단언(`visuals.test.ts:378`)을 남겼다. `oldWorldRelay`는 빼기만 하고 "레이더 그림과 같다"는 단언이 없다(`:376`). 새 종류라 기존 보호가 줄어든 것은 아니다. 색 고정은 `PALETTE.radarSimple`이 아니라 리터럴 `'#9AA59A'`로 했다(값은 같다).
5. **combatConfig의 `ramStrike` 무기 행** — 다른 무기 5종은 `CMB-24 week-3 weapons`(`combatConfig.test.ts:36`~`45`)에서 피해·사이클·사거리·명중 행 전체를 고정한다. 그런데 `ramStrike`의 `CMB-101` 값(피해 10 · 사이클 30 · 사거리 1.5 · 명중 0.8, `src/data/combatConfig.ts:142`~`155`)은 어디에도 고정돼 있지 않다(`grep ramStrike *.test.ts`: 구조물 피해 60 · 탄 0 · 사격 스킬 미사용만). 단언이 약해진 것이 아니라 새 값이 고정되지 않은 것이다.
6. **combatHud의 기대값도 구현 함수로 계산** — 배너 `at`의 기대값을 `getRaidMainAttackTiles`로 계산한다(`combatHud.test.ts:156`). 이 함수는 `src/sim/world/act1World.test.ts:327`이 `listRaidSpawnTilesForDirection(…,'south')[0]`로 따로 고정한다.

## skip / only / 조건부 단언 목록

### A. `skip`·`only`·`todo`·`fails`·`xit`·`xdescribe`
- 저장소 전체 `src/`(테스트 파일 134개)에서 `grep -rnE '\.skip\b|\.only\b|\.todo\b|it\.fails|xit\(|xdescribe'` → **0건**. PR #69 전후 모두 없음.

### B. PR #69가 새로 추가한 테스트 파일 14개
| 파일 | 줄 | it | expect | 타임아웃 | 조건부·가드 단언 |
|---|---|---|---|---|---|
| `src/sim/__bench__/act1Batch.test.ts` | 446 | 35 | 107 | `}, 120_000)` ×2 (`:349`, `:425`) | `:393` `if (m.raidsEnded > 0) expect(m.dismissesIssued)…`(바로 다음 줄 `:394`의 `≤ raidsEnded`는 조건 없음) |
| `src/sim/__bench__/tickBench.test.ts` | 158 | 12 | 58 | `}, 60_000)` ×2 (`:83`, `:157`) | 없음 |
| `src/sim/assist/assist.test.ts` | 162 | 11 | 32 | — | 없음 |
| `src/sim/combat/spells.test.ts` | 281 | 8 | 40 | — | 없음(`toMatchObject` 다수 — 거부 사유·효과 일부 필드 확인용) |
| `src/sim/orders/shelterCitadel.test.ts` | 118 | 5 | 18 | — | 없음 |
| `src/sim/power/fortPower.test.ts` | 98 | 6 | 25 | — | 없음 |
| `src/sim/world/act1World.test.ts` | 600 | 27 | 114 | — | `:378` `if (joined.payload.kind === 'survivor') { expect(hp)… }`(합류 종류가 난수라 갈래별 확인), `:513` `for … if (item.tile === tile) expect(item.inCrate)…`(필터 — 앞 줄에서 상자 1개·품목을 `toEqual`로 고정) |
| `src/sim/world/caravan.test.ts` | 145 | 8 | 41 | — | 없음 |
| `src/sim/world/r6World.test.ts` | 587 | 22 | 82 | — | `:464` `if (cur.tick <= completeAt) { … }`(구간 필터 — 루프 뒤 `:469`~`471` 조건 없는 단언 3개) |
| `src/sim/world/recruitment.test.ts` | 41 | 3 | 6 | — | 없음 |
| `src/ui/act1Ui.test.ts` | 105 | 3 | 23 | — | `:103` `if (anyOther !== undefined) expect(…relay).toBeNull()`(건물이 하나도 없으면 헛통과. 해석: `createWorld(11)`에는 시작 건물이 있을 가능성이 높지만 확인하지 않음) |
| `src/ui/act1WrapUi.test.ts` | 120 | 8 | 19 | — | 없음 |
| `src/ui/combatR6.test.ts` | 72 | 3 | 12 | — | 없음 |
| `src/ui/r6Ui.test.ts` | 91 | 7 | 28 | — | `:19`·`:32` `if (cmd.type !== 'activateSpell') return;`(바로 앞 `expect(cmd.type).toBe('activateSpell')` 뒤의 타입 좁히기 — 헛통과 아님) |
- 새 파일의 타임아웃 4개는 새 벤치 테스트에 처음부터 붙은 값이다. 기존 테스트의 타임아웃을 늘린 것은 아니다. 참고로 PR 전부터 `src/sim/needs/needs.test.ts:402` `}, 15_000)`가 있었다.

### C. 저장소 전체의 `if` 안 `expect` (현재 `77409c6` 기준)
- 찾은 방법: 한 줄 `if (…) expect(`와 여러 줄 `if (…) {` 블록 안의 `expect(`(들여쓰기로 블록 끝 판정)를 `node -e`로 찾고, 줄마다 `git blame -L n,n 77409c6`로 들어온 커밋을 확인했다. **총 100곳: PR #69가 넣었거나 고친 곳 9 · PR #69 이전부터 있던 곳 91.**
- **PR #69(`77409c6`)가 넣었거나 고친 9곳:**
  - `src/sim/__bench__/act1Batch.test.ts:393` (신규 파일)
  - `src/sim/combat/combatConfig.test.ts:190` — **원래 있던** `if (w !== 'emergencyStrike')` 필터에 `ramStrike`를 더한 수정(`0c7f38f:…:177`). 빠진 값은 `:191`~`192`가 따로 고정한다.
  - `src/sim/world/act1World.test.ts:378`, `:513` (신규 파일)
  - `src/sim/world/combatWorld.test.ts:961`, **`:978`**(의심 근거)
  - `src/sim/world/lockerHub.test.ts:773` — `if (tendedAt === null && 출혈 0) { tendedAt = tick; expect(gearedById).toBe(true) }`: 처음 지혈된 틱을 기록하는 갈래다. 루프 뒤 `expect(tendedAt).not.toBeNull()`(`:779`)이 그 갈래에 들어갔는지를 강제하므로 헛통과하지 않는다.
  - `src/sim/world/r6World.test.ts:464` (신규 파일)
  - `src/ui/act1Ui.test.ts:103` (신규 파일)
- **PR #69 이전부터 있던 91곳**(파일:줄, `(for필터)`는 `for` 줄 자체가 필터인 경우. 대부분 `for … if (종류 !== x) expect` 꼴의 반복 필터나 결과 종류별 갈래이며, 이번 판정 범위 밖이라 하나하나 평가하지 않았다):
  - `src/host/clock.test.ts`: 236
  - `src/platform/audio.test.ts`: 151, 227
  - `src/render/combatRender.test.ts`: 431
  - `src/render/gl/glRenderer.test.ts`: 171, 552, 571, 581, 732, 733
  - `src/render/gl/lighting.test.ts`: 53
  - `src/render/lod.test.ts`: 190, 199, 224, 294, 351
  - `src/render/units.test.ts`: 232, 282, 402
  - `src/render/visuals.test.ts`: 809
  - `src/sim/__bench__/sim15d.test.ts`: 76
  - `src/sim/ai/ai.test.ts`: 624, 630, 632
  - `src/sim/combat/arenaRun.test.ts`: 150, 171, 179, 187(for필터), 250, 259, 277, 286(for필터)
  - `src/sim/combat/combatConfig.test.ts`: 172
  - `src/sim/combat/fsm.test.ts`: 337
  - `src/sim/combat/shot.test.ts`: 223, 272
  - `src/sim/map/fortification.test.ts`: 487
  - `src/sim/map/generate.test.ts`: 165, 184, 352, 367, 631, 642
  - `src/sim/map/hubs.test.ts`: 108
  - `src/sim/map/structureHealth.test.ts`: 57, 61, 86, 99
  - `src/sim/needs/needs.test.ts`: 374, 375
  - `src/sim/pathfinding/flowField.test.ts`: 144, 287(for필터)
  - `src/sim/pathfinding/pathfinding.test.ts`: 227
  - `src/sim/pathfinding/pathfindingV2.test.ts`: 241, 253, 285
  - `src/sim/power/power.test.ts`: 877
  - `src/sim/storyteller/storyteller.test.ts`: 470
  - `src/sim/world/aiWorld.test.ts`: 327
  - `src/sim/world/combatWorld.test.ts`: 639
  - `src/sim/world/commands.test.ts`: 517
  - `src/sim/world/empAmmo.test.ts`: 169, 173, 183, 202
  - `src/sim/world/foodLogistics.test.ts`: 466, 511
  - `src/sim/world/fortWorld.test.ts`: 244
  - `src/sim/world/healthWorld.test.ts`: 212
  - `src/sim/world/hourly.test.ts`: 146
  - `src/sim/world/lockerHub.test.ts`: 544, 600, 701, 721
  - `src/sim/world/raidPreset.test.ts`: 71, 76, 80, 84, 148, 187, 196, 246
  - `src/sim/world/save.test.ts`: 115
  - `src/ui/buildEdit.test.ts`: 138
  - `src/ui/catalog.test.ts`: 440
  - `src/ui/combatHud.test.ts`: 136, 503
  - `src/ui/combatScreen.test.ts`: 351
  - `src/ui/researchMood.test.ts`: 418(for필터), 424, 425
  - 들어온 커밋별 개수(blame): `545d77b` 9 · `8235af9` 7 · `a83d269` 6 · `4eb74df` 6 · `fcf95b8` 6 · `128d139` 5 · `e977eac` 5 · `0c7f38f`(PR #67) 5 · `15719db` 5 · `25625d5` 5 · `d5548f4` 4 · `12b3885` 4 · `a663bdc` 4 · `2b49b22` 3 · 그 밖 13개 커밋 1~2곳씩.
- PR #69가 추가한 줄 가운데 `if (…) return/continue/break` 가드: `glRenderer.test.ts:1054`(앞 줄 `toBeDefined` 뒤 — 안전), `combatConfig.test.ts:103`(`siegeRam`을 루프에서 빼고 `:92`~`99`에서 따로 고정), `combatWorld.test.ts:957`(퇴각·사망 시 루프 탈출. 루프 뒤 조건 없는 단언 있음), `fortWorld.test.ts:140`(격자 밖 이웃 건너뛰기), `r6Ui.test.ts:19`·`:32`(타입 좁히기).

## 조사하지 못한 것
- 테스트를 하나도 실행하지 않았다(지시대로 전체 테스트는 메인 세션 몫). 그래서 `combatWorld.test.ts:978`과 `act1Ui.test.ts:103`의 `if`가 실제 실행에서 참이 되는지(단언이 실제로 도는지)는 계측하지 못했다. 저장소에 계측 코드를 넣거나 임시 테스트 파일을 만드는 것은 읽기 전용 규칙에 어긋나서 하지 않았다.
- 새 테스트 파일 14개는 지시대로 짧게 봤다(개수·타임아웃·skip·조건부 단언만). 각 단언이 명세를 충분히 지키는지는 판정하지 않았다.
- `it` 개수는 지시된 정규식의 근사값이다(`.test(` 정규식 호출 줄 포함). 실제 증감은 diff의 `^[+-]\s*it\(` 줄로 따로 셌다(표 요약 칸).
- 기대값 변경의 "근거"는 같은 PR의 명세·설정 diff에 해당 규칙 ID·키가 있는지까지만 확인했다. 그 명세 자체가 디렉터 승인을 받았는지는, 문서에 승인 기록이 있는 항목(`docs/spec/act1Wrap.md:69` 디렉터 일괄 승인 2026-12-19, storyteller `[F]` 값의 SSOT Q10-1/Q10-2 인용)만 적었다. 따로 검증하지 않았다.
- 테스트가 덮지 않는 구현 동작(테스트 밖 회귀)은 이번 범위가 아니라 보지 않았다. 예외로 `fortCache` 2단계 재계산 테스트가 없다는 점만 위 "참고" 3에 적었다.
- `src/sim/world/fixtures/*.json`은 열지 않았다(PR #69에서 바뀌지도 않았다 — `git diff --name-status`에 없음).

## 디렉터 결정 필요
- 없음. 테스트 약화 판정 범위에서는 디렉터가 정해야 할 항목을 찾지 못했다. `combatWorld.test.ts:978` 조건부 단언 보강은 기술적 수정이다. raidPreset 웨이브 5명은 이미 승인 기록이 있다(`docs/spec/act1Wrap.md:69`).
