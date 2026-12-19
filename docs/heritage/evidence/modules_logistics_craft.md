# S5 — 시스템 카드: ⑥ 1×1 모듈·물류 · ⑩ 제작 · (추가함) 건설·청사진·철거·지정

기준: pocket-rim main `77409c6` (줄 번호 = 이 체크아웃), 이식 목적지 규약 = night-machine `e34500b` `src/core/**`.
두 저장소 모두 읽기만 했다. 테스트는 돌리지 않았다(개수는 `it(`/`test(` 줄 수로 셈).

## 요약 (5줄)
1. **⑥ 1×1 모듈·물류 — B / 손봐서 옮김 (중간).** 명세(`MAP-110~112`, `WLD-190~192`)와 거의 맞고 "왕복 없음·냉동랙엔 비부패 안 감" 같은 불변식 테스트가 좋다. 다만 `Int32Array` 파생 캐시, 할당마다 전 아이템×선반 스캔, 해치(쉘터) 좌표 고정 전제가 박혀 있다.
2. **⑩ 제작 — 범용 기제 B / 다시 씀(작음, `preemptBench`만 그대로 옮김)**. 결과물(EMP 탄·구급킷·사물함 자체)은 **변동 구역 — 보류**. 제작 기제가 전부 `combatLocker` 이름·`building.state` 문자열 키·전투 config(`combatWorldConfig`)에 묶여 있어서, 떼어 쓰려면 사실상 새로 짜야 한다.
3. **(추가함) 건설·청사진·철거 — B / 손봐서 옮김 (큼).** 명세 대조·테스트 밀도는 높다(맵 순수 테스트 92개 + 월드 25개). 하지만 일반 완공·비용·작업량 함수 안에 성채(업그레이드 사슬·`facing`)와 허브(이설·티어) 분기가 섞여 있고, `MapState` 안에 `Int32Array`가 있다.
4. 세 시스템 모두 **RNG를 쓰지 않는다**. 비결정·전역 가변 상태·ARCH-01 위반은 찾지 못했다. ARCH-03(입력 mutate) 위반도 없다.
5. 가장 큰 위험 3개: ① 할당 시도 → 버리기 방식(`assignOne`이 `trial === world`로 판정)이 제자리 mutate 엔진과 정면으로 부딪힌다. ② 제작·수리 완료 차감이 공급 주장(claims)을 보지 않는다. ③ 내정 레시피(강철→부품)가 변동 구역인 사물함에만 붙어 있다.

---

## ⑥ 1×1 모듈 구조물과 물류 — 구 저장소 이름: `MAP-110` 1×1 모듈(`riceField`·`sweetPotatoField`·`storageRack`·`freezerRack`·`mushroomRack`), 물류안 A(`WLD-191`), `ShelfIndexCache`(`WLD-190`), 수리 통합 공급(`WLD-192`), 해치 저장고(`WLD-94`·`WLD-102`), 출고 전용 상자(R7 `WLD-270~273`)
- 범위: 내정 코어 목록 대상 (상자 생성 입력 중 전리품은 변동 구역 경계)

### 위치
- 파일:
  - `src/sim/items/types.ts` (143) — 품목 레지스트리 계약. `stacks.ts` (88) — `isPerishable`·`initialFreshness`·`mergeStacks`. `index.ts` (2).
  - `src/sim/world/shelfIndex.ts` (65) — 선반 인덱스, 순위, 냉장 판정.
  - `src/sim/world/storage.ts` (38) — 해치 입고 `depositToStorage`.
  - `src/sim/world/supply.ts` (475) — 공급 주장, 해치 가상 칸, 공급원 선택, 물류 목적지, 쿨다운, 수리 공급, 상자.
  - `src/sim/world/actionLogistics.ts` (314) — 도착 처리(`arriveHaul`·`arriveUnload`·`arriveDeliver`·`arriveRefuel`).
  - 연결: `src/sim/world/jobCandidates.ts:329-381` `haulCandidates` · `:383-426` `unloadCandidates` · `:498-559` `repairCandidates` · `:723-750` `applyAssignment`(쿨다운 기록), `src/sim/world/step.ts:224-246`(선반 인덱스 재생성), `src/sim/world/actionWorkLabor.ts:241-264`(수리 완료 차감), `src/sim/world/commandFood.ts`(121, `setFieldCrop`·`setTileModuleEnabled`), `src/sim/map/construction.ts:52-69,96-148`(밭 즉시 배치), `src/sim/world/commandMap.ts:317-341`(밭 즉시 철거).
- 주요 함수·타입:
  - `computeShelfIndex` (`shelfIndex.ts:11`), `getStorageRank` (`shelfIndex.ts:33`), `getItemStorageRank` (`shelfIndex.ts:47`), `isTileCooled` (`shelfIndex.ts:58`)
  - `getSupplyClaims` (`supply.ts:70`), `hatchRoomFor` (`supply.ts:177`), `listSupplySources`/`findSupplySource` (`supply.ts:220`/`256`), `storageRackStacks` (`supply.ts:284`), `repairSupplyAvailable` (`supply.ts:297`), `shelfRoom` (`supply.ts:322`), `findLogisticsDestination` (`supply.ts:353`), `logisticsCooldownReady` (`supply.ts:385`), `addToSupplyCrate` (`supply.ts:458`)
  - `placeOnShelf` (`actionLogistics.ts:102`), `mergeStacks` (`stacks.ts:44`)
  - 타입: `ShelfIndexCache` (`world/types/api.ts:465`), `StoragePlace` (`api.ts:473`), `GroundItem` (`world/types/entities.ts:99`), `HaulJob` (`world/types/jobs.ts:77`), `StructureSpec.shelf/tilePower/crop/fieldSite/roomFixture` (`map/types/config.ts`)
- config:
  - `src/data/itemConfig.ts:17-33` — `maxStack`·`spoilageGroup`·`category`
  - `src/data/worldConfig.ts:55-62` — `storage.hatchVirtualSlots 8`, `rank`, `cooldownTicks {global 15, perKind 60}`, `cooling`
  - `src/data/buildConfig.ts:206-238` — 밭 2종, 랙 3종(`shelf`·`tilePower`·`roomFixture`·비용·작업·HP)
  - `src/data/workConfig.ts:36` — `carryCapacity 75`, `:45` `hauling.workType`
- 테스트: `src/sim/items/items.test.ts` (13), `src/sim/world/stockpile.test.ts` (14), `src/sim/world/foodLogistics.test.ts` (41개 중 물류·모듈 관련 약 22개: MAP-110 2 · MAP-111 9 · WLD-190 2 · WLD-191 6 · WLD-192 2 · PWR-60 경계 1), `src/sim/world/act1World.test.ts`(상자 관련 일부)
- 명세: `docs/spec/foodLogistics.md` `MAP-110`·`MAP-111`·`MAP-112`·`WLD-190`·`WLD-191`·`WLD-192`·`WLD-195`·`PWR-60`(경계), `docs/spec/world.md` §12-5 `WLD-270~273`, 옛 `WLD-94`·`WLD-100~104`

