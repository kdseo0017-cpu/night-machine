# S7b — 공용 기반 카드: 세이브/불러오기 · 길찾기 · 맵 격자·생성

기준: pocket-rim main `77409c6`, night-machine main `e34500b`. 읽기 전용 분석. 테스트는 돌리지 않았다.

## 요약 (5줄)
1. **길찾기(`src/sim/pathfinding/`)는 A — `그대로 옮김`.** 순수 함수 4파일(약 940줄)이 `./types` 밖을 import하지 않고, 동률 처리가 명세(`PTH-01`~`12`)와 맞으며, 오라클 테스트가 촘촘하다. 걸리는 것은 월드가 형식 배열 캐시(`nav`)를 World 안에 두는 방식뿐이다.
2. **세이브는 B — 공용 부분은 `손봐서 옮김`, 나머지는 쪼갠다.** 버전 표지와 옛 세이브 초기화, 압축 코덱, 슬롯, 저장소 포트는 잘 되어 있다. 다만 검사기가 모든 필드를 보지 않고, 불러오다 난 크래시를 `invalidSave`로 덮어 버린다(`src/save/transfer.ts:7-12`). 전투 쪽 검사기는 `변동 구역 — 보류`다.
3. **맵 격자·생성은 B.** 격자 표현·레이어·Dirty 깃발·RLE 코덱은 지도 모양과 상관없이 `손봐서 옮김`할 수 있다. 지형 생성 규칙(`MAP-90`~`93`: 해치를 한가운데, 송전 지점 2개, 폐허 직물)은 지도 구조가 정해질 때까지 **판정 보류(디렉터 결정 필요)**다.
4. **새 엔진에 맞출 때 가장 큰 문제:** 구판 `WorldState`는 세이브할 상태와 파생 캐시를 한 객체에 섞어 두고, 캐시 대부분이 형식 배열이다. 게다가 영구 상태인 `thermalBuffer`·`coolingBuffer`도 `Float32Array`다. 그대로 옮기면 `canonicalJson`·`hashWorld`·`saveWorld`가 throw한다. 캐시를 World 밖에 둘 자리가 새 엔진에 아직 없다.
5. **세이브 정책도 다르다.** 구판은 설정 수치를 바꿔도 세이브를 읽으며 정규화한다(`save.ts:36-46`). 새 엔진은 설정 해시가 다르면 첫 `step`에서 throw하고(`night-machine/src/core/sim.ts:48-49`), 내용 검사를 하지 않는다(`serialize.ts:57-64`).

---

## 세이브 / 불러오기 — 구 저장소 이름: `serializeWorld`·`deserializeSave`·`readSaveEnvelope`·`checkSave`·`SaveFile`·`SAVE_FORMAT 'pocketRim_v2'`·`CURRENT_SCHEMA_VERSION 1`·`LegacySaveReset`·`SaveSlots`·`StoragePort`·`IndexedDbStorageAdapter`·`PrefsPort`
- 범위: 추가함(공용 기반). 그중 전투 세이브 검사(`saveValidateCombat.ts`, `save.ts`의 방벽 검사)는 변동 구역.

### 위치
- 파일 (sim 쪽):
  - `src/sim/world/save.ts` (266) — `deserializeSave`: 봉투 검사, 도메인 검사 호출, 맵 레이어 복원, 파생 캐시 9종 재생성(`save.ts:143-266`), 방벽 저장 검사(`save.ts:66-140`), `structureHp` 설정 정규화(`save.ts:36-46`)
  - `src/sim/world/saveCodec.ts` (143) — `omit`·`isPlainObject`·`isUint32`, RLE `encodeRle`/`decodeRle`(`:24`, `:39`), 희소 레이어(`:61`, `:79`), `serializeWorld`(`:92-143`, 파생 캐시 제외 목록 `:112-123`)
  - `src/sim/world/saveEnvelope.ts` (247) — `readSaveEnvelope`(`:178-194`), `checkSave`(`:197-201`), 내용 검사 `checkSavedWorld`(`:104-175`), 건강 검사(`:31-59`), `structureHp` 검사(`:72-101`), 자율 검사 `validateAutonomy`(`:204-247`)
  - `src/sim/world/saveValidateFood.ts` (74) — `WLD-195` 식량·물류 필드(`:29-74`)
  - `src/sim/world/saveValidateAct1.ts` (63) — `WLD-280` 1막 블록(`:27-63`). PR #69에서 새로 생겼다
  - `src/sim/world/saveValidateCombat.ts` (227) — `WLD-96`/`210`/`228` 전투 블록, 사물함·허브 검사(**변동 구역**)
  - `src/sim/world/types/save.ts` (84) — `CURRENT_SCHEMA_VERSION`(`:15`), `SAVE_FORMAT`(`:18`), `LegacySaveReset`(`:21-23`), `RleLayer`/`SparseLayer`/`SavedMap`/`SavedWorld`(`:30-75`), `SaveFile`(`:77-81`)
- 파일 (앱·플랫폼 쪽):
  - `src/save/saveSlots.ts` (166) — 자동 슬롯 3개(돌려 쓰기) + 수동 슬롯 2개, `resetLegacySaves`(`:155-163`)
  - `src/save/types.ts` (107) — `SaveError`(`:61-69`), 키 접두어 `pocketRim_v2_save:`(`:105`), 옛 접두어 `save:`(`:107`)
  - `src/save/transfer.ts` (37) — `toSaveError`(`:7-12`), 내보내기·가져오기(`:15-32`)
  - `src/platform/ports.ts` (142) — `StoragePort`(`:8-17`), `PrefsPort`(`:133-136`)
  - `src/platform/indexedDbStorage.ts` (117), `memoryStorage.ts` (25), `persist.ts` (11), `webPrefs.ts` (55), `index.ts` (42, `createWebPorts` `:27-42`)
- config: `src/data/hostConfig.ts:152-156` — `saves.autoSlotCount 3`·`manualSlotCount 2`·`autosaveEveryGameDays 1`. 세이브용 밸런스 수치는 없다.
- 테스트:
  - `src/sim/world/save.test.ts` (it 13), `src/sim/world/saveV1.test.ts` (it 18)
  - `src/save/saveSlots.test.ts` (it 15), `src/platform/storage.test.ts` (it 9, 메모리와 IndexedDB 두 어댑터에 `describe.each`), `src/platform/prefs.test.ts` (it 6)
  - 도메인 테스트 속 세이브 검사: `healthWorld.test.ts:558-` (`WLD-175`), `foodLogistics.test.ts:628-658` (`WLD-195`, 저장 뒤 진행 동일성 포함), `autonomy.test.ts:276`, `act1World.test.ts:584`, `realtime.test.ts:331,396`, `lockerHub.test.ts:1216-1280` (변동), `r6World.test.ts:323` (변동)
- 명세: `docs/spec/world.md`
  - `WLD-160` 형식 / `WLD-161` 불러오기 판정 / `WLD-162` 슬롯 키·prefs / `WLD-163` 난수 4스트림 (`world.md:654-661`)
  - `WLD-80`~`83` 평면 상태·압축·왕복 결정론 (`world.md:553-568`, 일부는 R0가 대체)
  - `WLD-228` (`world.md:1222`), `WLD-280` (`world.md:1290`)
  - `foodLogistics.md:214-220` `WLD-195`, `docs/ARCHITECTURE.md:147-155` `ARCH-13`
- 픽스처: `src/sim/world/fixtures/*.json`은 **main `77409c6`에 없다.** S2-1B `a663bdc`에서 지워졌고, 지금 폴더에는 `fixtures/testHelpers.ts`(304줄)만 있다. 그래서 `wc -c`를 할 대상도 없다.