### 의존
- 다른 도메인:
  - 맵: 칸의 구조물 종류 → `StructureSpec.shelf`만 읽음(`shelfIndex.ts:21,38`, ARCH-18 준수). 길 영역 `nav.regionByTile`(`supply.ts:364,373`).
  - 식량: `isTileCooled` → 2진 부패(`farmFood.ts`), `coolingBuffer`(WLD-193). 조리 재료·식사가 `listSupplySources` 사용.
  - 전력: `tilePower` 칸 소비체(PWR-60) — 전력 카드 소관. 랙 순위는 정적이다(보냉 0이어도 3).
  - 작업 할당: 예약 키 `item:<id>`·`slot:<tile>`(`jobPrimitives.ts:137-141`), 쿨다운 기록(`jobCandidates.ts:742-749`).
  - 제작·수리: `storageRackStacks`를 원격 공제에 공유(`actionLocker.ts:242,258`, `actionWorkLabor.ts:244,257`).
- UI/렌더: `src/ui`가 `ITEM_KIND_IDS`·`ITEM_CATEGORIES`를 import한다(`ui/colonyHub.ts:11` 등). sim은 UI를 import하지 않는다.
- 변동 구역 경계:
  - 전리품 → 상자: `combatStep.ts:696` `addToSupplyCrate(result, resource, amount, enemy.tile, config)`.
  - 소집 때 비상 연막을 해치에서 꺼냄: `commandCombat.ts:139-142`(`storage.emergencySmoke − 1`).
  - 대피령 안전 구역: 운반 후보의 모든 칸이 구역 안이어야 함(`jobCandidates.ts:836-840`, `candidateTiles` `:164-174`).
  - 징집 = 작업 배정 제외(`jobs.ts:34`).

### 건강
- 등급: **B** — 명세 일치·불변식 테스트는 A급이다. 다만 시스템 사이의 공급 주장 불일치, 죽은 export, R7 상자 기능이 Antigravity 독립 검수 없이(디렉터 지시로 생략, 세션 안 검수·CI는 거침) 머지된 점이 있다.
- 발견:
  - (중간) **제작·수리 완료 차감이 공급 주장을 보지 않는다.** 수리 완료는 해치·랙 합계만 보고 차감한다(`actionWorkLabor.ts:243-264`). 제작 단위 시작도 같다(`actionLocker.ts:237-273`). 그래서 운반 중인 건설 투입분 같은 남의 주장을 가로챌 수 있다. 도착한 쪽은 `min(job.amount, 남은 양)`으로 줄여 받거나 취소되므로 크래시는 없다(`actionLogistics.ts:57,76-77`). (해석) 명세 `WLD-192`는 "할당 가능 여부"에만 주장 차감을 요구해서 명세 위반은 아니다.
  - (중간) 수리 주장 계산(`supply.ts:117-122`)은 예약된 랙 묶음도 세지만, `repairSupplyAvailable`(`supply.ts:300`)은 예약된 묶음을 뺀다. 지금 자재 랙의 비부패 묶음은 옮겨질 목적지가 없어서 예약이 생기지 않는다(순위 2보다 높은 곳 없음). 그래서 실제로 드러나지는 않는다.
  - (중간·성능) `haulCandidates`가 아이템마다 `findLogisticsDestination`을 부른다. 그 안에서 `hatchRoomFor`가 정착민 전원·품목 전종을 돌고(`supply.ts:151-171,184-189`), 선반 칸 전부를 또 돈다(`supply.ts:369-379`). 이것이 **유휴 정착민 1명, 1틱마다** 반복된다(`jobs.ts:29-37`). `itemsByTile`도 할당 1회 안에서 두 번(`jobCandidates.ts:342,397`), 도착마다 한 번 더(`actionLogistics.ts:191`) 만든다. 명세 `WLD-190`은 "할당 시작 때 1번"이라고 한다.
  - (낮음·명세 어긋남) 시그니처 표기가 다르다. 명세는 `computeShelfIndex(map, buildConfig)`, 구현은 `(map, config: SimConfig)`(`shelfIndex.ts:11`).
  - (낮음·죽은 코드) `findHaulDestination`(`supply.ts:407-418`)은 테스트에서만 쓴다(주석에 "kept for the hatch room contract"). `listSupplyCrates`(`supply.ts:443`)와 `getHatchSlotsUsed`(`supply.ts:140`)는 프로덕션 호출이 없고 계약 타입과 테스트에만 있다. `shelfIndex.ts:64-65`의 `_api`/`void _api`는 타입 맞추기용 더미다.
  - (낮음) 해치 가상 8칸(WLD-102)을 건너뛰는 입고 경로가 있다. 제작 결과물(`actionLocker.ts:327-331`)과 제작 슬롯 환불(`commandLocker.ts:145-155`)은 `storage`에 바로 더한다. 명세(`WLD-206`)가 "`world.storage`로"라고 해서 규칙대로이긴 하다. (해석) 그 결과 해치가 8칸을 넘으면 `hatchRoomFor`가 0이 되어 운반 입고가 막힌다.
  - (낮음) 부패 품목이 입력·출력이면 `storageFreshness`가 갱신되지 않는다(`commandLocker.ts:147-152`, `actionLocker.ts:247-257`). 지금 레시피는 비부패만이라 드러나지 않는다(config에 따라 생길 수 있는 위험).
  - (낮음) `cancelJob` 낙하(`jobPrimitives.ts:163`)는 랙 칸에 다른 종류 묶음을 떨어뜨릴 수 있다. 그러면 칸당 1종이 깨진다(두 종 다 받을 칸이 0이 될 뿐 계속 랙 순위로 머문다). 명세에 규칙이 없다.
  - (낮음) 테스트 이름이 낡았다. `stockpile.test.ts:171` "haul destination = the hatch only", `:192` "never sends stock back out (no unload job)" — 랙이 없는 맵 조건이라 지금도 참이지만, R3 하역 규칙과 헷갈린다.
  - (낮음) 정렬 키 트릭 `1e9`(`supply.ts:377`) — 밸런스 수치는 아니다.
  - 세이브: `logisticsCooldown`·`disabledTileModules` 검사(`saveValidateFood.ts:55-62`), `inCrate === true`만 허용(`saveValidateAct1.ts:61`). 선반 인덱스는 저장하지 않고 불러올 때 재생성한다(`save.ts:259`, `create.ts:130`).

### 판정: **손봐서 옮김** (`items/` 순수 모듈은 **그대로 옮김**)
- 규칙과 코드 품질은 쓸 만하다. 고칠 것: 파생 캐시 자리(typed array), mutate 방식, 틱 단위 쿨다운, 할당 스캔 비용, 해치 좌표 의존.
- (해석) "해치 = 무한 + 가상 8칸 중앙 창고"와 "해치 거리 순 선반 인덱스"가 새 게임에 그대로 있을지는 설계 사항이다. 그래서 이식 범위가 바뀔 수 있다 → 디렉터 결정 필요 ②.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱:
  - `cooldownTicks {global 15, perKind 60}`(`worldConfig.ts:59`) = 구판 10TPS 기준 1.5초·6초다. 새 config에서는 초 단위로 두고 `clock` 차이로 비교한다(`supply.ts:388-390`).
  - 운반 자체는 시간 수치가 없다(이동 속도는 이동 카드 소관).
  - 보냉 `fillHours/drainHours`의 `h = ticksPerStep / ticksPerGameHour`(25틱 실시간 층)는 식량·전력 카드 소관이다.