### 의존
- 다른 도메인 — `deserializeSave`가 파생 캐시를 다시 만들려고 거의 모든 도메인을 부른다:
  - map `computeRooms`·`computeBuildingIdByTile`·`computeFunctionalRooms` (`save.ts:6-11,199-236`)
  - power `computePowerGrid` (`:229`), world `buildNav` (`:255`)
  - realtime `coverage` (`:243-247`), shelf `computeShelfIndex` (`:259`)
  - combat `computeFortDerived` (`:3,264`)
- 검사기는 여러 도메인의 열거 상수를 import한다: ai, items, mood, needs, research, health, rng, combat, storyteller (`saveEnvelope.ts:7-14`, `saveValidateCombat.ts:9`, `saveValidateAct1.ts:5-6`).
- UI/렌더: `src/app/hooks/useGameSession.ts:127,188`(자동 저장), `src/app/hooks/useSaveSlots.ts`(옛 세이브 초기화 신호), `src/ui/saveFailure.ts`(오류 키 → 문구).
- 변동 구역 경계:
  - 세이브에 그대로 담기는 전투 블록: `storyteller`, `battleFormation`, `shelter`, `shelterLinkedToMuster`, `combat` (`state.ts:347-356`, 검사 `saveValidateCombat.ts:215-227`)
  - 방벽 `facingByTile`·청사진 `facing`·`edgeWait` (검사 `save.ts:66-140`)
  - 사물함 건물 상태·허브 청사진 (`saveValidateCombat.ts:168-212`)
  - 저장하지 않는 전투 캐시: `combatNav`(불러온 뒤에는 키 자체가 없음 `save.ts:249-253`), `fortCache`(불러올 때 재생성 `save.ts:264`)

### 건강
- 등급: **B** — 버전 표지·옛 세이브 초기화·코덱·슬롯·저장소 포트는 단단하다. 다만 검사기가 일부 필드만 보고, 크래시를 덮고, 직렬화에 형식 배열이 새어 나가는 것을 막는 장치가 없다.
- 발견:
  - **(중간) 세이브 깨짐 잠복 — 직렬화 출력에 형식 배열 검사가 없다.**
    - `serializeWorld`는 빼야 할 키를 손으로 적은 목록으로 뺀다(`saveCodec.ts:112-123`).
    - 새 파생 캐시를 추가하고 목록에 넣지 않으면 어떻게 되는가: `JSON.stringify`가 `Int32Array`를 `{"0":…}` 객체로 저장한다.
    - 왕복 테스트는 이를 잡지 못한다. 기대값을 `jsonRecord(built)`로 같은 변환을 거쳐 만들기 때문이다(`save.test.ts:74-88`).
    - `SavedWorld` 타입의 Omit 목록에는 `fortCache`가 빠져 있다(`types/save.ts:53-64`). 그래서 타입으로도 막히지 않는다.
  - **(중간) 불러오기 크래시를 덮어 버린다.**
    - `toSaveError`는 `legacySaveReset`이 아닌 모든 예외를 `invalidSave`로 바꾼다. `TypeError`도 포함이다(`src/save/transfer.ts:7-12`).
    - 그래서 검사기 빈틈 때문에 난 크래시와 "형식이 틀린 파일"을 구분할 수 없다.
  - **(중간) 검사기가 모든 필드를 보지 않는다.** 명세상 범위가 원래 그렇다 — `WLD-161`, `saveValidateCombat.ts:5-6` "해석 #28: 교차 표 검사 안 함".
    - `checkSavedWorld`가 검사하지 않는 필드:
      - `tick`·`paused`·`speed`
      - `positionById`·`carryById`·`items`(`inCrate`만 봄)·`storage`·`storageFreshness`·`reservations`
      - `eventLog`·`nextEventSeq`·`nextColonistSeq`·`nextItemSeq`
      - `skillsById`·`skillTalentsById`·`skillXpById`·`profileById`·`berryRegrowByTile`
      - 지형·오브젝트 RLE의 **값**
      - (`saveEnvelope.ts:104-175`, `save.ts:143-189`)
    - (해석, 코드 읽기로 추정하고 실행해 보지는 않음) 모르는 지형 값이 들어오면: `buildNav`에서 `terrainSpeed[...]`가 `undefined` → `moveCost`가 NaN이 되고, 예외 없이 그 칸이 길찾기에서 빠진다(`create.ts:347-350`).
    - (해석) 모르는 오브젝트 id가 들어오면: `objectSpecs[object].passable`에서 TypeError가 나고, `invalidSave`로 덮인다(`create.ts:338`).
    - (해석) `tick`이 문자열이면: 다음 틱 `tick + 1`이 문자열 연결이 된다(`step.ts:364`). 손으로 고친 파일만 해당한다.
  - **(낮음) 모르는 최상위 키가 그대로 통과한다.** `checkSavedWorld`가 `{ ...world, rng: streams }`를 돌려주고(`saveEnvelope.ts:174`), `deserializeSave`가 그것을 펼친다(`save.ts:248-253`). 그래서 세이브에 있는 모르는 키가 불러온 월드에 남는다. 새 엔진에서는 이런 키가 해시에 섞인다.
  - **(낮음) 보냉·열 버퍼 검사가 서로 다르다.**
    - `coolingBuffer`는 `Math.fround(v) === v`로 Float32 원값만 받는다(`saveValidateFood.ts:38`).
    - `thermalBuffer`는 `Math.fround(v) > 0`만 본다(`saveEnvelope.ts:144`). 그래서 Float32가 아닌 값도 받고, 불러올 때 조용히 반올림한다(`save.ts:213-218`).
  - **(낮음) 명세가 코드보다 늦다.**
    - `WLD-161`은 `climate.weather/roomTemps`를 검사한다고 적었지만, `roomTemps`는 이미 없다(`src/sim/temp/types.ts:22`).
    - `WLD-80`은 "현재 구현은 일반 배열"이라고 적었지만, 같은 항목 앞 문장과 실제 코드(`WLD-73`)는 형식 배열이다(`world.md:553`).
  - **(낮음) 결합 — 불러오기 함수가 캐시 재생성 오케스트레이터 역할까지 한다.** 이 때문에 `save.ts`가 combat(`computeFortDerived`)과 realtime을 직접 import한다(`save.ts:1-3`). 파생 캐시가 하나 늘 때마다 `serializeWorld` 제외 목록, `SavedWorld` 타입, `deserializeSave` 재생성 세 곳을 함께 고쳐야 한다.
  - **(낮음) 성능 — 자동 저장 1번에 슬롯 10개를 통째로 파싱한다.**
    - `saveAuto`가 `list()`를 부르고(`saveSlots.ts:98`), `write`가 `nextSeq()`를 부르며 다시 `list()`를 부른다(`:84,71-77`).
    - `list()`는 슬롯마다 저장 JSON 전체를 `JSON.parse`한다(`:40-46`).
    - 슬롯 5개 × 2회 = 최대 200KB짜리 파싱 10번이다.
  - **(낮음) IndexedDB 열기가 한 번 실패하면 세션 끝까지 실패한다.** 거부된 Promise가 캐시에 남기 때문이다(`indexedDbStorage.ts:92-95`). `onblocked` 처리도 없다(`:101-115`).
  - (낮음) 독립 검수 생략 구간: PR #69(`77409c6`)에서 `saveValidateAct1.ts`(새 파일 63줄)와 `saveValidateCombat.ts`(+24) 변경이 `REV-07` 없이 머지되었다.
  - 위반 없음: `Math.random`·`Date.now`. 슬롯 시각은 주입한 `now()`를 쓴다(`saveSlots.ts:85`). 입력 mutate 없음(`omit`은 복사 `saveCodec.ts:7-11`). 모듈 전역 가변 상태 없음.