- RNG 스트림: 없음.
- 전투 중 콜로니 시계 정지 (해석):
  - colony 시계: 운반·하역 후보 생성과 G5 쿨다운(내정 노동).
  - real 시계: 없음. 다만 정착민 이동 자체는 전투에서도 real이어야 하므로, "운반 작업 배정·진행"과 "이동"을 다른 시스템으로 나눠야 한다.
  - 전투 중 내정 노동을 멈출지는 디렉터 결정 ①.
- 명령/이벤트화:
  - 플레이어 진입점은 사실상 없다(자동 물류). 관련 명령: `setFieldCrop`, `setTileModuleEnabled`(전력 경계), `debugAddResource`(`commands.ts:167-190`).
  - 이벤트: `itemsStored`(`actionLogistics.ts:227-232`)뿐이다. 하역·선반 내려놓기·상자 생성에는 이벤트가 없다.
  - `GameEvent` 후보: `items.stored` / (해석) `items.shelved`, `crate.created`(UI·로그용 — 지금 코드에는 없음).
- 저장 형식:
  - `ShelfIndexCache`의 `Int32Array`(`shelfIndex.ts:29`, `api.ts:467-469`)가 `world.shelfIndex`에 들어 있다 → `canonicalJson`이 throw한다. world 밖 파생 캐시로 빼거나 `number[]`로 바꿔야 한다.
  - `GroundItem.inCrate?: true` 같은 선택 키는 mutate 코드에서 `undefined` 대입 대신 `delete`로 지워야 한다.
  - `arriveHaul`의 `Infinity`(`actionLogistics.ts:191`)는 지역 변수라 저장되지 않는다.
- 순수 함수 → 제자리 mutate:
  - 공급 주장(`getSupplyClaims`)은 저장하지 않고 매번 유도한다 → 그대로 두기 좋다.
  - 2단계 "확인 후 차감" 코드(`takeRemoteInputs`, 수리 차감)는 제자리 mutate에서도 순서만 지키면 된다.
  - `world.items` 키 순서: 새 엔진은 키를 정렬해서 저장하므로(`'i10' < 'i2'`), 불러온 뒤 삽입 순서가 바뀐다. 구현은 모두 `seq`로 다시 정렬하므로(`supply.ts:238-240`, `jobCandidates.ts:343-345`, `actionLogistics.ts:109`) 영향이 없다. 이 정렬은 반드시 유지해야 한다.

### 테스트
- 그대로 쓸 것:
  - `items.test.ts` 전체(13, 순수·config 유도).
  - `foodLogistics.test.ts` `MAP-110 R3 structure specs`(2, config 고정 1곳).
- 고쳐 쓸 것:
  - `foodLogistics.test.ts` `WLD-190`(2) · `WLD-191 logistics plan A`(6) · `WLD-192`(2) — 불변식(왕복 없음, `destRank > srcRank`, 냉동 랙에 비부패 금지, G5 간격)은 그대로 살리고, 월드 하네스(`step`/`runUntil`/`withBuilt`)와 틱 단위만 새로.
  - `stockpile.test.ts` `W2-4.5 ⑤ oracle`(2, 순수 조회 대 오라클).
- 다시 써야 할 것:
  - `stockpile.test.ts` 나머지(구 월드 하네스·해치 전제).
  - `foodLogistics.test.ts` `MAP-111` 9개(구 명령 경로·세이브 형식).

### 크기·위험: **중간** (≈1,250줄)
- 위험: 해치 중심 저장 구조가 새 게임 설계에 따라 반쯤 바뀔 수 있다. 할당마다 하는 전체 스캔은 30TPS에서 비용이 3배가 된다.

### 내정 → 전투 최소 인터페이스 (지금 코드의 경계를 일반화한 것)
- `isRaidActive(): boolean` — 잔해 동결 판정(`combatGating.ts:62`).
- `evacuationZone(): ReadonlySet<TileIndex> | null`와 `isPawnExemptFromEvacuation(pawnId)` — 운반 후보 칸 제한(`jobCandidates.ts:836-840`, `combatGating.ts:111-113`).
- `pawnUnavailable(pawnId): boolean` — 징집 등 작업 배정 제외(`jobs.ts:34`).
- 들어오는 이벤트: `lootDropped { tile, items }` → 출고 전용 상자 생성(`combatStep.ts:696`).
- 나가는 호출: `takeFromStock(kind, amount): boolean` — 전투 쪽 소모품 인출(`commandCombat.ts:139-142`).

---

## ⑩ 제작 — 구 저장소 이름: `WLD-206` 사물함 제작 허브(`lockerCraft`, `setLockerCraft`, `craftSlot:<lockerId>:<slot>`, `LockerRecipeId` = `parts`·`empAmmo`·`firstAidKit`), `R4-05` 작업대 양보(`preemptBench`, `protectProgressAt`)
- 범위: 내정 코어 목록 대상(**범용 제작 기제**) + 변동 구역(**사물함·결과물**)
- 코드 기준 사실: **제작은 `combatLocker`에서만 일어난다.** 다른 제작대는 없다(`grep -rn 'craft\|Craft' src/sim src/data` 결과 전부 사물함 경로).
  - 비교용 사실: 조리(화로)와 연구(연구대)도 "작업대 예약 + 진행도 + 양보" 구조지만 각자 따로 구현되어 있다. 조리는 재료를 직접 들고 오고, 진행도는 job 안에 있어서 취소하면 사라지며, 결과물은 발밑에 떨어진다(`actionLifeCook.ts:295-332`). 셋이 공유하는 범용 모듈은 `preemptBench`(`autonomy.ts:27-31`)와 `assignOne`의 양보 루프(`jobCandidates.ts:753-791`)뿐이다.

### 위치
- 파일:
  - `src/sim/world/actionLocker.ts` (360) — `arriveLockerCraft` `:99-113`, `takeRemoteInputs` `:237-273`, `workLockerCraft` `:276-344`, `withLockerState` `:346-360`.
  - `src/sim/world/lockerWorld.ts` (81) — `readCraftSlot` `:14-24`, `readLockerCraftSlots` `:44-46`, `isLockerCraftPaused` `:64-66`.
  - `src/sim/world/commandLocker.ts` (176) — `setLockerCraft` `:97-174`(거부 순서, 환불 `:145-155`, 보유자 취소 `:156`).
  - `src/sim/world/jobCandidates.ts` — `lockerCraftCandidates` `:654-721`, 양보 루프 `assignOne` `:753-791`.
  - `src/sim/world/autonomy.ts:27-31` — `preemptBench`.
  - 연결: `actions.ts:79-80,112`, `actionMove.ts:184`, `aiWorld.ts:54-56,90-91`, `needsWorld.ts:120-122`, `gait.ts:22-24`, `jobPrimitives.ts:207`, `realtime.ts:92-99`(예약 키 정규식 파싱 → 전력), `saveValidateCombat.ts:156-184`.
- 주요 타입:
  - `LockerCraftJob` (`world/types/jobs.ts:352-358`), `LockerCraftSlot` (`world/types/api.ts:500`)
  - `LockerRecipeSpec`·`LockerRecipeId` (`world/types/config.ts:186-201`), `BenchContest` (`world/types/entities.ts:144` 근처 `kind: 'cook'|'craft'|'research'`)
- config:
  - `src/data/combatWorldConfig.ts:33-45` — `lockerCraft.maxCount 99`, 레시피 3종(입력·출력·`workTicks 300`·연구)
  - `src/data/workConfig.ts:22` — `protectProgressAt 0.5`, `:28` 작업 열 `crafting`
  - `src/data/buildConfig.ts:401-409` — 사물함 `initialState`(슬롯 6키)
  - `src/data/powerConfig.ts:49,62` — 제작 부하(PWR-72)
- 테스트:
  - `src/sim/world/lockerHub.test.ts` (76개 중 제작 관련 약 16개: `WLD-206 locker crafting hub` 11 `:871-1015`, 명령 2 `:397,425`, 읽기 2 `:248,298`, 세이브 왕복 1 `:1176`)
  - `src/sim/world/autonomy.test.ts` `③ 작업대 양보` (`:100-180`, 순수 `preemptBench` 4개 + 월드 경합 2개 이상)
  - `src/sim/power/lockerPower.test.ts` (10, 변동), `src/sim/world/empAmmo.test.ts` (12, 변동)
- 명세:
  - `docs/spec/world.md:744-749` `WLD-206`(우선), `docs/spec/autonomy.md:80-82` `R4-05` 작업대 선점
  - `docs/spec/map.md` §4-13 `MAP-120~126`(사물함 — 변동), `docs/spec/power.md:171,176` `PWR-72`·`PWR-74`(변동)

### 범용 기제 ↔ 결과물 분해 (떼어 쓰기 판정)
| 기제 | 지금 위치 | 사물함·전투에 묶인 정도 | 떼어 쓰기 |
|---|---|---|---|
| 작업대(슬롯) 예약 | 예약 키 `craftSlot:<id>:<slot>`(`jobCandidates.ts:685`, `commandLocker.ts:138`), `applyAssignment` `:723-750` | 키 문자열을 `realtime.ts:95`가 정규식으로 파싱해 전력 부하에 쓴다 | 손봐서(예약 맵은 작업 시스템 카드 소관, 키 파싱은 없앤다) |
| 재료 확보 | `takeRemoteInputs`(`actionLocker.ts:237-273`) — 해치 → 자재 랙 원격 차감(WLD-192 순서), 단위 첫 작업 틱(`:294-298`) | 묶임 없음. 다만 주장(claims) 미반영, `kind as never` 캐스트(`:242,258`) | 손봐서 |
| 진행도 저장·보존 | `building.state`의 평면 키 `craft0Recipe/Count/WorkDone`(`lockerWorld.ts:14-24`, `actionLocker.ts:314-326`) | 사물함 `initialState`(`buildConfig.ts:401-409`), 슬롯 2개 고정(`0 \| 1`) | **다시 씀**(타입 있는 슬롯 배열로) |
| 레시피 지정·환불 | `setLockerCraft`(`commandLocker.ts:97-174`) — 연구 잠금, 다른 레시피로 바꾸면 입력 환불(증발 0) | 대상 검사가 `combatWorld.lockerKinds`(`:102`) | 규칙은 살리고 다시 씀 |
| 50% 양보 | `preemptBench`(`autonomy.ts:27-31`) + `assignOne` 루프(`jobCandidates.ts:753-791`) | 묶임 없음(조리·연구·제작 공용) | **그대로 옮김**(`preemptBench`) / 루프는 손봐서(아래 mutate 주의) |
| 작업 속도·XP | `domesticMultiplier × getWorkSpeedWithModifiers(skills.crafting, …)` + `trainSkill`(`actionLocker.ts:302-312`) | 묶임 없음 | 다른 카드(작업·스킬) 공용 |
| 결과물 배출 | `output.kind 'item'` → `world.storage`, `'ammo'` → `combat.ammoStock`(`actionLocker.ts:327-337`) | `ammo` 분기는 전투 | 배출 경로 = 손봐서 / **결과물 종류 = 변동 구역 — 보류** |
| 일시정지 | `isLockerCraftPaused = battleFormation.active ∨ combatPowerMode`(`lockerWorld.ts:64-66`) | 소집·전투 전력 전환 = 변동 | 경계값으로만 받는다 |
| 전력 조건 | T2 이상은 `isCombatLockerPowered`일 때만 진행(`actionLocker.ts:290`) | 사물함 티어 = 변동 | 경계값으로만 받는다 |

### 의존
- 다른 도메인: 연구(`isBuildingUnlocked`, `commandLocker.ts:126`), 물류(`storageRackStacks`), 스킬(`trainSkill`), 무드·조명·노출(`domesticMultiplier`, `realtime.ts:191-200`), 작업 우선순위(`workPrioritiesById[...]['crafting']`).
- UI/렌더: `src/ui/hubSheet.test.ts` 등이 `setLockerCraft`를 보낸다. sim은 UI를 모른다.
- 변동 구역 경계:
  - 일시정지 입력 `battleFormation.active`, `combat.combatPowerMode`(`lockerWorld.ts:65`)
  - 전력 입력 `isCombatLockerPowered(locker)`(`actionLocker.ts:290`)
  - 전력 출력 `craftingLockerIds`(`realtime.ts:92-99` → `power/lockerLoad.ts:9-28`)
  - 결과물 `combat.ammoStock.emp`(`actionLocker.ts:333-336`)
  - `firstAidKit`은 만들기만 하고 sim 어디에서도 소비하지 않는다(`items/types.ts:52-56` 주석 "the rule that consumes it is not in the SSOT yet"; `grep firstAidKit src/sim` 결과 소비처 0).

### 건강
- 등급: **B** — `WLD-206`·`R4-05`와 맞고 테스트도 좋다(진행도 보존, 2슬롯 2명, 환불, T2 정전, 50% 경계). 다만 범용성이 0이고 경미한 문제가 몇 개 있다.
- 발견:
  - (중간) 후보 생성 때 재료 확인이 공급 주장을 빼지 않는다(`jobCandidates.ts:688-700`). 명세 `WLD-206`은 "입력을 원격 차감할 수 있음 — `WLD-192`"를 요구하고, `WLD-192`는 "공급 주장 뺀 값"으로 정의한다 → **명세와 작은 어긋남**. 반대로 `getSupplyClaims`에는 `lockerCraft` 경우가 없어서(`supply.ts:77-129`), 제작 중 입력을 다른 작업이 모른다.
  - (중간) **자재 랙에서 입력을 가져오는 경로에 테스트가 없다**(`lockerHub.test.ts`·`empAmmo.test.ts`에 `rack` 0건). 해치 경로만 검증된다.
  - (낮음·하드코딩/ARCH-18) 작업 열을 문자열 `'crafting'`으로 직접 쓴다(`jobCandidates.ts:663,774`). 다른 작업은 `config.work.<x>.workType`을 쓰는데 `WorkConfig`에는 `crafting` 항목이 없다(`workConfig.ts:44-48`).
  - (낮음) 제작 완료 이벤트가 없다(`workLockerCraft`에 `events` 인자 자체가 없음, `actionLocker.ts:276-281`) → 로그·UI가 완료를 알 수 없다.
  - (낮음) T2 정전 중에는 작업자가 진행 없이 슬롯 예약을 계속 쥐고 서 있다(`actionLocker.ts:290` `return world`). 명세상 허용이다.
  - (낮음) `preemptBench`의 우선순위 숫자 `3`·`1`·`2`(`autonomy.ts:28`)는 ★/○/▽ 기호의 인코딩이다(밸런스 수치는 아님).
  - (낮음) 전력 쪽이 예약 키 문자열을 정규식으로 파싱해 제작 중 사물함을 찾는다(`realtime.ts:95`) → 키 형식이 사실상 프로토콜이 되어 있다.
  - 세이브: 슬롯 6키 형태 검사(`saveValidateCombat.ts:167-184`), 작업 형태(`:156`). `schemaVersion 1` 유지.
  - 비결정·전역·mutate: 없음(`Object.entries(recipe.input)` 순서 = config 순서, 결정적).