### 판정: `손봐서 옮김` (공용 부분) — 파일별로 나눈다
| 부분 | 판정 | 이유 |
|---|---|---|
| `src/platform/` 저장소 포트·IndexedDB·메모리·persist·prefs | `그대로 옮김` | 엔진과 무관한 비동기 키-값 포트다. 접두어·DB 이름만 바꾸면 된다 |
| `src/save/` 슬롯·내보내기·가져오기·`SaveError` | `손봐서 옮김` | `serializeWorld`/`deserializeSave`를 새 엔진의 `saveWorld`/`loadWorld`로 바꾼다. 오류 키 매핑은 유지한다 |
| `saveCodec.ts` RLE·희소 코덱 | `손봐서 옮김`(선택) | 새 `saveWorld`는 World 전체를 그대로 쓴다. 코덱이 필요한지는 지도 레이어 크기에 달렸다(아래 "저장 형식") |
| `saveEnvelope.ts` 표지·옛 세이브 판정 | `다시 씀` | 새 엔진은 이미 `format`·`version`을 갖고 다르면 거부한다. 구판의 "옛 세이브면 예외 대신 신호를 주고 UI가 새 게임 창을 연다"(`WLD-161` ②)는 동작 규칙만 살린다 |
| `save.ts` `deserializeSave`(캐시 재생성) | `다시 씀` | 재생성할 캐시 목록은 게임마다 다르다. 새 엔진에는 "불러온 뒤 캐시 재생성" 자리가 없다 |
| `saveValidateFood.ts`·`saveValidateAct1.ts`·건강·자율 검사 | 각 도메인 판정을 따른다 | 검사기를 도메인 옆으로 옮긴다(해석) |
| `saveValidateCombat.ts`, `save.ts`의 방벽 검사 | `변동 구역 — 보류` | 전투 설계가 다시 정해지는 중이다 |

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱:
  - 세이브 코드 자체에는 10TPS·25틱·375틱 가정이 없다.
  - 다만 저장된 시각 필드는 전부 **절대 틱 번호**다. 예: `edgeWait.readyAtTick`, 건물 `restartTick`, `tileModulePower.restartTick`, `needs.lastMealStartTick`, `berryRegrowByTile`, `moraleEvents.*UntilTick`, `storyteller.nextRaidTick`.
  - 30TPS에서는 값의 뜻(틱당 초)이 바뀐다.
- RNG 스트림:
  - 구판은 `rng: { mapGen|combat|storyteller|colonist: { s } }` 4개가 모두 있어야 한다(`saveEnvelope.ts:110-118`, `WLD-163`).
  - 새 엔진은 `rng: Record<string, number>`이고, 처음 쓸 때 시드에서 만든다(`night-machine/src/core/rng.ts:65`).
  - 따라서 "스트림이 빠지면 invalidSave" 규칙은 필요 없어진다(해석).
- 전투 중 콜로니 시계 정지: 세이브는 시스템이 아니다. (해석) 다만 위 시각 필드를 옮길 때마다 `clock.tick`(실시간)으로 볼지 `clock.colonyTick`으로 볼지 정해야 한다.
  - (해석) real 쪽 예: `edgeWait`, 전력 `restartTick`
  - (해석) colony 쪽 예: `lastMealStartTick`, 베리 재성장, 작물
- 명령/이벤트화:
  - 저장·불러오기·내보내기는 GameCommand가 아니라 호스트 동작이다. 새 엔진에서도 `saveWorld`/`loadWorld`는 `step` 밖에 있다.
  - 옛 세이브 신호(`LegacySaveReset`)는 이벤트가 아니라 불러오기 결과값이다.
- 저장 형식:
  - **World 안 형식 배열 금지.** 구판 World에는 파생 캐시와 영구 형식 배열이 함께 있다(아래 JSON-plain 표). `canonicalJson`은 이를 throw한다(`serialize.ts:23-26`).
  - (해석) 그래서 새 엔진에 **World 밖 캐시 자리**와 **불러온 뒤 재생성 훅**(구판 `deserializeSave`의 역할)이 있어야 한다. 이건 엔진 확장이라 메인 세션의 판단이 필요하다.
  - **영구 형식 배열 `thermalBuffer`·`coolingBuffer`**(`temp/types.ts:85-88`):
    - 일반 숫자 배열로 바꾸면 Float32 반올림이 사라져 결과가 달라진다.
    - (해석) 구판과 같은 결과를 원하면 값을 쓸 때마다 `Math.fround`를 넣어야 한다.
  - **크기:** 새 `saveWorld`에는 코덱이 없다. 지도 레이어 6개(지형, 오브젝트, 구조물 4)를 120×90 그대로 JSON으로 쓰면 레이어만 약 358KB다.
    - 이 숫자는 합성 분포(암석 20%, 오브젝트 8%)로 계산한 (해석) 추정치다.
    - 구판 예산은 세이브 전체 200KB였다(`save.test.ts:143-159`).
  - **키 순서:**
    - `canonicalJson`은 키를 정렬한다.
    - 그래서 불러온 뒤 정수가 아닌 문자열 키 Record의 `Object.keys` 순서가 바뀐다. 해당: `items "i7"`, `colonistIds`로 키를 잡은 표들, `blueprints "building:123"`, `reservations`.
    - 구판 `JSON.stringify` 왕복은 삽입 순서를 지켰다.
    - (해석) 일부를 확인해 보니 `jobCandidates.ts:176-187`(후보를 끝까지 정렬), `:343-345`(seq 정렬), `supply.ts:238-240`처럼 명시적으로 정렬하는 곳이 많다. 하지만 3만 줄 전체는 확인하지 못했다.
    - `hashWorld`도 키를 정렬한 뒤 해시를 만든다. 그래서 삽입 순서만 다른 두 월드는 해시가 같지만 진행은 다를 수 있다. 새 엔진의 "중간 저장·불러오기" 결정성 검사(`tools/determinism.ts:40`)가 이 경우를 잡아 줄 것이다.
  - **World에 둘 필드인지 다시 봐야 하는 것:**
    - `paused`·`speed`(호스트 상태, `state.ts:229-231`): 새 엔진에서는 해시·리플레이에 섞인다.
    - `eventLog`·`nextEventSeq`(`state.ts:262-268`): 새 엔진 규약은 "이벤트는 `step`이 반환하고 World에 저장하지 않는다"(`night-machine/docs/ARCHITECTURE.md:31`)이다.
  - **버전·설정 정책 차이:**
    - 구판은 설정 해시를 저장하지 않는다. 불러올 때 현재 설정으로 검사하고 정규화한다(`save.ts:36-46` 최대 체력 이상 버림, `saveValidateFood.ts:45` `maxTarget`).
    - 새 엔진은 `version`이 같아도 `configHash`가 다르면 첫 `step`에서 throw한다(`sim.ts:48-49`). `loadWorld`는 내용을 검사하지 않는다(`serialize.ts:57-64`).
    - → **밸런스 수치를 하나만 바꿔도 기존 세이브가 열리기는 하지만 진행되지 않는다**(디렉터 결정 필요 목록 참고).
- 순수 함수 → 제자리 mutate:
  - 불러온 월드가 파싱된 JSON 객체를 얕게 참조한다(`save.ts:185`). 새 엔진은 파싱 결과를 곧 버리므로 문제없다.
  - 구판 슬롯은 `serializeWorld(world)`가 순수하다는 것을 전제로 한다. 새 엔진에서는 저장하는 동안 `step`이 같은 world를 mutate하면 안 되므로, 저장 시점을 틱 경계로 맞춰야 한다(해석).

### 테스트
- 그대로 쓸 것:
  - `saveSlots.test.ts`의 슬롯 돌려 쓰기·손상 슬롯·저장소 실패·옛 키 초기화 (`:47-178`). `serializeWorld` import만 교체한다.
  - `storage.test.ts` 전체 (`fake-indexeddb`).
  - `prefs.test.ts` 전체.
  - `save.test.ts`의 RLE 코덱 2개 (`:106-142`). 코덱을 옮길 때만 쓴다.