### 판정
- **범용 제작 기제: 다시 씀(작음)** — 규칙(WLD-206 진행도 보존·단위 시작 원격 차감·레시피 변경 환불·슬롯당 1명, R4-05 50% 보호)은 살린다. 코드는 사물함 이름·상태 키·전투 config에 묶여 있어 새로 짜는 편이 짧다. 예외로 **`preemptBench`는 그대로 옮김**.
- **사물함·EMP 탄·구급킷(결과물)·일시정지/전력 조건: 변동 구역 — 보류.**

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 레시피 `workTicks 300`(`combatWorldConfig.ts:36-41`)은 "작업 속도 1.0으로 1틱 = 1" 단위(10TPS)다. 30TPS에서 그대로 쓰면 3배 빨라진다 → (해석) `작업초`와 `progress += speed × dt` 같은 초 단위로 환산해야 한다. `maxCount 99`는 그대로.
- RNG 스트림: 없음.
- 전투 중 콜로니 시계 정지 (해석): 제작 진행·후보 생성 = colony 시계. 구판도 소집·전투 전력 때 제작을 멈추므로(`lockerWorld.ts:64-66`) 행동이 일치한다. 일시정지 조건을 "콜로니 시계 정지"로 대신할지는 디렉터 결정 ①.
- 명령/이벤트화:
  - `setLockerCraft {buildingId, slot, recipe, count}` → `GameCommand` 1종(이름·대상은 새 설계 몫). 거부 사유 `unknownBuilding → notApplicable → invalidSlot → invalidRecipe → invalidCount → researchLocked`(`commandLocker.ts:98-130`).
  - 이벤트 후보: 제작 완료(지금은 없음).
- 저장 형식: 슬롯이 `building.state`의 문자열 키 가방(`BuildingStateValue = number|boolean|string|null`, `map/types/buildings.ts:123`)이다. JSON-plain이긴 하지만 타입이 없다 → 타입 있는 배열 권장(해석).
- 순수 함수 → 제자리 mutate 주의:
  - **`assignOne`은 "시험 세계"를 만들어 보고 버린다.** `pickAvailable(world)`를 먼저 계산하고, `preemptBench`로 만든 `trial`에서 다시 `pickAvailable`을 부른 뒤 결과가 맞을 때만 채택한다. 변화 판정도 `trial === world`(`jobCandidates.ts:756,786-789`)다. 제자리 mutate에서는 `structuredClone` 후 시도하거나 "부작용 없는 후보 계산 → 확정 적용" 두 단계로 바꿔야 한다.
  - 같은 참조 비교 관용구(`next !== result`, `commands.ts:108-116`)도 같은 문제를 가진다.

### 테스트
- 그대로 쓸 것: `autonomy.test.ts` `③ 작업대 양보`의 순수 `preemptBench` 단위 테스트(`:145-175`).
- 고쳐 쓸 것: `autonomy.test.ts` 월드 경합 시나리오(`:177~`) — 하네스만 새로.
- 다시 써야 할 것: `lockerHub.test.ts` `WLD-206` 묶음(11), 명령 2, 세이브 1 — 사물함 전용이다. 다만 시나리오 목록(진행도 보존·환불·2슬롯·T2 정전·50%)은 새 범용 제작 테스트의 명세로 그대로 살린다. **자재 랙 입력 경로 테스트를 새로 추가해야 한다.**
- 보류(변동): `lockerPower.test.ts`(10), `empAmmo.test.ts`(12).

### 크기·위험: **작음** (범용 기제 ≈430줄)
- 위험: 내정 레시피 "강철→부품"(`combatWorldConfig.ts:36`)이 변동 구역인 사물함에만 붙어 있다. 사물함 재설계에 따라 범용 제작대가 놓일 자리가 사라질 수 있다.

### 내정 → 전투 최소 인터페이스
- `isCraftingPaused(): boolean` — 지금 = 소집 진행 ∨ 전투 전력 모드(`lockerWorld.ts:64-66`).
- `isBenchPowered(benchId): boolean` — 지금 = T2 이상 사물함 전력(`actionLocker.ts:290`).
- `benchCraftingIds(): BenchId[]` → 전력 쪽 부하 입력(지금 `craftingLockerIds`, `realtime.ts:92-99`).
- `deliverCraftOutput(output)` — 아이템이면 저장고, 전투 소모품이면 전투 재고(지금 `combat.ammoStock`, `actionLocker.ts:327-337`).
- `pawnUnavailable(pawnId)` → 작업 취소(슬롯 진행도 보존).

---

## (추가함) 건설·청사진·철거·지정 — 구 저장소 이름: `MAP-20~29` 구조물·청사진·지정, `MAP-50~54` 설비 배치, `MAP-72/73` 지붕 받침·붕괴, `MAP-82` 식물 위 청사진 자동 베기(`autoClear`), `MAP-111` 밭 즉시 배치/철거, `MAP-112` 잔해 재건설 자동 정리, `WLD-41/47/51/71/150~152/158`
- 범위: 추가함(공용 기반). **방벽·성문·요새화(`fortification`, `upgradeOf`, `facing`)·구조물 체력의 전투 측면(`MAP-70/71/74`)·허브 이설·티어(`MAP-120~126`)는 변동 구역 — 경계만 적는다.**

### 위치
- 파일 (맵 순수 계층):
  - `src/sim/map/construction.ts` (714) — `placeBlueprints` `:72`, `cancelBlueprints` `:184`, `undoLastPlacement` `:221`, `isBlueprintAwaitingClear` `:262`, `getMissingCost` `:272`, `addDelivery` `:292`, `addBlueprintWork` `:313`, `getBlueprintWork` `:325`, `getBlueprintSkillHurdle` `:341`, `completeBlueprint` `:348`, `designate` `:441`, `cancelDesignations` `:496`, `getDesignationWork` `:531`, `completeHarvest` `:570`.
  - `src/sim/map/buildings.ts` (291) — 발자국·접근 칸·깃발·`placeBuildingBlueprint` `:230`.
  - `src/sim/map/autoClear.ts` (52), `autoClearWithdraw.ts` (32) — MAP-82.
  - `src/sim/map/tiles.ts` (66).
  - `src/sim/map/structureHealth.ts` (316) — 지붕 받침 `computeRoofSupportMask`·`collapseUnsupportedRoofs`는 일반. 피해·통행 분류는 변동.
- 파일 (월드 연결):
  - `src/sim/world/commandMap.ts` (414) — `applyBlueprintCommand` `:161-256`, `applyPlaceBuilding` `:258-311`, `demolishFieldsAtOnce` `:317-341`, `applyDesignationCommand` `:343-414`. `applyUpgradeCommand` `:104-159`는 변동.
  - `src/sim/world/actionWorkLabor.ts` — `harvestWork` `:31-128`, `buildWork` `:130-215`.
  - `src/sim/world/jobCandidates.ts` — `harvestCandidates` `:190-229`, `blueprintCandidates` `:231-323`, `structureRepairCandidates` `:561-600`(변동 경계), `isCandidateCombatBlocked` `:139-162`.
  - `src/sim/world/structureWorld.ts` (120) — 제거된 대상 작업 정리 `:49-56`, 지붕 붕괴 `:64-85`, 구조물 수리 `:93-120`.
  - `src/sim/world/structureFeature.ts` (57).
  - `src/sim/world/step.ts:157-169`(교전 중 잔해 작업 해제), `:200-260`(깃발 재계산).
  - `src/sim/world/fortWorld.ts:22-48` `refundCancelledBlueprints`(일반 환급 함수가 성채 파일에 들어 있음).
- 변동 구역 파일(경계만): `src/sim/map/fortification.ts` (374), `src/sim/map/hubs.ts` (251), `src/sim/world/fortWorld.ts` (79), `combatGating.ts`.
- config: `src/data/buildConfig.ts` — 구조물 표(비용·`workTicks`·`skillHurdle`·`maxHp`·`passable`·`roomBoundary`·`conductsPower`·`requiredResearch`·`fortification`·`upgradeOf`), `:446-449` `demolish {workRatio 0.5, refundRatio 0.5}`, `:450-452` `roofSupport.rangeTiles 6`, `:455-457` `relocation`(변동), `:460-468` `lockerTiers`(변동), `:469-471` `structureRepair.speedRatio 2`. `src/data/mapConfig.ts` 오브젝트 `harvest`·`clearForBuild`. `src/data/workConfig.ts:37-44` `designationWork`·`construction`.
- 테스트:
  - 맵 순수: `src/sim/map/construction.test.ts` (29), `buildings.test.ts` (19), `autoClear.test.ts` (33), `roofSupport.test.ts` (11)
  - 월드: `src/sim/world/autoClearWorld.test.ts` (8), `structureWorld.test.ts` (17), `commands.test.ts` (35 중 일부), `foodLogistics.test.ts` `MAP-111`·`MAP-112`(약 11)
  - 변동: `fortification.test.ts` (47), `hubs.test.ts` (35), `structureHealth.test.ts` (19, 피해 부분)
- 명세: `docs/spec/map.md` §4-3(`MAP-20~29`), §4-7(`MAP-50~55`), §4-9 일부(`MAP-72/73`), §4-11(`MAP-82`), `docs/spec/foodLogistics.md` `MAP-111`·`MAP-112`(우선). 변동: §4-10 `MAP-75~79`, §4-13 `MAP-120~126`.

### 의존
- 다른 도메인:
  - 깃발 `dirtyFlags {nav, room, power, hvac, safeZone}` → 길찾기·방·전력망·공조·안전구역 재계산(`buildings.ts:165-195`, `step.ts:203-246`).
  - 아이템 낙하: 철거 환급·취소 환급(`actionWorkLabor.ts:69-74`, `commandMap.ts:231-242`).
  - 연구 잠금(`commandMap.ts:172-180,264-279`), 식량(밭·`cropsByTile` 정리 `step.ts:230-240`, 덤불 재성장 `actionWorkLabor.ts:78-107`), 작업·스킬(`trainSkill`, `getWorkSpeedWithModifiers`).
- UI/렌더: `src/ui/buildEdit.ts`·`targets.ts`·`selection.ts`가 `placeBlueprints`·`designateHarvest` 등을 보낸다. sim은 UI를 import하지 않는다(ARCH-01 확인).
- 변동 구역 경계 (오가는 값):
  - **일반 경로 안에 섞인 분기:**
    - `completeBlueprint`가 `relocateFromBuildingId`/`upgradeBuildingId`면 `completeHubBlueprint`로 넘긴다(`construction.ts:356-358`). 업그레이드 사슬(`upgradeOf`)과 `facing`도 처리한다(`:396-427`).
    - `getMissingCost`·`getBlueprintWork`가 허브 이설·티어를 분기한다(`construction.ts:276-280,326-334`).
    - 철거 환급·작업량이 성채 누적 비용·작업량을 쓴다(`getStructureTotalCost/Work`, `construction.ts:548,631`).
    - `placeBlueprints`의 `notUpgradable`·`outward` 처리(`:97-100,151-158`).
    - `designate`의 `relocateOnly`와 업그레이드 대기 판정(`:458-473`).
  - 전투 → 건설:
    - 습격 진행 `combat.raid !== null` → 잔해 동결(`combatGating.ts:61-74`)과 구조물 수리 금지(`jobCandidates.ts:569`, `combatGating.ts:88-89`).
    - 피격 칸 수리 잠금 `combat.lastHitTickByTile`(`combatGating.ts:24-38`, CMB-44).
    - 구조물 파괴 → 잔해 오브젝트, 업그레이드 청사진 취소 → `refundCancelledBlueprints`(`combatStep.ts:199`).
      - (2026-12-19 덧붙임) 이 구판 파괴·수리 흐름은 디렉터의 새 규칙(파손 상태: 사라지지 않고 잔해 바닥으로 남음, 수리비는 건설비의 약 30%, 부분 손상은 시간만)으로 대체된다. 변동 구역 — 보류.
    - 대피 구역(`jobCandidates.ts:836-840`).
  - 건설 → 전투: 레지스트리 속성 `maxHp`·`enemyPassable`·`fortification`·`defense`·`roofSupport`.