- 고쳐 쓸 것:
  - `saveV1.test.ts`의 봉투·옛 세이브 판정 (`:65-139`). 새 `format`·`version`에 맞춘다.
  - `save.test.ts:161-180` 왕복·캐시 재생성. 새 엔진의 `hashWorld` 비교로 바꾼다.
- 다시 써야 할 것:
  - 200KB 예산 테스트 (`save.test.ts:143,265,284,293`, `saveV1.test.ts:197,387,515`). 구판 대형 월드 빌더(`fixtures/testHelpers.ts`)에 묶여 있다.
  - 직렬화 출력에 "형식 배열·`undefined` 없음"을 확인하는 깊은 검사 테스트가 새로 필요하다. 새 엔진에서는 `canonicalJson`이 대신해 준다.
- 변동 구역 보류: `saveV1.test.ts:140-196,202-274,275-538`(방벽·전투·구조물 체력), `lockerHub.test.ts:1216-1280`, `r6World.test.ts:323`.

### 크기·위험: 중간
- 공용 부분은 약 700줄(`src/save` 313 + 플랫폼 저장 약 250 + 코덱 143)이다.
- 위험: 캐시를 World 밖에 둘 자리가 정해지기 전에 옮기면 `hashWorld`·`saveWorld`가 throw하고, 설정 해시를 엄격히 따지면 튜닝할 때마다 세이브가 깨진다.

### 내정 → 전투 최소 인터페이스
설계 제안이 아니다. 지금 세이브 코드가 실제로 쓰는 경계를 일반화한 것이다.
- `serializeCombatState(world) → JSON-plain 블록` / `validateCombatSave(raw, config) → ok | invalid`: 지금 `validateCombatWorldSave`·`validateHubSave`·방벽 검사가 하는 일(`saveValidateCombat.ts:168,215`, `save.ts:66`).
- `rebuildCombatCaches(world)`: 불러온 뒤 전투 파생 캐시 재생성(`computeFortDerived` `save.ts:264`). 전투 길 캐시는 "불러온 뒤 없음 → 습격 중에 다시 만듦"(`save.ts:249-253`).
- 내정 세이브 검사가 읽는 전투 값은 `colonistIds` 목록 하나다. 전투 블록은 정착민마다 키가 정확히 하나씩 있어야 한다(`saveValidateCombat.ts:108-126`).

---

## 길찾기 — 구 저장소 이름: `findPath`·`findPathToAny`·`computeRegions`·`computeRegionGraph`·`canReachRegion`·`computeFlowField`·`PathGrid`·`FlowField`·`RegionGraph`·`EXIT_BLOCK`·`NavCache`(`world.nav`)·`buildNav`
- 범위: 추가함(공용 기반)

### 위치
- 파일 (도메인):
  - `src/sim/pathfinding/pathfinding.ts` (474) — 4방향 A*(`findPathToAny` `:161-295`, `findPath` `:298-304`), 연결 성분(`:320-359`), 반복형 Tarjan 강연결 성분(`computeRegions` `:365-474`)
  - `src/sim/pathfinding/flowField.ts` (227) — 다중 출발 Dijkstra 흐름장(`:114-227`). 힙은 형식 배열(R8 `WRP-42`, `:20-112`)
  - `src/sim/pathfinding/regionGraph.ts` (103) — CSR 지역 그래프(`:11-73`), `canReachRegion`(`:75-103`)
  - `src/sim/pathfinding/types.ts` (132) — 계약. `index.ts` (4)
- 파일 (월드 연결):
  - `src/sim/world/create.ts:317-369` `buildNav`: `passable`/`moveCost`/`minMoveCost`/`exitBlocked`/`regionByTile`/`regionGraph`
  - `src/sim/world/step.ts:191-260` `rebuildDerivedCaches`: `dirtyFlags.nav`면 `buildNav`. 틱마다 2a단계(`:290`)와 6단계(`:362`)에서 부른다
  - `src/sim/world/bedWorld.ts:7-13` `careNav`: 대피 구역으로 `passable`을 가린 복사본
  - 쓰는 곳: `jobCandidates.ts`(배정마다 `findPathToAny` 13곳), `actionMove.ts:263`, `actionLogistics.ts`, `medicine.ts`, `commandMap.ts:70-93`(`moveColonist` 거부 `unreachable`), 전투 `combatWorld.ts:81,98`·`combatStep.ts:246`(변동)
- config: 길찾기 도메인은 config를 받지 않는다. 격자 값은 `src/data/movementConfig.ts`(`terrainSpeed`·`structureSpeed`)와 `mapConfig.objects[*].passable`에서 `buildNav`가 만든다(`create.ts:330-350`).
- 테스트:
  - `pathfinding.test.ts` (it 29 / describe 9)
  - `pathfindingV2.test.ts` (it 22 / describe 5)
  - `flowField.test.ts` (it 7)
  - 월드 쪽: `fortWorld.test.ts:113-118`(`buildNav` ≡ `isTilePassable`/`getTileSpeed` 동치)
- 명세: `docs/spec/map.md` §11
  - `PTH-01`~`08` (`map.md:892-914`)
  - §11-2 `PTH-09` 한쪽 방향 길, `PTH-10` 강연결 지역, `PTH-11` 지역 그래프, `PTH-12` 진영별 격자 (`map.md:916-940`)
  - `world.md` `WLD-70`/`72`/`73` (`world.md:230-235`)
  - `ARCHITECTURE.md:112-121` `ARCH-09`

### 의존
- 다른 도메인:
  - 도메인 4파일은 `./types`만 import한다(`pathfinding.ts:9`, `flowField.ts:10`, `regionGraph.ts:6`). `ARCH-01`·`PTH-08`을 지킨다.
  - `buildNav`가 읽는 것: `map.objects`/`structures.building`/`structures.floor`/`terrain`/`buildingIdByTile`/`buildingsById`, 그리고 `computeColonistExitBlocked(map)`(`create.ts:324-359`).
- UI/렌더: 직접 의존은 없다. UI 명령 미리보기는 월드 명령을 통해 간접적으로 쓴다.
- 변동 구역 경계:
  - 정착민 격자의 한쪽 방향 비트는 방벽의 바깥 면에서 온다(`computeColonistExitBlocked`, `map/fortification.ts:315`, `create.ts:359`).
  - 적 격자는 전투가 따로 만든다(`buildEnemyPathGrid(..., world.nav.moveCost, ...)`, `combatStep.ts:246`).
  - 구조물 파괴 → `dirtyFlags.nav` → 전투 길 캐시도 버린다(`map/types/api.ts:656`, `step.ts:257-259`).
  - `careNav`는 대피령 구역(`getEvacuationZone`, `combatGating.ts:99`)을 읽는다(`bedWorld.ts:8`).