### 건강
- 등급: **B** — 명세 대조가 매우 촘촘하다(거부 순서·Undo·자동 베기 회수·밭 예외까지 테스트로 고정). 경미하지만 구조적인 결합(성채·허브 분기, typed array)이 있다.
- 발견:
  - (중간·구조) **일반 건설 함수 안에 변동 구역 분기가 들어 있다**(위 경계 목록). 성채·허브를 빼면 `completeBlueprint`·`getMissingCost`·`getBlueprintWork`·`completeHarvest`·`placeBlueprints`·`designate`를 모두 손봐야 한다.
  - (중간·저장/새 엔진) `MapState.buildingIdByTile`·`roomIdByTile`이 `Int32Array`다(`map/types/state.ts:34,83`). 완공·철거마다 `new Int32Array(...)`로 복사한다(`construction.ts:375,612`). 지금은 저장하지 않고 불러올 때 재생성하지만(`buildings.ts:70-105`), 새 엔진의 world 안에 두면 `canonicalJson`이 throw한다.
  - (중간·성능) `blueprintCandidates`가 청사진마다, 자원마다 `findSupplySource` → `listSupplySources`로 전 아이템 필터+정렬을 한다(`jobCandidates.ts:265-275`, `supply.ts:238-240`). 이것이 유휴 정착민마다 매 틱 반복된다. 설비 청사진 덮개 조회도 칸마다 전 청사진을 돈다(`buildings.ts:214-223`, `construction.ts:167-179`).
  - (낮음·ARCH-18) 종류 id로 분기하는 곳: `kind === 'roof'`(`construction.ts:80`. 명세 `MAP-21`이 "지붕 `roof`만"이라고 이름을 쓰긴 함), `objects[tile] === 'debris'`(`combatGating.ts:62`, 잔해 동결).
  - (낮음·중복) 청사진 취소 환급 + 보유자 취소 코드가 두 벌 있다: `commandMap.ts:231-248` = `fortWorld.ts:22-48`. 게다가 일반 헬퍼가 성채 파일에 있다(`structureWorld.ts:14`가 import).
  - (낮음·낡은 주석) `construction.ts:259-260` "Other objects (e.g. debris…) never hold construction" — `MAP-112`로 잔해도 `clearForBuild`가 되어 틀린 말이다. `structureWorld.ts:6,47`의 "bills"는 R3에서 Bill이 삭제됐다. `combatGating.ts:76-90` "keeps its stage and reservation" — 잔해 동결 deliver/build는 실제로 배정 직전에 취소된다(`step.ts:157-169`, 명세 `MAP-112`와 일치).
  - (낮음) `applyDesignationCommand`의 채집 재성장 검사가 `toIndex`를 범위 검사 없이 쓴다. 음수 x는 다른 행의 칸이 된다(`commandMap.ts:377-381`). 영향은 미미하다(그 칸에 이번에 생긴 채집 지정이 있어야 오작동).
  - (낮음) 밭 즉시 철거(`commandMap.ts:317-341`)는 그 칸의 파종·수확 작업을 취소하지 않는다(탭 전환 `MAP-111`은 취소를 명시, 철거는 명세가 말하지 않음). 이후 처리는 식량 카드에서 확인하지 못했다.
  - 명세 일치 확인: `MAP-21` 거부 순서(`construction.ts:91-133`), `MAP-111` `fieldSiteInvalid`·`naturalObject`(`:52-69,101-108`), `MAP-112` 교전 중 해제(`step.ts:157-169`), `MAP-82` ①~⑦(`autoClear.ts`, `autoClearWithdraw.ts`, `isBlueprintAwaitingClear`). 어긋남은 찾지 못했다.
  - ARCH-03·05·전역: 위반 없음. `Object.keys(blueprints)` 순서는 `sortCandidates`의 전체 타이브레이크(`jobCandidates.ts:176-188`)로 결정적이다.
  - 세이브: 구조물·청사진 종류 검사, `facing`, `autoClear === true`(`save.ts:65-110`), `structureHp` 정규화(`save.ts:36-46`), `buildingIdByTile` 재생성 중 겹침이면 `invalidSave`(`buildings.ts:96-99`).

### 판정: **손봐서 옮김** — 일반 기제(청사진 배치·취소·Undo·지정·자원 투입·작업·완공·철거 환급·자동 베기·지붕 받침)
- 성채(`fortification.ts`, 업그레이드 사슬, `facing`)·허브 이설/티어(`hubs.ts`)·구조물 체력의 피해 측면은 **변동 구역 — 보류**.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱:
  - 모든 `workTicks`(구조물·설비·지정 `harvest.workTicks`)는 "속도 1.0 × 1틱 = 1"(10TPS) 단위다 → (해석) 초 단위로 환산한다.
  - 덤불 재성장 `forage.regrowHours * ticksPerGameHour`(`actionWorkLabor.ts:99`) → colony 시계 초로.
  - 구조물 수리 속도(`structureWorld.ts:115`)도 틱당이다.
- RNG 스트림: 없음(건설 경로에서 난수 0. 폐허 부품·직물은 맵 생성 때 미리 뽑혀 저장됨 `ruinParts`·`ruinTextile`).
- 전투 중 콜로니 시계 정지 (해석):
  - colony 시계: 건설·철거·채집 작업 진행, 후보 생성.
  - 즉시 처리: 명령(청사진 배치·취소·지정) — 언제든 받을 수 있다.
  - real 시계 후보: 지붕 붕괴(파괴의 즉시 결과)·잔해 생성 같은 "맵 변경의 즉시 결과"는 전투 중에도 일어난다.
  - 구판은 전투 중에도 일반 건설을 막지 않는다(잔해 칸·피격 칸만 막음). 그래서 콜로니 시계로 옮기면 행동이 바뀐다 → 디렉터 결정 ①.
- 명령/이벤트화:
  - `GameCommand` 후보: `placeBlueprints {structure, tiles, outward?}`, `cancelBlueprints {tiles}`, `undoLastPlacement`, `placeBuilding {building, x, y, rotation}`, `designateHarvest {designation, tiles}`, `cancelDesignations {tiles}`, `setFieldCrop`. 변동: `upgradeStructures`, `placeRelocation`, `upgradeHub`.
  - 주의: 구판은 칸 단위로 일부만 거부하고 나머지는 받는다. 칸마다 `blueprintRejected`/`designationRejected` 이벤트를 낸다(`commandMap.ts:202-214,362-374`). 새 엔진의 `{ok:false}` → `command.rejected` 1건 모델과 맞지 않는다 → "부분 성공 = `ok:true` + 칸별 거부 이벤트"로 정하는 규약이 필요하다(해석).
  - 이벤트 후보: `blueprintPlaced`·`blueprintCancelled`·`blueprintRejected`·`buildingRejected`·`designationRejected`·`harvestCompleted`·`structureCompleted`·`buildingCompleted`·`roofCollapsed`·`roomFormed`.
- 저장 형식:
  - `buildingIdByTile`·`roomIdByTile`(Int32Array)은 world 밖 파생 캐시로 빼야 한다. `computeRoofSupportMask`(Uint8Array)는 지역 값이라 괜찮다.
  - 선택 키 `facing?`·`autoClear?: true`·`relocateFromBuildingId?`·`upgradeBuildingId?`·`upgradeTier?`는 mutate 코드에서 `undefined` 대입 대신 `delete`.
  - `structures.<layer>`는 칸 수(120×90 = 10,800) 길이의 `(kind|null)[]` 배열이다 → JSON-plain은 맞지만 해시·저장 크기가 크다(해석).
  - 새 엔진은 버전이 다르면 거부만 하고 내용 검사는 하지 않는다 → 구판 내용 검증기(`save.ts:65-110`)를 옮길지 정해야 한다.
- 순수 함수 → 제자리 mutate 주의:
  - 맵 함수 전부가 "바뀐 배열만 새로, 나머지는 같은 참조"(`MAP-29`)를 계약으로 한다. 테스트도 그 참조 동일성을 검사한다(`construction.test.ts`에 `toBe(map…)` 15건, `deepFreeze` 2건, `autoClear.test.ts` 6/5건).
  - 변화 판정을 참조 비교로 하는 곳: `collapse.map === world.map`(`structureWorld.ts:73`), `designations ?? map.designations`(`autoClear.ts:51`), `if (placed.length === 0) return { map, … }`.
  - 제자리 mutate로 가면 "바뀌었나"를 반환값 플래그로 바꿔야 한다. 그리고 거부 시 원상 유지를 보장하려면 판정을 먼저 끝내고 쓰기를 나중에 해야 한다(지금 코드도 대체로 그 순서다).

### 테스트
- 그대로 쓸 것: 없음 (아래 고쳐 쓰기가 대부분 소폭).
- 고쳐 쓸 것:
  - `construction.test.ts`(29) · `buildings.test.ts`(19) · `autoClear.test.ts`(33) · `roofSupport.test.ts`(11) — 규칙 assertion(거부 순서·환급 내림·깃발 표·자동 베기 회수)은 그대로 살린다. MAP-29 참조 동일성·`deepFreeze` 검사는 mutate 모델이면 지우고, typed array 비교는 바꾼다.
  - 성채·허브가 섞인 케이스는 분리한다.
- 다시 써야 할 것: `autoClearWorld.test.ts`(8), `structureWorld.test.ts`(17), `commands.test.ts`의 건설 부분, `foodLogistics.test.ts` `MAP-111/112` — 구 월드 하네스(`step`/`runUntil`/틱 단위) 의존. 시나리오(나무 위 벽 → 자동 벌목 → 완공, 습격 중 잔해 청사진 후보 0)는 명세로 살린다.
- 보류(변동): `fortification.test.ts`(47), `hubs.test.ts`(35), `structureHealth.test.ts` 피해 부분.

### 크기·위험: **큼** (일반 기제 ≈2,100줄 + 월드 연결이 작업·아이템·깃발 재계산·식량에 걸침)
- 위험: 일반 완공·비용 경로에서 성채·허브 분기를 걷어내는 작업과, 맵 캐시를 world 밖으로 빼는 작업을 함께 해야 한다. 길찾기·방·전력 카드와 순서를 맞추지 않으면 깃발 재계산이 끊긴다.

### 내정 → 전투 최소 인터페이스
- `isRaidActive(): boolean` — 잔해 칸 해체·청사진 동결, 구조물 수리 금지(`combatGating.ts:61-74`, `jobCandidates.ts:569`).
- `isTileCombatLocked(tile): boolean` — 피격 직후 수리·건설 잠금(지금 `combat.lastHitTickByTile` + `isRepairLockedByCombat`, `combatGating.ts:24-27`).
- 들어오는 이벤트: `structureDestroyed { key, buildingId, tiles, cancelledBlueprints }` → 작업 정리·투입분 환급(`structureWorld.ts:49-56`, `fortWorld.ts:22-48`, `combatStep.ts:199`), 잔해 오브젝트 생성.
  - (2026-12-19 덧붙임) 구판 경계 기록이다. 디렉터의 새 규칙에서는 제거·환급이 아니라 '파손됨/수리됨' 상태 변화로 읽는다. 변동 구역 — 보류.
- 들어오는 값: 손상 기록(지금 `map.structureHp`) → 수리 후보(`jobCandidates.ts:561-600`).
- 나가는 값: 건설 레지스트리의 전투 속성(`maxHp`·`enemyPassable`·`roofSupport`·`defense`) 읽기 전용 조회.
- 공통: `evacuationZone()`, `pawnUnavailable(pawnId)`.

---

## 디렉터 결정 필요
1. **전투 중(콜로니 시계 정지) 내정 노동을 멈추는가.** 구판은 제작만 소집·전투 전력 때 멈추고(`lockerWorld.ts:64-66`), 건설·운반은 잔해 칸·피격 칸만 막는다(`combatGating.ts:24-74`). 새 엔진에서 이 시스템들을 `colony` 시계에 두면 전투 중 건설·운반이 전부 멈춘다. 이 결정이 세 카드의 시계 배치를 정한다.
2. **해치(쉘터) 중앙 저장고 개념을 유지하는가.** 물류 순위표(해치 2/1), 가상 8칸(`WLD-102`), 선반 인덱스의 "해치까지 거리" 정렬(`shelfIndex.ts:13-26`), 수리·제작 원격 공제가 모두 해치 좌표·해치 재고를 전제로 한다. 이식 범위가 이것에 달려 있다. (제안 아님 — 의존 사실만)
3. **내정 레시피(강철 → 부품)가 변동 구역인 사물함에만 붙어 있다**(`combatWorldConfig.ts:36`). 범용 제작대가 어디에 놓일지는 설계 결정이다.
4. **구급킷은 만들기만 하고 소비처가 없다**(R5 해석 ⑦, `items/types.ts:52-56`). 변동 구역(지혈) 설계와 함께 정해야 한다.
5. **게임 시간 압축 비율**(구판 1틱 = 게임 내 9.6초, 게임 1시간 = 375틱). 틱 단위 수치(작업량·G5 쿨다운·재성장 시간)를 새 엔진의 초로 바꿀 환산 기준이 아직 없다(새 엔진 `Clock`에는 압축 개념이 없음).
6. **이설(`relocatableOnly`)·건물 티어 업그레이드 기제**는 데이터상 범용이지만 허브(변동)에만 쓰인다. 범용 건설 기제로 남길지 정해야 한다.

## 메인 세션 참고 (설계 아님 — 이식 규약 결정)
- 새 엔진에는 **파생 캐시(world 밖, 저장 안 함) 자리**가 아직 없다. `shelfIndex`·`buildingIdByTile`·`roomIdByTile`·`nav`처럼 typed array 캐시가 많은 구판 도메인을 옮기려면 먼저 이 규약이 필요하다.
- `assignOne`의 "시험 세계 만들어 보고 버리기"(`jobCandidates.ts:753-791`)는 제자리 mutate 엔진에서 그대로 쓸 수 없다 → 작업 할당 카드와 함께 설계해야 한다.
- 칸 단위 부분 성공 명령(청사진·지정)의 결과 보고 규약(`ok:true` + 칸별 거부 이벤트 vs 전체 거부)을 정해야 한다.
- 구판 세이브 내용 검증기를 새 엔진으로 옮길지(새 엔진은 버전 거부만 한다).

## 조사하지 못한 것
- 테스트를 실제로 돌리지 않았다(개수는 정규식 줄 수 — `it.each`가 여러 케이스를 만드는 경우는 1로 셈).
- `src/sim/world/farmFood.ts`(파종·수확), 보냉 `coolingBuffer`·`tileModulePower`(PWR-60) 본문은 식량·전력 카드 소관이라 경계만 봤다. 밭 즉시 철거 뒤 남은 파종 작업이 어떻게 끝나는지 확인하지 못했다.
- `hubs.ts`·`fortification.ts`·`structureHealth.ts` 피해 경로·`combatStep.ts`는 변동 구역이라 건강을 깊게 보지 않았다(경계 줄만 인용).
- `saveEnvelope.ts`/`checkSave`의 청사진·지정 기본 형태 검사, `saveCodec.ts`의 구조물 배열 RLE는 추적하지 않았다.
- UI(`src/ui/buildEdit.ts`·`hubSheet` 등)의 명령 생성 쪽은 보지 않았다.
- 성능은 코드 구조로만 판단했다. 실제 측정(구판 틱 벤치 `src/sim/__bench__`)은 돌리지 않았다.
- `docs/pocket_rim_overhaul_lock.md`·`docs/pocket_rim_v2_architecture_blueprint.md` 원문, `world.md`의 `WLD-41~51·71·150~158` 본문은 읽지 않았다(코드 주석과 `map.md`·`foodLogistics.md`로 대조).
- `act1World.ts`의 거래 초과분 → 상자 경로는 grep으로 위치만 확인했다.