### 건강
- 등급: **A** — 순수·결정론이다. 동률 처리가 명세 그대로이고, 다익스트라·BFS 오라클과 무작위 격자 테스트, 입력 불변 테스트가 촘촘하다.
- 발견:
  - **(낮음) 월드 쪽 계약 위반 — `careNav`가 `passable`만 가리고 나머지 캐시는 그대로 둔다.** (`bedWorld.ts:7-13`)
    - 남는 것: `minMoveCost`, `regionByTile`, `regionGraph`.
    - `PTH-03`은 `minMoveCost`가 "통과 가능 칸 최솟값과 **정확히 같아야** 한다"고 한다(`types.ts:23-27`).
    - 가린 격자에서는 최솟값이 같거나 커질 수 있다. 휴리스틱은 여전히 허용 가능해서 최소 비용은 보장되지만, 참조 A*와 동률 경로가 달라질 수 있다.
    - 지역 라벨도 가리기 전 것이다. 다만 `availableBed`는 경로 길이 0 검사로 이를 걸러낸다(`bedWorld.ts:26-28`).
  - **(낮음) 성능 — 길찾기 호출마다 큰 배열을 새로 잡는다.**
    - `findPathToAny` 1번에 `Float64Array`+`Int32Array`+`Uint8Array`×2, 10,800칸 기준 약 150KB를 새로 할당한다(`pathfinding.ts:177,237-239`). 배정·재계획마다 불린다.
    - `careNav`도 호출마다 `Uint8Array(10,800)`를 할당한다(`bedWorld.ts:10`).
    - R8 실측 p99 5.79~5.86ms는 통과했다(`docs/spec/act1Wrap.md:51`, `WRP-44`).
  - **(낮음) 같은 규칙이 두 곳에 있다.** `buildNav`가 `isTilePassable`/`getTileSpeed` 규칙을 인라인으로 복제했다(`create.ts:322-350`, PR #69). 동치는 습격 프리셋 한 장면에서만 잠겨 있다(`fortWorld.test.ts:113-118`).
  - **(낮음) 테스트 이름이 낡았다.** "full MAP-01 (160x120) map", "generated 160x120 maps"(`pathfinding.test.ts:237,244`). 실제 크기는 `MAP_CONFIG` 120×90이다(`:43-44`).
  - (낮음) 독립 검수 생략: `flowField.ts` 힙 재작성(+77/−36)이 PR #69에서 `REV-07` 없이 들어왔다. 다만 흐름장 오라클 테스트(`flowField.test.ts:128-209`, `pathfindingV2.test.ts:262`)가 동작을 잠근다.
  - 명세 대조:
    - `PTH-02`/`04`/`05`(출발=목표는 [], 통과 불가 출발 허용, 출발 칸에도 `exitBlocked` 적용)가 코드와 맞는다(`pathfinding.ts:169-175,264`).
    - `PTH-08` 거리=진입 비용 합, 배정밀도 비교 후 Float32 저장이 맞다(`flowField.ts:148-150,178-218`).
    - `PTH-09` 반대 방향 비트가 맞다(`flowField.ts:168`, 이웃 순서 상·좌·우·하이므로 `3−k`).
    - `PTH-10` 라벨 재부여가 맞다(`pathfinding.ts:456-473`).
  - 비결정·전역·mutate: 없다. 국소 `Set`(`regionGraph.ts:19`)은 정렬해서 쓴다(`:69`). 근사값을 내는 `Math` 함수(cos·hypot 등)를 쓰지 않는다. 덧셈만 쓰므로 엔진이 달라도 결과가 같다.
  - 맵 크기 가정:
    - 도메인 코드에는 없다(전부 `width`·`height` 인자).
    - 주석과 성능 예산은 120×90을 전제한다(`create.ts:323` "10,800 tiles").
    - 재계산은 전체 O(W×H)이고 부분 갱신은 없다(`PR-R` 성능: 측정만 하고 최적화하지 않음, `map.md:939`).

### 판정: `그대로 옮김` — 이유
- 도메인 4파일은 엔진 규약(순수·결정론·외부 import 0)을 이미 지킨다.
- `ArrayLike`를 받으므로 일반 배열로도 같은 결과가 나온다(`PTH-07`, `pathfinding.test.ts:335`).
- 단, 월드 쪽 `buildNav`·`careNav`·Dirty 재계산은 `손봐서 옮김`이다. 새 지도 레이어 규칙과 캐시 자리에 맞춰야 한다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 도메인에는 없다. 월드 이동 속도(`baseTilesPerTick`)는 이동 카드 소관이다.
- RNG 스트림: 쓰지 않는다.
- 전투 중 콜로니 시계 정지: (해석) 격자 재계산은 지도가 바뀌면 시계와 상관없이 해야 한다. 전투 중 파괴도 포함이다. 그래서 `real` 시스템이거나, 명령·파괴 직후 바로 하는 방식이어야 한다.
- 명령/이벤트화: `moveColonist` 거부 사유 `unknownColonist → colonistUnavailable → outOfBounds → impassable → unreachable`(`commandMap.ts:38-81`)를 새 `CommandResult { ok:false, reason }`에 그대로 대응시킨다.
- 저장 형식:
  - `NavCache`는 `Uint8Array`·`Float32Array`·`Int32Array`이고, `RegionGraph`는 `Int32Array`다(`state.ts:53-71`, `types.ts:52-56`).
  - `FlowField.distance`는 `Float32Array`이고 `Infinity`가 들어간다(`types.ts:62-77`).
  - 전부 파생값이라 저장하지 않는다. 하지만 새 World 안에 두면 `canonicalJson`이 throw한다. → World 밖 캐시가 필요하다(세이브 카드와 같은 문제).
- 순수 → mutate: 도메인은 바꿀 것이 없다. 월드가 격자를 제자리에서 고치면 안 된다. 구판도 "재계산 때 새 배열"을 쓴다(`state.ts:49`).

### 테스트
- 그대로 쓸 것: 무작위 격자는 자체 LCG를 쓴다(`flowField.test.ts:33`, `pathfinding.test.ts:146`, `pathfindingV2.test.ts:132`).
  - `pathfinding.test.ts` 순수 격자 describe: `PTH-01/03`, `PTH-02/03`, `PTH-04`, `PTH-05`, `PTH-06`, 형식 배열 동치, `PTH-07`, minMoveCost 참조 A* 동치(`:181-236,263-466,469-507`)
  - `pathfindingV2.test.ts`: `PTH-09`/`10`/`11` (`:182-495`)
  - `flowField.test.ts`: `:128-261`
- 고쳐 쓸 것: `pathfinding.test.ts:237-243`(열린 격자, 이름의 160x120만 고침).
- 다시 써야 할 것 (구판 지도·월드에 묶임):
  - 생성 지도 회귀 `pathfinding.test.ts:244-261,482-489`, `flowField.test.ts:262-288`. 맵 결정을 따른다.
  - `buildNav` 캐시 테스트 `pathfinding.test.ts:509-526`. 월드 통합이다.
- 변동 구역 보류: `pathfindingV2.test.ts:497-541` `PTH-12`(전투 `buildCombatGrid`/`buildEnemyPathGrid`, 문을 성문 대용으로 씀).

### 크기·위험: 작음
- 도메인 약 940줄, 테스트 1,357줄.
- 위험: 캐시가 World 밖으로 나가면 "Dirty 깃발 → 다시 만들기" 시점을 새 시스템 순서 안에 다시 정해야 한다. 구판은 틱마다 2a단계와 6단계 두 번이다(`step.ts:290,362`).

### 내정 → 전투 최소 인터페이스
설계 제안이 아니다. 지금 코드가 실제로 쓰는 경계를 일반화한 것이다.
- `colonistExitBlocked(map): ArrayLike<number> | undefined`: 방어 구조물이 만드는 한쪽 방향 비트. 지금은 방벽 바깥 면이다(`create.ts:359`).
- `navDirty`: 전투가 구조물을 부수거나 지으면 길 격자 재계산 표시를 켠다(`map/types/api.ts:656`).
- 전투가 내정 격자에서 읽는 값: `nav.moveCost`(적 격자의 기초, `combatStep.ts:246`), `nav.regionByTile`.
- `evacuationZone(): TileIndex[] | null`: 대피 중 의료·침대 경로를 가리는 구역(`bedWorld.ts:8`).

---

## 맵 격자·생성 — 구 저장소 이름: `MapState`·`TerrainId`·`MapObjectId`·`STRUCTURE_LAYERS`·`DirtyFlags`·`STRUCTURE_LAYER_DIRTY`·`toIndex`/`toTilePos`·`generateMap`·`MapGenResult`·`getMapZone`·`getOrbitalBeamNodeFootprints`·`RADIAL_LUT`·`MAP_CONFIG`
- 범위: 추가함(공용 기반). 지형 생성 규칙은 지도 구조에 묶인 부분이다.

### 위치
- 격자 표현 (지도 모양과 무관한 부분):
  - `src/sim/map/types/state.ts` (87) — `MapState`(`:19-87`)
    - 레이어: `terrain: TerrainId[]`(문자열 배열), `objects: (MapObjectId|null)[]`, `structures.{building,floor,roof,wire}: (StructureKind|null)[]`. 전부 길이 `W×H`, 행 우선이다.
    - 파생: `buildingIdByTile`·`roomIdByTile: Int32Array`, `rooms`, `enclosedDoors`
  - `src/sim/map/tiles.ts` (66) — `toIndex`/`toTilePos`(`:13-22`), `blueprintKey`(`:25-27`), `isTilePassable`(`:30-51`), `getTileSpeed`(`:54-66`)
  - `src/sim/map/types/structures.ts` — `STRUCTURE_LAYERS`(`:150`), `DirtyFlags`(`:156-162`), `STRUCTURE_LAYER_DIRTY`(`:168-173`), 키 형식 `BlueprintKey "<layer>:<i>"`(`:194`)·`DesignationKey "<i>"`(`:197`)
  - `src/sim/map/radialLut.ts` (65) — 반경 오프셋 표. 모듈을 불러올 때 1번 만드는 상수다(`:38`).
  - 세이브 코덱 `saveCodec.ts:24-89` — 레이어 RLE·희소
- 지형 생성 (지도에 묶인 부분):
  - `src/sim/map/generate.ts` (563) — `generateMap`(`:26-563`)
    - 9단계: ① soil → ② 해치를 한가운데(`:58-64`) → ③ 송전 지점 2개(`:217-258`) → ④ 바위 언덕(`:260-312`) → ⑤ 광맥(`:314-340`) → ⑥ 폐허 군락(`:342-422`) → ⑦ 암석 번짐(`:424-478`) → ⑧ 식생(`:480-504`) → ⑨ 폐허 부품·직물(`:506-528`), 새 `MapState` 조립(`:530-562`)
  - `src/sim/map/mapZones.ts` (40) — 동심원 구역·폐허 군락 조회
  - `src/sim/map/beamNodes.ts` (35) — 송전 지점 발자국
  - `src/data/mapConfig.ts` (101) — `width 120·height 90`(`:29-30`), 구역·언덕·광맥·폐허·송전 지점·암석·식생·오브젝트 표(`:31-100`)
  - `src/sim/map/types/config.ts` (372, 그중 `MapConfig` 부분), `src/sim/map/types/api.ts` (665, 그중 생성 계약 `:42-46,179-188`)
  - 월드 연결: `create.ts:199-202`(`createWorld` → `generateMap(streams.mapGen)`, 이어서 같은 스트림으로 시작 정착민), `world/start.ts:13-46`(시작 정착민 다시 뽑기)
- 테스트:
  - `src/sim/map/generate.test.ts` (it 44 / describe 6), `radialLut.test.ts` (it 4)
  - 맵 테스트 도우미 `src/sim/map/testHelpers.ts` (441)
- 명세: `docs/spec/map.md`
  - §3 최소 상태 계약 (`map.md:37-66`)
  - `MAP-01`~`04` (`:69-90`), `MAP-09` (`:146`), `MAP-28`/`29` Dirty·구조적 공유 (`:202-205`), `MAP-30`/`31` (`:209-212`)
  - 개편 R0 §4-12 `MAP-90`~`95` (`:407-423`, 옛 섹션보다 우선)

### 의존
- 다른 도메인:
  - `generate.ts`는 `../rng`의 `nextInt`/`nextFloat`/`nextChance`만 쓴다(`:1`).
  - `MapState`에는 생성 말고도 다른 도메인 필드가 모여 있다: 청사진·지정(건설), `buildingsById`(설비), `structureHp`(구조물 체력), `facingByTile`(방벽 — 변동), `disabledTileModules`(전력 R3), `ruinParts`/`ruinTextile`(자원) (`state.ts:27-81`).
- UI/렌더: `src/render`가 레이어를 읽는다(이번 조사 범위 밖).
- 변동 구역 경계:
  - `DirtyFlags.safeZone`은 대피령 안전 구역 재계산용이다. 건물 레이어가 켠다(`structures.ts:161,169`, `step.ts:249-255`).
  - 습격 출발 칸 = 지도 가장자리 통과 가능 칸(`WLD-169`, `combatWorld.ts:24`).
  - `facingByTile` 방벽 방향(`state.ts:75`).
  - 송전 지점(`orbitalBeamNode`)은 후반 고정 전력 자리다. 발전기 설계(변동)와 맞닿을 수 있다(해석).

### 건강
- 등급: **B** — 생성이 결정론적이고 명세(`MAP-90`~`93`)와 맞으며 불변식 테스트가 10시드로 촘촘하다. 하지만 문서가 많이 낡았고, 엔진마다 결과가 다를 수 있는 근사 계산이 있으며, 시드 고정 스냅샷 테스트가 없다.
- 발견:
  - **(중간, 해석) 엔진 간 결정성 — 근사 수학 함수.**
    - `Math.cos`(`generate.ts:222`)와 `Math.hypot`(`:238,247`)은 ECMAScript 명세에서 "구현이 근사"하는 함수다.
    - 거리 띠 경계(`d < min || d > max`)와 각도 경계(`<= cosMax`)에서 V8과 JavaScriptCore(iOS Safari) 결과가 1ULP 달라지면, 후보 목록 → 추첨 → 이후 모든 단계가 달라질 수 있다.
    - 새 엔진의 목표는 "모든 기계에서 비트 단위로 같음"이다(`night-machine/docs/ARCHITECTURE.md:4`).
    - 실제로 엔진 간 차이가 나는지는 실험하지 않았다.
  - **(중간) 시드 고정 스냅샷이 없다.** 결정성 테스트는 "같은 프로세스에서 같은 시드를 두 번"뿐이다(`generate.test.ts:288-294`). 생성 순서나 RNG가 바뀌어도, 엔진이 달라져도 잡지 못한다.
  - **(낮음) 문서가 코드보다 늦다.**
    - `map/types.ts:4` "160x120 by default, zones (MAP-60~61)".
    - `map/types/api.ts:179-188` `generateMap` 주석이 PR-W3-0 협곡 13단계를 설명한다. 실제는 R0 9단계다.
    - 명세 §3 표에 삭제된 필드가 남아 있다: `layout`/`canyon`/`zonesById`(`map.md:46-51`), 송전 지점 "3개"(`:56`), `dirtyFlags {nav,room,power}` 3개(`:58`). 다만 R0 §4-12가 삭제를 명시하므로(`map.md:410`) 개편 섹션 우선 규칙으로는 해소된다.
    - `MAP-28` 본문도 깃발 3개다(`map.md:202`). 코드는 `hvac`·`safeZone`까지 5개다(`structures.ts:156-162`, 추가 근거 `realtime.md:60`, `orders.md:353`).
  - **(낮음) 테스트에 10TPS가 박혀 있다.** `expect(MOVEMENT_CONFIG.baseTilesPerTick * 10).toBeCloseTo(2.5)`(`generate.test.ts:148-150`).
  - **(낮음) 생성 테스트 파일에 다른 도메인 설정 테스트가 섞여 있다.** 건물 표·전력 표·축전기 비용·전선 비용(`generate.test.ts:160-276`)은 건설·전력 설정 스펙이다.
  - **(낮음) 테스트 전용 config 키.** `rockFloor.tolerance`는 생성기가 쓰지 않고 테스트만 읽는다(`mapConfig.ts:72`, `src/` 비테스트 사용 0).
  - **(낮음) ARCH-02 최소 계약이 흐려졌다.** `MapState` 한 객체에 생성 결과·건설·설비·체력·방벽·전력 차단 상태가 모두 들어 있다(`state.ts:19-87`).
  - 하드코딩: 밸런스 리터럴은 없다. 기하 상수(`0.5*(nodeW-1)` 발자국 중심 `generate.ts:236-237`, `Math.PI/180`)와 기본값 `'soil'`(`tiles.ts:55`)만 있다.
  - mutate·전역: 없다. 입력 RNG는 바꾸지 않는다(`generate.test.ts:336-340`). 지역 배열만 고치고 새 `MapState`를 반환한다. `RADIAL_LUT`은 모듈 상수다. 형식 배열이라 얼려 있지는 않지만 쓰기 코드는 없다(`radialLut.ts:38`).
  - 명세 대조 (`MAP-90`~`93`):
    - 해치 `(⌊W/2⌋,⌊H/2⌋)`(`generate.ts:58-64`) ✓
    - 송전 지점: 후보 띠·각도·`RangeError`(`:217-258`) ✓
    - 직물: 행 우선 균등 배분·0 생략(`:514-528`) ✓
  - `MAP-91` "모든 통과 칸이 해치와 연결"은 구조로 보장되지 않는다. 장애물끼리 `MAP-09` 버퍼를 두고, 언덕 안쪽 구멍을 메우는 것으로 사실상 지켜진다. 10시드 테스트가 확인한다(`generate.test.ts:687`).

### 판정: 둘로 나눈다
| 부분 | 판정 | 이유 |
|---|---|---|
| 격자 표현: 행 우선 인덱스, 레이어 배열, `STRUCTURE_LAYERS`, `DirtyFlags`/`STRUCTURE_LAYER_DIRTY`/`mergeDirtyFlags` 패턴, RLE·희소 코덱, `RADIAL_LUT` | `손봐서 옮김` | 지도 모양과 상관없다. 다만 깃발 종류(`hvac`·`safeZone`)와 레이어 종류(`wire` 등)는 새 게임의 캐시·구조물 목록에 맞춰 다시 정해야 한다 |
| 지형 생성 규칙: `generateMap` 9단계, 동심원 구역, 송전 지점, 폐허 직물, `mapConfig` 수치 | **판정 보류 — 지도 구조 결정 필요(디렉터)** | 새 게임이 지도·기지 구조를 바꿀 수 있어 설계 판단이 금지된 영역이다. 지도가 비슷한 "자연물 흩뿌리기"라면, 생성 도구(`MAP-09` 버퍼·`canPlace` `:96-106`, 구멍 메운 언덕 모양 `:143-214`, 암석 번짐 `:424-478`)는 코드로 다시 쓸 수 있다 |

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 생성에는 없다. 테스트 1곳(`generate.test.ts:148-150`)에만 있다.
- RNG 스트림:
  - 구 `mapGen`(`{s}` 상태, 시드 = `worldSeed ^ imul(k+1, …)` `rng.ts:70-76`)을 새 `ctx.rng('mapGen')`(이름 해시 시드)로 바꾼다.
  - 뽑기 공식은 같다. mulberry32와 `int`=`min+floor(f*(max-min+1))`, `chance`=`f<p`(`rng.ts:17-41` ↔ `night-machine/src/core/rng.ts:33-77`). 그래서 시작 상태만 달라지고 로직은 그대로 옮겨진다.
  - (해석) 시작 정착민 뽑기가 같은 `mapGen` 스트림을 이어 쓰는 점(`create.ts:199-202`, `start.ts:13-46`)을 유지할지는 옮길 때 정해야 한다.
- 전투 중 콜로니 시계 정지: 생성은 `initialState`에서 1번 한다. 시계와 무관하다. Dirty 재계산은 길찾기 카드와 같이 real 쪽이다(해석).
- 명령/이벤트화:
  - 생성은 `SimDefinition.initialState({ seed, config, rng })`(`night-machine/src/core/types.ts:90`)로 옮긴다.
  - 시작 정착민 다시 뽑기(AI-35)는 게임 시작 전 화면 상태다. 구판도 세이브하지 않는다(`world/start.ts:4`). 그래서 GameCommand 후보가 아니다(해석).
- 저장 형식:
  - 저장 레이어는 문자열·null의 일반 배열이라 JSON-plain이다(`generate.test.ts:330-334`).
  - 파생 `buildingIdByTile`·`roomIdByTile`(`Int32Array`)은 World 밖으로 빼야 한다.
  - 코덱 없이 그대로 쓰면 레이어만 약 358KB다(해석, 세이브 카드 참고).
  - 키를 정렬해도 정수 문자열 키(`ruinParts`·`ruinTextile`·`ruinClusterByTile`·`structureHp`·`facingByTile`)는 `Object.keys`가 숫자 오름차순으로 돌기 때문에 순서가 달라지지 않는다.
- 순수 → mutate: 생성기는 지역 배열을 채워 반환하므로 그대로 쓸 수 있다. 맵 편집 함수의 구조적 공유(`MAP-29`)는 mutate 방식이면 의미가 줄어든다. 그 함수들은 건설 카드 소관이다.

### 테스트
- 그대로 쓸 것: `MAP-01` 인덱스 왕복(`generate.test.ts:278-285`), `radialLut.test.ts` 4개.
- 고쳐 쓸 것:
  - `MAP-04` 결정성·입력 불변·JSON-plain(`:288-340`). RNG API를 교체한다.
  - (해석) 시드 고정 스냅샷 1개를 추가하는 것이 엔진 간 결정성 확인에 필요하다.
- 다시 써야 할 것 / 맵 결정을 따름:
  - 생성 불변식 `MAP-05`~`15`·`90`~`93` 10시드(`:343-766`), 설정 스펙(`:61-147`), 송전 지점 발자국(`:768-800`).
  - 다른 도메인 설정 테스트(`:148-276`)는 각 도메인 카드로 옮긴다.

### 크기·위험: 작음 ~ 중간
- 생성 약 800줄(`generate` 563 + zones/beamNodes 75 + config 101 + tiles 66), 격자 유틸 약 200줄.
- 위험: 지도 구조가 정해지지 않은 채 옮기면 생성기 대부분이 버려질 수 있다. `MapState`가 여러 도메인의 허브라서 레이어 결정이 건설·전력·방(房) 카드에 줄줄이 영향을 준다.

### 내정 → 전투 최소 인터페이스
설계 제안이 아니다. 지금 코드가 실제로 쓰는 경계를 일반화한 것이다.
- `isEdgeSpawnable(tile)` / `edgeTiles(map)`: 습격 출발 칸 = 가장자리 통과 칸(`combatWorld.ts:24`).
- `structureLayerChanged → dirty { nav, room, power, hvac, safeZone }`: 전투 쪽 재계산(대피 구역·성채 캐시)이 이 깃발을 구독한다(`step.ts:249-259`).
- 전투가 맵에서 읽는 값: 레이어(`building`·`objects`)의 통과·시야, `structureHp`, `facingByTile`(`state.ts:67,75`).

---

## JSON-plain 위반 목록 (구판 상태 → 새 엔진 `canonicalJson` 기준)

새 엔진은 World 안의 class·Map·Set·함수·`undefined`·`NaN`·`Infinity`·형식 배열을 throw한다(`night-machine/src/core/serialize.ts:12-38`).

### A. World 안에 있으면서 **영구 상태(세이브됨)**인 형식 배열 — 가장 중요
| 필드 | 타입 | 근거 | 지금 세이브 방식 |
|---|---|---|---|
| `world.thermalBuffer.values` / `.activeBits` | `Float32Array` / `Uint32Array` | `temp/types.ts:85-88`, `state.ts:276` | 0보다 큰 Float32 값만 희소 기록, 비트는 파생(`saveCodec.ts:93-97`, `save.ts:209-218`) |
| `world.coolingBuffer.values` / `.activeBits` | `Float32Array` / `Uint32Array` | `state.ts:310`, `temp/types.ts:85-88` | 같음(`saveCodec.ts:99-102`, `save.ts:220-228`) |

→ 일반 배열로 바꾸면 Float32 반올림이 사라진다(해석: 같은 결과를 원하면 `Math.fround` 필요).

### B. World 안의 **파생 캐시** — 저장하지 않지만 새 World 안에 두면 throw
| 필드 | 형식 배열 / 특이값 | 근거 |
|---|---|---|
| `world.nav.passable`·`moveCost`·`regionByTile`·`exitBlocked` | `Uint8Array`·`Float32Array`·`Int32Array`·`Uint8Array` | `world/types/state.ts:53-71` |
| `world.nav.regionGraph.successorStart`·`successors` | `Int32Array` | `pathfinding/types.ts:52-56` |
| `world.map.buildingIdByTile`·`roomIdByTile` | `Int32Array` | `map/types/state.ts:34,83` |
| `world.powerGrid.netByTile` | `Int32Array` | `power/types.ts:57` |
| `world.hvacCoverage.coveredMask`·`coveredBits` | `Uint8Array`·`Uint32Array` | `temp/types.ts:79-84` |
| `world.shelfIndex.freezerTiles`·`storageTiles` | `Int32Array` | `world/types/api.ts:465-470` |
| `world.combatNav` (변동) — `grid`(ArrayLike), `approachFlow`/`exitFlow`/`huntFlow.field` | `Float32Array`(**`Infinity` 포함**)·`Int32Array` | `state.ts:194-218`, `pathfinding/types.ts:62-77` |
| `world.functionalRooms`·`world.roomLights`·`world.fortCache`(변동) | 일반 Record·배열 (JSON-plain이지만 파생) | `state.ts:278-279,371-384` |

### C. World 밖의 형식 배열 (월드 상태 아님, 옮겨도 문제 없음)
- `RADIAL_LUT.dx/dy/countWithin`: `Int8Array`/`Uint16Array` 모듈 상수(`map/types/radial.ts:18-21`, `radialLut.ts:38`)
- 일시 계산값: `CitadelStatus.outsideCitadelMask`(`orders/types.ts:67`, 변동), `PoweredFortCache` `Int32Array`(`power/types.ts:70-72`, 변동), `computeRoofSupportMask`·`computeColonistExitBlocked` 반환 `Uint8Array`(`map/types/api.ts:476,563`)

### D. 선택 키 (`?:`) — 키가 없는 것은 괜찮지만 `undefined` 값을 쓰면 throw
- `MovementState.edgeWait?`(`entities.ts:79`)
- `GroundItem.inCrate?: true`(`entities.ts:112`)
- `WorldEnemy.stunnedUntilTick?`·`slowedUntilTick?`(`state.ts:106-108`, 변동)
- `WorldCombatState.ammoStock?`(`state.ts:155`, 변동)
- `Blueprint.facing?`·`relocateFromBuildingId?`·`upgradeBuildingId?`·`upgradeTier?`(`map/types/buildings.ts:103-119`)
- `Designation.autoClear?: true`(`map/types/structures.ts:241`)
- `SimEvent.causeId?`(`events.ts:39`)
- `world.combatNav?`·`fortCache?`(`state.ts:366,371`)
- `NavCache.minMoveCost?`·`exitBlocked?`(`state.ts:68,70`)

지금 코드는 키를 빼는 방식으로 쓴다(`actionMove.ts:213`, `combatWorld.ts:62-66`). grep으로 `key: undefined`를 상태에 쓰는 곳을 찾지 못했다. 후보 객체의 `cooldownKind: undefined`(`jobCandidates.ts:374`)는 상태가 아니다.

### E. 그 밖
- **class·Map·Set·함수:** 상태 안에는 없다. 국소적으로만 쓴다: `regionGraph.ts:19`, `saveEnvelope.ts:88`, `supply.ts:286`, `getEvacuationZone` 반환 `ReadonlySet`(`combatGating.ts:99`).
- **`NaN`·`Infinity`:** 영구 상태에는 없다. 국소 계산에만 있다: `actionLogistics.ts:191`, `medicine.ts:142`, `needs.ts:186`. 파생 흐름장에도 있다(B 표).
  - 예외: 지형 값이 잘못된 세이브를 불러오면 `nav.moveCost`에 NaN이 생길 수 있다(해석, 세이브 카드).
- **숫자 키 Record:** `buildingsById: Record<number, …>`(`map/types/state.ts:27`). JSON에서 문자열 키가 되지만 의미는 같다.
- **모양만 다른 것:**
  - `rng: Record<StreamId, { s: number }>`(`rng/types.ts:29`) ↔ 새 엔진 `Record<string, number>`
  - World에 들어 있는 호스트·이벤트 필드 `paused`·`speed`·`eventLog`·`nextEventSeq`(`state.ts:229-231,262-268`)

---

## 디렉터 결정 필요
1. **지도 구조:** 새 게임 지도가 "120×90 개활지, 해치를 한가운데, 동심원 구역, 송전 지점 2개, 폐허 직물"(`MAP-90`~`93`)과 비슷한지 여부. 맵 생성 카드의 판정이 이것에 달려 있다.
2. **설정을 바꾼 뒤 세이브를 살릴지:**
   - 새 엔진은 밸런스 수치 하나만 바꿔도 설정 해시가 달라진다. 그러면 기존 세이브는 열리지만 첫 틱에서 멈춘다(`sim.ts:48-49`).
   - 구판은 현재 설정으로 다시 검사하며 계속 쓰게 했다(`save.ts:36-46`).
   - 개발 중 이 동작을 받아들일지, "옛 버전 세이브 → 새 게임 안내" 같은 부드러운 처리를 둘지 정해야 한다. 구판 `WLD-161`·`162`가 그런 처리였다.
3. (기술 판단, 메인 세션) 새 엔진에 **World 밖 캐시 자리 + 불러온 뒤 재생성 훅**을 둘지, 둔다면 어떤 방식인지. 그리고 세이브 크기를 위해 레이어 압축 코덱(구 RLE/희소)을 `saveWorld` 위에 얹을지. 디렉터가 정할 일은 아니지만, 세 카드 모두 이것이 정해져야 옮길 수 있다.

## 조사하지 못한 것
- 테스트를 하나도 돌리지 않았다. 등급의 "테스트 촘촘함"은 테스트 코드를 읽고 판단한 것이다.
- `src/sim/world/fixtures/*.json`은 main에 없다(`a663bdc`에서 삭제). `wc -c`를 할 대상이 없었다.
- 새 엔진에서 세이브 크기가 약 358KB라는 값은 합성 분포로 계산한 추정이다. 실제 구판 월드로 재지 않았다.
- `Math.cos`/`Math.hypot`이 V8과 JavaScriptCore에서 실제로 다른 값을 내는지 실험하지 않았다.
- 문자열 키 Record의 `Object.keys` 순서에 기대는 곳은 일부만 확인했다(`jobCandidates.ts`, `supply.ts`, `actionLogistics.ts`, `farmFood.ts`). `src/sim/world` 3만 줄 전체는 감사하지 않았다.
- 상태에 `undefined`를 쓰는 곳은 grep 패턴으로만 찾았다. 펼치기(spread)로 간접적으로 생기는 경우까지 모두 확인했다고 보장하지 못한다.
- `map/types/api.ts`(665줄) 가운데 생성과 관련된 부분만 읽었다. 건설·방·설비·체력·방벽 함수는 다른 카드 소관이라 보지 않았다.
- 손상된 세이브를 불러올 때의 동작(지형 NaN, 오브젝트 TypeError, 문자열 tick)은 코드를 읽고 추론한 것이다. 실행으로 확인하지 않았다.
- 브라우저에서 IndexedDB가 실제로 어떻게 실패하는지(차단·버전 변경)와 `src/app/hooks`의 자동 저장 시점은 확인하지 않았다.
