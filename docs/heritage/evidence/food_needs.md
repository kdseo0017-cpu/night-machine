# S2 — 식량(작물·냉장 보관·조리·식량 정책) + 욕구 시스템 카드

기준: pocket-rim main `77409c6`(줄 번호 전부 이 체크아웃 기준), 새 엔진 night-machine `e34500b`의 `src/core/**` 규약만 사용.
직접 실행: `npx vitest run src/sim/food/food.test.ts src/sim/needs/needs.test.ts` → 2파일 71테스트 통과. 월드 테스트는 돌리지 않았다(메인 세션 담당).

## 요약
- 등급: 3a 작물 **A** · 3b 냉장·부패 **B** · 3c 조리 **B** · 3d 식량 정책·급식 **B** · 3e 욕구 **B**. 판정은 다섯 장 모두 **손봐서 옮김**(순수 도메인 함수는 거의 복사, 월드 쪽 작업·틱·저장 연결은 다시 엮음). 난수는 다섯 장 모두 쓰지 않는다.
- 로직은 명세(`FOOD-50~56`, `WLD-193~195`, R4-01·R4-02)와 맞고 `Math.random`·전역 상태·UI import가 없다. 테스트는 config에서 기대값을 끌어낸다.
- 문제는 주로 주변부다: `needs.md`가 R4 전 내용(오락·과식 버프·`feast`)으로 남음, 죽은 코드(`getStoveHygiene`·`NeedsActivity`의 `clean/firefight/hunt` 등)와 거짓 주석, 세이브 검증기가 `storage`·`storageFreshness`·`items[].freshness`·`berryRegrowByTile`을 안 봄, PR #69(독립 검수 없음)의 상자 묶음 부패 규칙을 지키는 테스트 없음.
- 새 엔진으로 옮길 때 가장 큰 일은 ① 시간 단위 바꾸기(375틱=1시간, 작업량·식사 시간이 틱 수로 박혀 있음), ② `coolingBuffer`의 typed array 상태를 평범한 JSON으로 바꾸기, ③ 전투 중 콜로니 시계 정지에서 냉동 보냉·부패·수면을 어느 시계에 둘지(디렉터 결정).
- 작물 종류·성장 조건: 수치와 "어느 구조물에 어느 작물"은 데이터지만, 작물 id 목록과 성장 조건 3종(`normal/weatherAnomaly/unpowered`)은 닫힌 타입이라 **새 조건(예: 햇빛)을 넣으려면 코드 여러 곳을 고쳐야 한다**(3a 참고).

---

## 공통 배경 (다섯 장이 같이 쓰는 틀)
- 틱 파이프라인(`src/sim/world/step.ts`): 2a 파생 캐시 재계산(작물 정리 포함, `:224-245`) → 날씨(`:293-297`) → 25틱 전력 단계(그 안에서 냉동 보냉 `realtime.ts:128`) → **375틱 `food` 버킷**(오프셋 150, `step.ts:301`, `worldConfig.ts:44`) → 작업 배정(욕구 선점 `jobs.ts:27` → 의료 급식 `jobs.ts:28` → 일반 작업) → 정착민 행동(조리·식사·파종) → **욕구 1틱**(`step.ts:342`) → 생명 상태(`step.ts:352`).
- 시간 상수: `ticksPerGameHour 375`(`worldConfig.ts:43`), 실시간 층 `ticksPerStep 25`(`worldConfig.ts:46`), 버킷 판정 `isHourlyDue = tick % 375 === offset`(`hourly.ts:11-13`).
- 공급원(WLD-100): 식사·조리 재료는 해치 + 모든 바닥 묶음(랙 위 포함)에서 가져오고, 예약은 `getSupplyClaims`가 작업 표에서 파생한다(`supply.ts:70-131`, `listSupplySources` `supply.ts:220-250` — 해치 먼저, 그다음 `seq` 순 → 결정적).
- PR #69가 이 영역에서 바꾼 곳은 2군데뿐이다: 상자 묶음 부패(`farmFood.ts:380-381`), 급식 담당 후보에서 레버 조작자 제외(`medicine.ts:194-196`).

---

## 3a. 작물·밭 (작물 성장 쪽) — 구 저장소 이름: `GrowingCropId`, `CropState`, `cropsByTile`, `advanceCropHour`, `cropCondition`, `sow`/`harvestCrop` 작업, `setFieldCrop`, `FOOD-50/51`, `MAP-111`(전환 부분), 채집 `FOOD-20`
- 범위: 내정 코어 목록 대상

### 위치
- 파일:
  - `src/sim/food/food.ts` (210) — 작물 순수 함수(`:30-68`), 베리 재성장 판정(`:70-74`)
  - `src/sim/food/types.ts` (249) — `CropCondition`(`:42-43`), `CropState`(`:50-54`), `CropSpec`(`:61-73`), `FoodConfig.crops/farming/forage`(`:108-124`)
  - `src/sim/map/types/crops.ts` (8) — `GrowingCropId`·`GROWING_CROP_IDS`(`:7-8`)
  - `src/sim/map/types/config.ts` — `StructureSpec.crop`·`fieldSite`(`:204-209`)
  - `src/sim/world/farmFood.ts` (447) — 파종·수확 후보(`:161-181`), 시간 버킷의 작물 단계(`:339-359`)·베리 재성장 정리(`:361-369`)
  - `src/sim/world/actionWorkLabor.ts` (419) — `sowWork`(`:372-395`), `harvestCropWork`(`:398-418`), 채집 완료(`:76-104`)
  - `src/sim/world/commandFood.ts` (121) — `applyFieldCropCommand`(`:26-74`)
  - `src/sim/world/step.ts` — 구조물이 바뀐 칸의 작물 항목 삭제(`:224-239`)
  - `src/sim/world/commandMap.ts` — 밭 즉시 철거 때 작물 삭제(`:325-333`)
  - `src/sim/world/saveValidateFood.ts` (74) — `cropsByTile` 검사(`:67-73`)
- 주요 함수·타입: `cropCondition`(`food.ts:31`), `advanceCropHour`(`food.ts:43`), `getHarvestYield/getSowWork/getHarvestWork`(`food.ts:56-68`), `isBerryReady`(`food.ts:71`), `collectFarmCandidates`(`farmFood.ts:151`), `runFoodBucket` ①②(`farmFood.ts:330-369`)
- config: `src/data/foodConfig.ts:25-54` — `crops.{rice,sweetPotato,mushroom}.{item,growDays,harvestYield,factorByCondition}`, `farming.{sowWorkTicks 100, harvestWorkTicks 100, anomalyWeathers}`(`:46-48`), `forage.{item,amount 4,regrowHours 72}`(`:50-54`); `src/data/buildConfig.ts:208-209`(밭 2종 `crop`), `:229-236`(버섯 랙 `crop`+`tilePower`)
- 테스트: `src/sim/food/food.test.ts`(33 it, 그중 작물·베리 약 14건 — `:44-70`, `:142-235`), `src/sim/world/foodLogistics.test.ts`(41 it, 그중 MAP-110/111·FOOD-51 약 13건 `:144-351`), `src/sim/world/needsFood.test.ts`(FOOD-20 2건 `:432-470`, FOOD-50 2건 `:472-499`)
- 명세: `docs/spec/foodLogistics.md` `FOOD-50`(`:75-91`), `FOOD-51`(`:93-103`), `MAP-111` 탭 전환·철거(`:51-55`), `WLD-194`(`:209-212`), `WLD-195` `cropsByTile`(`:218`); `docs/spec/food.md` `FOOD-20`(`:65-67`, `PR-AC` 개정 포함)

### 의존
- 다른 도메인:
  - 날씨(temp): `getWeatherKind(world.climate.weather, tick)`를 버킷 때 1번 읽음(`farmFood.ts:345`). 날씨 굴림 자체는 `storyteller` 스트림(`step.ts:262-268`) — temp 카드 소관.
  - 전력(power): 버섯 랙은 `world.tileModulePower[tile].powered`를 읽음(`farmFood.ts:351-352`); 이 값은 25틱 전력 정산이 씀(`realtime.ts:127`).
  - 구조물(map/모듈 카드): 어느 칸에 작물이 자라는지는 `config.build.structures[kind].crop`(`farmFood.ts:168`). 밭 배치 규칙(흙 전용·바닥/지붕 금지)은 `construction.ts:52-68`(모듈 카드 경계).
  - 작업 체계: 예약 키 `crop:<tile>`(`farmFood.ts:170`), 작업 속도 `growingSpeed`(`actionWorkLabor.ts:356-369` — 사기·어둠·기후 노출·부상·영양실조 배율).
- UI/렌더: 밭 칸 시트의 `[벼]`/`[고구마]` 버튼(`src/ui/targets.ts:106-132`), 작물 그림(`src/render/renderer.ts:171`, `src/render/gl/drawList.ts:338`).
- 변동 구역 경계:
  - `domesticMultiplier`(`realtime.ts:191-199`)가 **어둠 배율**(`darknessMultiplier(hour, lit, 'domestic')`)을 작업 속도에 곱함 → 파종·수확 속도가 조명 규칙에 기댐(`actionWorkLabor.ts:361`).
  - 밭은 `maxHp` 없음 → 적 돌파·피해 대상 아님(`foodLogistics.md:56-58`, 테스트 `foodLogistics.test.ts:241`). 전투 쪽이 "체력 없는 칸은 무시"를 지켜야 한다.
  - 버섯 성장은 전력 공급 여부만 봄. 전투 전력 전환은 2·3순위를 끄지 않는다(`foodLogistics.md:234`, `power/balance.ts:286`은 4순위만 끔).

### 건강
- 등급: **A** — 순수 함수·config 주입·테이블 기반(ARCH-18)이고 경계 스냅까지 테스트로 고정. 문제는 사소한 것뿐.
- 발견:
  - (낮음) 죽은 export: `cropGrowthFactor`(`food.ts:38`)는 테스트에서만 쓴다(`advanceCropHour`가 표를 직접 읽음, `food.ts:45`).
  - (낮음, 해석) 조건 표본화: 날씨·전력을 **버킷 1틱에서만** 본다(`farmFood.ts:345-353`). 정각 근처 짧은 정전 하나로 버섯이 1시간치 역행하고, 59분 정전은 아무 영향이 없다. 명세 문구("공급 중이면 1")와는 맞지만 시간 적분이 아니다.
  - (낮음, 해석) 수확 도중 재해로 `growth`가 1 아래로 내려가면 수확 작업이 취소되고 진행도가 사라진다(`actionWorkLabor.ts:405`). 명세에 없음.
  - (낮음) 불러온 뒤 구조물과 맞지 않는 `cropsByTile` 항목은 다음 건물 층 변경(`flags.nav`) 때까지 남는다(`step.ts:228-239`); 검증기는 작물 id·범위만 보고 구조물 일치는 안 본다(`saveValidateFood.ts:67-73`). 그 사이 시간 버킷은 그 항목을 계속 키운다(`farmFood.ts:347-357`). 정상 플레이로는 생기기 어렵다.
  - (낮음, 모듈 카드 경계) 밭 배치의 흙 조건이 코드 리터럴 `'soil'`(`construction.ts:61`).
  - 명세 어긋남·mutate·비결정·전역: 없음(작물 칸 순서 숫자 정렬 `farmFood.ts:340-343`).

#### 작물 종류·성장 조건을 바꾸기 쉬운가 (사실 평가, 설계 제안 아님)
- **데이터만 고치면 되는 것:** 성장 일수·수확량·조건별 계수(`foodConfig.ts:25-44`), 재해로 치는 날씨 목록(`:48`), 파종/수확 작업량(`:46-47`), 어떤 구조물에서 어떤 작물이 자라는지(`buildConfig.ts:208-209,234`), 밭 탭 전환 버튼 목록(UI가 `fieldSite`+`crop`에서 파생, `targets.ts:106`).
- **코드를 고쳐야 하는 것:**
  1. 작물 추가: `GrowingCropId`가 닫힌 유니언(`crops.ts:7`)이고 품목 id(`ItemKindId`)·`itemConfig`·`needsConfig.nutrition`(`Record<FoodItemId>`라 누락 시 컴파일 오류)·식단 표의 날 작물 목록 리터럴(`needsConfig.ts:31-32,121-122`)·레시피 재료 목록 `RAW_FOODS`(`foodConfig.ts:21`)·무드 `mealMemoryByItem`(`moodConfig.ts:45-51`)·구조물 종류 유니언·화면 글자까지 같이 바꿔야 한다.
  2. 새 성장 조건(예: 햇빛·실내·지붕): `CropCondition`이 3값 닫힌 유니언(`types.ts:42`)이고, 조건 결정 `cropCondition(weather, tilePowered)`(`food.ts:31-35`)은 입력이 날씨와 전력 둘뿐이며 우선순위(정전 > 재해 > 정상)가 코드에 박혀 있다. 한 시간에 조건이 **하나만** 선택되므로 계수를 곱해 합치는 구조가 아니다. 새 조건은 유니언 + 입력 + 월드 쪽 계산(`farmFood.ts:345-353`) + 모든 작물의 계수 칸을 같이 손봐야 한다.
  3. 밭 놓을 수 있는 땅 조건(흙·무바닥·무지붕)은 `construction.ts:52-68` 코드.

### 판정: 손봐서 옮김 — `advanceCropHour`·`cropCondition`·`CropSpec` 표는 거의 그대로 복사 가능. 버킷 스케줄(375틱 오프셋)·파종/수확 작업 흐름·구조물 연결·명령은 새 엔진 방식으로 다시 엮는다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 성장은 "게임 1시간당" 함수라 그대로 쓸 수 있으나, 호출 시점이 `tick % 375 === 150`(`hourly.ts:12`, `worldConfig.ts:44`)에 묶여 있다 → 콜로니 시계 기준 "게임 1시간마다" 또는 `dt` 비례로 바꿔야 한다. 파종·수확 100(`foodConfig.ts:46-47`)은 **속도 1로 100틱**이라는 틱 수 단위다(`actionWorkLabor.ts:385-387,409-411`). 베리 재성장은 절대 틱 `tick + 72 × 375`(`actionWorkLabor.ts:102`).
- RNG 스트림: 쓰지 않음(날씨만 간접 — temp 카드).
- 전투 중 콜로니 시계 정지 (해석): 작물 성장·베리 재성장 = colony(새 엔진 문서에 '작물'이 colony로 명시). 버섯의 전력 판정은 real 시계 쪽 전력 상태를 버킷 때 읽기만 한다. 파종·수확 **작업 진행**을 어느 시계로 돌릴지는 아래 "디렉터 결정 필요".
- 명령/이벤트화: `setFieldCrop { tiles, crop }`(거부 `invalidCrop → outOfBounds → notField`, `commandFood.ts:33-49`) → `GameCommand` 후보. 채집 지정 `forage`는 지정 명령(지도 카드). 작물 이벤트는 없다(`FOOD-51`이 `cropSown`·`cropHarvested`를 일부러 안 만듦, `foodLogistics.md:103`).
- 저장 형식: `cropsByTile: Record<"<tile>", {crop, growth}>`, `berryRegrowByTile: Record<"<tile>", tick>` 모두 JSON-plain. 단 재성장 값이 절대 틱이라 콜로니 시간 기준으로 바꿔야 한다. 검증기에 "구조물과 작물 일치" 검사를 더할지 결정 필요.
- 순수 → 제자리 mutate: `advanceCropHour`는 바뀌지 않으면 **같은 객체**를 돌려주고 월드는 `next === crop`로 복사를 건너뛴다(`food.ts:46,51`, `farmFood.ts:354`). 제자리 방식에서는 그냥 `growth`를 덮어쓰면 된다. `setFieldCrop`은 구조물 키 교체 → 작물 항목 삭제 → 해당 칸 작업 취소 순(`commandFood.ts:53-72`)을 유지해야 테스트(`foodLogistics.test.ts:268-316`)가 뜻하는 결과가 같다.

### 테스트
- 그대로 쓸 것: `food.test.ts` › `FOOD-50 crop condition`, `FOOD-50 growth: 24 h a day…`, `FOOD-50 / 51 yield and labour`, `FOOD-20 wild berry regrowth`(순수 함수, config 유도).
- 고쳐 쓸 것: `food.test.ts` › `FOOD config spec values` 중 작물 수치 고정(디렉터가 새 게임에서 다시 정하면 값만).
- 다시 써야 할 것: `foodLogistics.test.ts` › `MAP-111 setFieldCrop…`, `FOOD-51 sow and harvest…`; `needsFood.test.ts` › `FOOD-20 forage`, `FOOD-50 / WLD-194 crops in the food bucket` — 구 월드 하네스(`step`, `until`, 375틱 오프셋)에 묶여 있음.

### 크기·위험: 작음 — 위험: 새 게임에서 성장 조건을 바꾸면 닫힌 유니언(`GrowingCropId`·`CropCondition`) 때문에 여러 파일을 동시에 고쳐야 한다.

### 내정 → 전투 최소 인터페이스
- `workLightMultiplier(colonistId)` 같은 값 1개(현재 `domesticMultiplier` 안의 어둠 배율, `realtime.ts:197`).
- `tilePowered(tile): boolean`(현재 `tileModulePower[tile].powered`).
- 전투 쪽이 지킬 약속: "체력 없는 칸(밭)은 공격·돌파 대상 아님".

### 디렉터 결정 필요
- 파종·수확 작업량(현재 "속도 1로 100틱")을 새 엔진에서 무엇으로 잴지(게임 분 / 실제 초).
- 성장 조건 판정을 "버킷 순간 표본"으로 유지할지, 시간 적분으로 할지(현재 표본).

---

## 3b. 냉장 보관·부패 — 구 저장소 이름: `spoilagePerHour`, `isTileCooled`, `coolingBuffer`, `advanceCoolingBuffer`, `storageFreshness`, `depositToStorage`, `foodSpoiled`, `FOOD-53`, `WLD-193`, `WLD-195`, 상자 묶음 `inCrate`(`WLD-273`)
- 범위: 내정 코어 목록 대상

### 위치
- 파일:
  - `src/sim/food/food.ts` — `spoilagePerHour`(`:77-82`)
  - `src/sim/world/farmFood.ts` — 시간 버킷 ③ 부패(`:371-444`), 부패로 사라진 묶음을 노리던 작업 취소(`:265-316`)
  - `src/sim/world/shelfIndex.ts` (65) — `isTileCooled`(`:58-62`), 선반 인덱스 `computeShelfIndex`(`:11-30`), 순위(`:33-55`)
  - `src/sim/world/realtime.ts` (200) — `advanceCoolingBuffer`(`:136-167`), 전력 정산 직후 호출(`:128`)
  - `src/sim/world/storage.ts` (38) — 해치 입고 시 신선도 가중 평균(`:13-37`)
  - `src/sim/world/needsWorld.ts` — 해치에서 1단위 꺼낼 때 신선도 처리(`:219-244`)
  - `src/sim/world/save.ts` — 보냉 저장값을 typed array로 복원(`:220-228`), `src/sim/world/saveCodec.ts:99-102`(희소 저장), `src/sim/world/saveValidateFood.ts:34-39`(검사)
- 주요 함수·타입: `spoilagePerHour(kind, cooled, config)`(`food.ts:77`), `runFoodBucket`(`farmFood.ts:330`), `isTileCooled`(`shelfIndex.ts:58`), `advanceCoolingBuffer`(`realtime.ts:136`), `TileBufferState`(state `world.coolingBuffer`, `types/state.ts:310`)
- config: `src/data/foodConfig.ts:56` `spoilage.shelfLifeHours { none null, long 480, short 72 }`; `src/data/itemConfig.ts:23-30` 품목별 `spoilageGroup`; `src/data/worldConfig.ts:61` `storage.cooling { fillHours 1, drainHours 5 }`; `src/data/buildConfig.ts:219-228` 냉동 랙 `shelf.cooling`·`tilePower { demand 4, shedKey freezerRack }`; `src/data/powerConfig.ts:47` 차단 순위 `freezerRack: 2`
- 테스트: `food.test.ts` › `FOOD-53 binary spoilage`(3 it, `:237-260`); `foodLogistics.test.ts` › `FOOD-53 binary spoilage on racks`(2, `:353-391`), `WLD-193 freezer cold hold`(6, `:551-613`), `WLD-193 / WLD-195 save`(3, `:615-665`); `needsFood.test.ts` › `FOOD-53 … in the food bucket`(3, `:556-609`), `W2-4.5 ③`(`:664`), `W2-4.5 ⑥ freshness boundary snap`(`:683-717`); `act1World.test.ts:466`(상자 — 아래 발견 참고)
- 명세: `foodLogistics.md` `FOOD-53`(`:113-121`), `WLD-193`(`:200-207`), `WLD-194`(`:209-212`), `WLD-195`(`:214-220`), 불변식 1·7(`:248-256`); `world.md` `WLD-273`(`:1279`)

### 의존
- 다른 도메인:
  - 전력: 보냉 증감은 `world.tileModulePower[tile].powered`만 본다(`realtime.ts:160`). 이 값은 R2 단일 부하 차단 파이프라인(2순위)과 재가동 쿨다운이 정한다(전력 카드).
  - 선반 인덱스: 보냉 대상 칸 목록 = `world.shelfIndex.freezerTiles`(`realtime.ts:151,159`) — 건물 층이 바뀔 때만 다시 만든다(`step.ts:229`).
  - 물류(적치·운반 카드): 부패 식량을 냉동 랙(순위 3)으로 옮기는 일은 `WLD-191` 운반이 한다(`supply.ts:322-420`, `actionLogistics.ts`). 이 카드는 "놓인 칸에서 얼마나 썩는가"만.
- UI/렌더: 냉동 랙 칸 시트의 냉기 % = `world.coolingBuffer.values[tile]`(typed array 모양에 직접 기댐, `src/ui/targets.ts:125`).
- 변동 구역 경계:
  - **적 전리품 상자**: 적이 죽으면 `addToSupplyCrate`로 `inCrate` 묶음을 떨군다(`combatStep.ts:689-699`). 상자 묶음은 냉동 랙 위여도 1× 부패(`farmFood.ts:381`), 순위는 바닥(`shelfIndex.ts:47-55`).
  - 전력 발전·전투 전력 전환(변동 구역)은 `powered` 불리언으로만 들어온다. 전투 전력 전환은 2순위(냉동 랙)를 끄지 않는다(`power/balance.ts:286`이 4순위만).

### 건강
- 등급: **B** — 규칙은 명세대로이고 저장 왕복까지 회귀 테스트가 있지만, 상태에 typed array가 들어가고 세이브 검증 누락·PR #69 변경의 테스트 공백이 있다.
- 발견:
  - (중간, 세이브 ARCH-13) 불러오기 검증이 `storage`(개수), `storageFreshness`, `items[*].freshness/amount/tile`, `berryRegrowByTile`을 보지 않는다(`saveEnvelope.ts:104-172`, `saveValidateFood.ts:29-74`; `items`는 `inCrate` 값만 `saveValidateAct1.ts:59-62`). 부패 품목의 `freshness`가 `null`로 들어오면 `item.freshness! - loss`(`farmFood.ts:383`)가 음수가 되어 그 시간에 바로 소멸한다 — 크래시는 없지만 조용히 잘못 진행.
  - (중간, 테스트) PR #69의 "상자 묶음은 냉동 랙 위여도 1× 부패"(`farmFood.ts:380-381`)를 단언하는 테스트가 없다. `act1World.test.ts:466` 제목은 "never … cooled"라고 하지만 본문은 자재 랙 위 순위·랙 재고만 검사한다(`:486-493`).
  - (낮음, 새 엔진 적합성) `coolingBuffer`가 `Float32Array` + `Uint32Array` 상태(`types/state.ts:310`, `realtime.ts:141-149`)이고 값을 `Math.fround`로 32비트 반올림한다(`realtime.ts:164`, 검증기도 `Math.fround(v) === v` 요구 `saveValidateFood.ts:38`). 파생 `shelfIndex`도 `Int32Array`(`shelfIndex.ts:29`).
  - (낮음, 해석) 해치 창고는 품목당 신선도 1개(입고 시 가중 평균 `storage.ts:29-31`)라, 그 값이 0 이하가 되면 **해치의 그 품목 전량**이 한꺼번에 사라진다(`farmFood.ts:414-420`). 명세 `FOOD-53`과 모순은 아니다(설계 단순화).
  - (낮음) `runFoodBucket`이 인자 `events` 배열에 push한다(`farmFood.ts:437-443`) — 구판 전체가 쓰는 이벤트 누적 관례, 새 엔진에서는 `ctx.emit`.
  - 하드코딩·비결정·전역: 없음(바닥 묶음 `seq` 순 `farmFood.ts:374-376`, 해치 `ITEM_KIND_IDS` 순 `:405`).

### 판정: 손봐서 옮김 — `spoilagePerHour`와 버킷 ③ 순서(바닥 `seq` → 해치)는 그대로, 보냉 상태는 typed array → 희소 객체로 다시 쓰고 검증기를 보강.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 부패는 1시간 버킷(`step.ts:301`)에서 `1/shelfLife`씩. 보냉은 25틱 단계마다 `h = 25/375`시간(`realtime.ts:137`). 두 주기 모두 새 엔진의 시계·`dt`로 바꿔야 한다.
- RNG: 없음.
- 전투 중 콜로니 시계 정지 (해석): 부패 = colony 후보(배고픔·작물과 같은 "느린 시계"). 보냉 충전/소진은 전력(real)에 붙어 있다. **두 시계가 갈리면** 긴 전투 중 정전 시 보냉은 줄고 부패는 멈춰, 전투 뒤 한꺼번에 상하는 어긋남이 생길 수 있다 → 디렉터 결정 필요.
- 명령/이벤트화: 플레이어 명령 없음(냉동 랙은 수동 ON/OFF 불가 — `setTileModuleEnabled`가 `notToggleable`로 거부, `commandFood.ts:89-91`). 이벤트 `foodSpoiled { itemKind, amount, where: 'ground'|'storage', x, y }`(`farmFood.ts:437-443`) → `GameEvent` 후보.
- 저장 형식: `coolingBuffer`를 `Record<"<tile>", number>`(0 초과만)로 상태에 직접 두면 저장 코덱(`saveCodec.ts:99-102`)과 복원(`save.ts:220-228`)이 필요 없다. `Math.fround`를 남길지 버릴지 정해 검증기와 맞춘다. `shelfIndex`는 상태에서 빼고 파생 캐시로(새 엔진 상태는 JSON-plain만 허용).
- 순수 → 제자리 mutate: 버킷은 ① 바닥 묶음 삭제 → ② 그 묶음을 노리던 작업 취소(`farmFood.ts:394-398`) → 해치 → 작업 취소(`:433-435`) 순서다. `cancelJob`이 들고 있던 묶음을 바닥에 새로 떨굴 수 있으므로(`jobPrimitives.ts:148-165`) 제자리 방식에서 반복 도중 `items`를 고치면 `seq` 순서가 바뀌지 않게 "먼저 목록 확정 → 나중 처리"를 유지해야 한다. `advanceCoolingBuffer`의 copy-on-write(`realtime.ts:143-150`)는 직접 대입으로 단순해진다.

### 테스트
- 그대로 쓸 것: `food.test.ts` › `FOOD-53 binary spoilage (DAG invariant ①)`.
- 고쳐 쓸 것: `foodLogistics.test.ts` › `WLD-193 / WLD-195 save`의 "저장 후 진행 = 저장 없이 진행" 회귀(새 엔진의 `canonicalJson`+해시 비교로 그대로 의미 유지).
- 다시 써야 할 것: `foodLogistics.test.ts` › `FOOD-53 binary spoilage on racks`, `WLD-193 freezer cold hold`; `needsFood.test.ts` › `FOOD-53 … food bucket`, `W2-4.5 ⑥ freshness…`(월드 하네스·틱 오프셋 의존). 새로 필요: 상자 묶음이 냉동 랙 위에서도 썩는지.

### 크기·위험: 작음 — 위험: 전투 중 시계 분리 시 보냉(real)과 부패(colony)가 어긋날 수 있다.

### 내정 → 전투 최소 인터페이스
- `tilePowered(tile): boolean`(냉동 랙 칸 전력, 전투 전력 전환의 결과 포함).
- 전리품 투입구 `dropLoot(kind, amount, tile)` → 상자 묶음으로(냉장 판정 제외 플래그 포함).
- `isCombatActive(): boolean`(콜로니 시계 정지 — 새 엔진 `clock.frozen`).

### 디렉터 결정 필요
- 전투 중 콜로니 시계가 멈출 때 냉동 보냉과 부패를 같은 시계에 둘지.
- 보냉 값의 32비트 반올림(`Math.fround`)을 새 엔진에서도 유지할지.

---

## 3c. 조리·레시피 4종 — 구 저장소 이름: `RecipeId`, `RecipeSpec`, `chooseIngredients`, `chooseMealToCook`, `mealTargets`, `setMealTarget`, `inProgressCookCount`, `mealStock`, `isKitchenStove`, `cook` 작업, `mealCooked`, `FOOD-54/55/56`
- 범위: 내정 코어 목록 대상

### 위치
- 파일:
  - `src/sim/food/food.ts` — `chooseIngredients`(`:93-141`), `chooseMealToCook`(`:144-152`), `isValidMealTarget`(`:155-157`), `cookWorkMultiplier`(`:160-162`), (죽은) `getStoveHygiene`(`:165-192`)
  - `src/sim/food/types.ts` — `RECIPE_IDS`(고정 순서 `:31-32`), `RecipeSpec`(`:76-94`), `StoveSpec`(`:97-99`), `MealPickInput`(`:170-180`)
  - `src/sim/world/farmFood.ts` — `mealStock`(`:73-84`), `inProgressCookCount`(`:87-94`), `isKitchenStove`(`:97-100`), `chooseCookIngredients`(`:106-144`), 조리 후보(`:183-239`), `cookSpeedMultiplier`(`:245-248`)
  - `src/sim/world/actionLifeCook.ts` (349) — 재료 수거 `takeCookIngredient`(`:60-92`), 이동(`:95-128`), 도착 `arriveCook`(`:131-162`), 조리 진행·완료 `cookWork`(`:295-349`)
  - `src/sim/world/jobPrimitives.ts` — 취소 시 확보 재료 바닥 드롭(`:148-160`)
  - `src/sim/world/commandFood.ts` — `applyMealTargetCommand`(`:105-121`)
  - `src/sim/world/saveValidateFood.ts:41-46` — `mealTargets` 검사
- 주요 함수·타입: 위 목록 + `CookIngredient`(작업 상태 `types/jobs.ts`), `collectFarmCandidates`의 cook 부분(`farmFood.ts:183-239`)
- config: `src/data/foodConfig.ts:58-96` — `recipes.*.{product, productAmount 1, ingredients{count,distinctKinds,allowed,required}, workTicks 240/180/120/260, requiresKitchen}`(`:63,70,77,84`), `stoves.electricStove.recipes`(`:89`), `cooking.{kitchenSpeedBonus 0.3, maxTarget 30, defaultTargets}`(`:92-94`); `src/data/workConfig.ts:47`(`cooking` 작업 종류·스킬), `:22`(`protectProgressAt 0.5`)
- 테스트: `food.test.ts` › `FOOD-33 / 54 ingredient choice`(4), `FOOD-55 kitchen speed`(1), `FOOD-56 meal targets`(1), `FOOD-56 chooseMealToCook`(4), config 고정(`:76-120`); `foodLogistics.test.ts` › `FOOD-56 4-row target in the world`(4, `:667-708`); `needsFood.test.ts` › `FOOD-54~56 cooking…`(4, `:501-554`), `W2-4.5 ③ cook guard…`(2, `:611-681`); `autonomy.test.ts` › `③ 작업대 양보`(7, `:100-231`)
- 명세: `foodLogistics.md` `FOOD-54`(`:123-136`), `FOOD-55`(`:138-142`), `FOOD-56`(`:144-157`), 불변식 3(`:252`), 해석(`:270-273`); `autonomy.md` R4-05 작업대 선점(`:80-82`), R4-07 진행률(`:112`)

### 의존
- 다른 도메인:
  - 공급원·예약: 재료 후보 = `listSupplySources`(`farmFood.ts:119`), 주장 = `getSupplyClaims`의 cook 부분(`supply.ts:97-104`).
  - 기능실(전용방 카드 경계): 주방 여부 = `world.functionalRooms[roomId].role === 'kitchen'`(`farmFood.ts:97-100`), 판정 자체는 R2 기능실 판정기(`realtime.test.ts:272`의 `classify`). 냉동 랙은 주방 공존 허용 설비(`buildConfig.ts:227` `roomFixture: 'freezerRack'`).
  - 전력: 화로 조건 `building.enabled && powered && !broken`(`farmFood.ts:202-203`, `actionLifeCook.ts:310-311`).
  - 스킬·무드: `trainSkill`(`actionLifeCook.ts:322`), 작업 속도 `domesticMultiplier`·부상·영양실조 배율(`:313-321`).
  - AI(작업대 선점 R4-05): `preemptBench`(`autonomy.ts:27-31`), 소프트 선점 보호 `isSoftPreemptProtected`의 cook 분기(`ai/ai.ts:62-63`).
  - 무드: 식사 기억은 3d·3e 쪽(조리 자체는 무드를 쓰지 않음).
- UI/렌더: 관리 허브 4행 목표(`src/ui/researchMood.ts:146-166`, `mealStock`·`inProgressCookCount`를 sim에서 import), 화로 시트(`src/ui/needsFoodStatus.ts:11` `isKitchenStove`).
- 변동 구역 경계:
  - **전투 전력 전환**: `combatPowerMode`면 4순위(전기 화로) 소비체를 끈다(`power/balance.ts:285-288`, `powerConfig.ts:49`) → 조리 중이던 작업은 즉시 취소되고 확보 재료는 바닥에 떨어진다(`actionLifeCook.ts:310-311`, `jobPrimitives.ts:148-160`), 새 조리 후보도 안 생긴다(`farmFood.ts:203`).
  - **소집(징집)**: 징집되는 순간 `cancelJob`(`commandCombat.ts:87-90` `takeOnDuty`) → 조리 취소·재료 드롭.
  - **어둠 배율**: `domesticMultiplier`(`realtime.ts:191-199`)가 조리 속도에 곱해짐(`actionLifeCook.ts:315`).

### 건강
- 등급: **B** — 핵심 로직은 깨끗하고 명세 순서(호화→일반→간편→보존)·`재고+조리 중 < 목표`가 테스트로 고정돼 있으나, 죽은 코드와 거짓 주석, 주방 쪽 통합 테스트 공백이 있다.
- 발견:
  - (중간, 죽은 코드 + 거짓 주석) `getStoveHygiene`·`FoodHygieneApi`·`StoveHygiene`·`cooking.dirtyTerrains`(`food.ts:164-192,208`, `types.ts:138-139,243-249`, `foodConfig.ts:95`)는 어디서도 부르지 않는다(테스트 포함, `grep` 확인). 주석은 "RES-21 연구대가 재사용"이라고 하지만(`food.ts:4`, `types.ts:12-14`, `foodConfig.ts:19`) R4-06이 오염 감점을 지웠고(`autonomy.md:104`) 호출처가 없다.
  - (중간, 테스트) 월드에서 "주방 화로가 호화식을 실제로 만든다"·"주방이면 30% 빨라진다"를 확인하는 테스트가 없다. 있는 것은 "주방 없으면 호화식 안 만든다"(`foodLogistics.test.ts:699`)와 도메인 배율(`food.test.ts:310`)뿐.
  - (낮음, 성능) `collectFarmCandidates`가 쉬는 정착민마다 매 틱 건물 층 전체를 훑고(`farmFood.ts:165`) `getSupplyClaims`를 새로 계산한다(`:186`). R8 틱 벤치는 통과했다고 PR #69에 적혀 있다.
  - (낮음, 틱 단위) 레시피 작업량은 "속도 1로 N틱"(`actionLifeCook.ts:323-324`, `foodConfig.ts:63-84`).
  - 명세 어긋남: 없음. 재고에 운반 중 묶음 포함(`farmFood.ts:79-82`)은 명세 해석 절에 적혀 있다(`foodLogistics.md:270-271`). mutate·비결정·전역: 없음(화로 id 정렬 `farmFood.ts:187`).

### 판정: 손봐서 옮김 — `chooseIngredients`·`chooseMealToCook`·`RecipeSpec` 표는 복사, 조리 작업 상태기계(수거→이동→조리→드롭)와 공급 주장은 새 작업 체계에 맞춰 다시 엮고, 위생 죽은 코드는 버린다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 작업량 120/180/240/260이 틱 수 단위(10TPS 기준 1×에서 12~26초). 30TPS에서 같은 값을 쓰면 3배 빨라진다 → 시간 단위로 바꿔야 한다. 진행률 보호 `≥ 0.5`(`workConfig.ts:22`)는 비율이라 그대로.
- RNG: 없음(R3가 조리 실패 추첨을 지움 — `colonist` 스트림 0회, `foodLogistics.md:13`).
- 전투 중 콜로니 시계 정지 (해석): 조리 진행은 정착민 행동이라 어느 시계에 둘지 정해져 있지 않다(디렉터 결정 필요). 구판에서는 징집되지 않은 정착민이 화로에 전력이 있으면 습격 중에도 조리를 계속했다.
- 명령/이벤트화: `setMealTarget { meal, target }`(거부 `invalidMeal → invalidTarget`, `commandFood.ts:111-118`) → `GameCommand`. 이벤트 `mealCooked { buildingId, recipe, product, amount, x, y, colonistId }`(`actionLifeCook.ts:334-347`) → `GameEvent`.
- 저장 형식: `mealTargets: Record<RecipeId, int>` JSON-plain. 조리 중 수 `inProgressCookCount`는 저장하지 않는 파생값(유지). 작업 상태의 `CookIngredient.freshness: number|null`은 JSON 가능.
- 순수 → 제자리 mutate: 같은 틱에 앞서 배정된 조리 작업을 `inProgressCookCount`가 세야 한다(`foodLogistics.md:153-154`) — 제자리 방식에서도 배정마다 작업 표에 바로 써야 "화로 2개·목표 1 → 1건" 불변식(`foodLogistics.test.ts:677`)이 지켜진다.

### 테스트
- 그대로 쓸 것: `food.test.ts` › `FOOD-33 / 54 ingredient choice`, `FOOD-55 kitchen speed`, `FOOD-56 meal targets`, `FOOD-56 chooseMealToCook`.
- 고쳐 쓸 것: `food.test.ts` › `FOOD config spec values`의 레시피 수치(시간 단위 변경 시).
- 다시 써야 할 것: `foodLogistics.test.ts` › `FOOD-56 4-row target in the world`; `needsFood.test.ts` › `FOOD-54~56 cooking…`, `W2-4.5 ③…`; `autonomy.test.ts` › `③ 작업대 양보`. 새로 필요: 주방에서 호화식 생산·속도 보너스.

### 크기·위험: 중간 — 위험: 조리 작업이 공급 주장·예약·화로 전력·기능실 판정·선점 규칙 5곳에 걸쳐 있어 새 작업 체계 설계에 따라 손이 많이 간다.

### 내정 → 전투 최소 인터페이스
- `consumerPowered(buildingId): boolean`(전투 전력 전환 결과 포함 — 조리는 이 값만 보면 된다).
- `onDutyStarted(colonistId)` 이벤트 또는 `isOnDuty(colonistId)`(징집 시 작업 취소).
- `workLightMultiplier(colonistId)`(어둠 배율).

### 디렉터 결정 필요
- 레시피 작업량의 새 시간 단위.
- 전투(콜로니 시계 정지) 중 내정 작업(조리·파종) 진행을 멈출지.

---

## 3d. 식량 정책(정착민 단위 3단계)·급식 — 구 저장소 이름: `FoodPolicy`(`luxury`/`standard`/`ration`), `foodPolicyById`, `setFoodPolicy`, `setAllFoodPolicy`, `wantsToEat`, `chooseFood`, `getEatPlan`, `luxuryAtOrBelow`, `feedBelow`, `feed` 작업, `R4-01`·`R4-02`, `NDS-20~23`
- 범위: 내정 코어 목록 대상

### 위치
- 파일:
  - `src/sim/orders/types.ts:150` — `FoodPolicy` 타입
  - `src/sim/needs/needs.ts` — `wantsToEat`(`:139-156`), `chooseFood`(`:164-204`), `continueEating`(`:159-161`)
  - `src/sim/needs/types.ts` — `FOOD_POLICIES`(`:30`), `DietTier`·`FoodPolicySpec`(`:127-142`), `EatDecisionInput`(`:257-263`)
  - `src/sim/world/needsWorld.ts` — `getColonistFoodPolicy`(`:40-46`), `isCookJobRunning`(`:49-54`), `getEatPlan`(`:164-211`)
  - `src/sim/world/jobNeeds.ts` (248) — 호화 문턱 입력 계산(`:147-155`), 욕구 선점(`:113-248`)
  - `src/sim/ai/ai.ts` — 식사 층 판정이 `wantsToEat`를 부름(`:33-58`) — AI 카드 경계
  - `src/sim/world/commandOps.ts` — `applyFoodPolicyCommand`(`:13-32`, 활동 정책과 한 함수)
  - `src/sim/world/medicine.ts` (249) — `needsFeed`(`:141-143`), `advanceFeed`(`:151-179`), 급식 배정(`:184-249`)
  - `src/sim/world/saveEnvelope.ts:229-244` — 정책 값·`feed` 작업 모양 검사
- 주요 함수·타입: 위 목록 + `selectCaregiver`(`autonomy.ts:10-25`)
- config: `src/data/needsConfig.ts` — `luxuryAtOrBelow 65`(`:36`), `feedBelow 50`(`:37`), `policies.{luxury,standard,ration}.{startAtOrBelow 25/25/20, minHoursSinceLastMealStart null/null/23, diet, fallback}`(`:100-126`), 폴백 표 `COOKED_FALLBACK`(`:28-33`), `defaultPolicy 'standard'`(`:127`), `meal.spoilingAtOrBelow 0.2`(`:98`); 호화 버프 길이는 무드 쪽 `src/data/moodConfig.ts:41`(`ateLuxuryMeal 24h`)
- 테스트: `needs.test.ts` › `NDS-20/22 meal decisions`(5, `:320-403`), `NDS-21/23 food choice`(4, `:405-442`); `needsFood.test.ts` › `NDS-20 food policy commands`(2, `:108-128`), `WLD-106 eating`(9, `:176-319`, 호화 24h `:237`); `autonomy.test.ts` › `정책·작업·훈련`(`:30-40`), `④`(`:233-241`), `⑤ 의료 배정`(3, `:243-266`), 일괄 명령(`:268-274`), 구판 세이브 거절(`:276`), R4-02 급식(`:290-307`)
- 명세: `autonomy.md` R4-01 식량 3단계(`:10-13`), R4-02(`:19-24`), R4-04 의료 우선순위(`:64`), R4-05 의료 5계층(`:83-89`), R4-07(`:110-111`); `needs.md` `NDS-20~23`(`:67-74`, **R4 이전 내용 — 아래 발견**)

### 의존
- 다른 도메인:
  - 무드: 호화 버프 활성 = 무드 기억 `memoryUntilTick.ateLuxuryMeal > tick`(`jobNeeds.ts:148`) — 정책이 무드 도메인 기억 이름에 기댐. 식사 기억 기록은 `recordMealMemories`(`actionLifeCook.ts:165-180`), 급식 쪽(`medicine.ts:169-175`).
  - AI: 식사 층(`criticalMeal/warningMeal/normalMeal`) 판정이 `wantsToEat`를 감싼다(`ai/ai.ts:36-49`).
  - 건강·의료(건강 카드 경계): 급식 대상 = 행동불능 + 침대 위 + `hunger < feedBelow`(`medicine.ts:141-143,243`), 출혈 다운 환자는 급식 취소(`medicine.ts:235`).
  - 공급원: `getEatPlan`이 모든 음식 품목 × 공급원을 후보로(`needsWorld.ts:182-201`).
- UI/렌더: 정착민 관리 시트 식량 3단 + `[전체]` 헤더(`src/ui/hub/ColonistsPanel.tsx:190-191`), 상태 표시(`src/ui/needsFoodStatus.ts`).
- 변동 구역 경계:
  - **징집**: 징집자는 욕구 선점에서 빠지고(`jobNeeds.ts:127-128`) 급식 담당 후보에서도 빠진다(`medicine.ts:193`). 징집 순간 먹던 식사는 취소되고 들고 있던 1단위는 바닥에 떨어진다(`commandCombat.ts:87-90`, `jobPrimitives.ts:162-165`).
  - **대피령 안전 구역**: 급식 담당 경로·출발·목적지가 안전 구역 안이어야 함(`medicine.ts:228-235`, `careNav` `bedWorld.ts:7-13`).
  - **배전반 레버 조작자**는 급식 담당으로 뽑지 않음(PR #69, `medicine.ts:194-196`).
  - 사물함 반납: 식사·급식 중이면 반납을 미룬다(`combatMoves.ts:315` — 전투 쪽이 내정 작업 종류를 읽음).

### 건강
- 등급: **B** — R4-01 문턱(65/25/20)·식단 순서·23h 절식·R4-07 "버프·접근 불가 재고로는 25 초과 식사 불가"가 코드·테스트와 맞는다. 다만 id 하드코딩, 무드 기억 결합, 문서 표류, 급식 경로 탐색 비용이 있다.
- 발견:
  - (중간, 명세 문서 표류) `needs.md`에 R4 머리말이 없고 본문이 R4 전 상태다: 정책 이름 `feast`·특식 문턱 55(`needs.md:67`), 포만 버프 `NDS-30`(`:79`), 오락 `NDS-13`(`:65`). 실제 규칙은 `autonomy.md` R4-01이 우선한다(`docs/spec/README.md:11`). 테스트 제목도 옛 값("luxury 55", `needs.test.ts:320`).
  - (중간, 성능) 급식 배정이 환자마다 모든 정착민 × 모든 음식 공급원에 대해 `findPathToAny`를 최대 3번 부른다(`medicine.ts:203-207`의 `reachable` 콜백). 바닥 묶음 수가 늘면 비용이 커진다. (해석) 지금 규모에서는 문제 보고 없음.
  - (낮음, ARCH-18) 정책·품목 id 분기: `policy === "luxury"`(`needs.ts:144`), `policy === 'luxury'`·`itemKind === 'luxuryMeal'`(`jobNeeds.ts:154-155`).
  - (낮음) `luxuryAtOrBelow`·`feedBelow`가 설정 최상위에 설명 없이 붙어 있다(`needs/types.ts:156-157`). 값은 `autonomy.test.ts:31`에서 고정.
  - (낮음, 해석) 급식은 환자의 정책으로 음식을 고르고 폴백을 항상 허용한다(`needsWorld.ts:204-206`) — 호화 정책 환자에게 호화식을 먹일 수 있다. 명세는 이 부분을 말하지 않는다.
  - mutate·비결정·전역: 없음.

### 판정: 손봐서 옮김 — 정책 표(`policies`·식단 단계)와 `wantsToEat`·`chooseFood`는 거의 복사. 선점 계층(AI)·급식 배정(의료)·무드 기억 연결은 새 엔진의 해당 카드 설계에 맞춰 다시 엮는다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 절식 23h 판정 `tick - lastMealStartTick < 23 × 375`(`needs.ts:150`), 호화 버프 만료 틱(`jobNeeds.ts:148`), 급식 1단위 75틱(`medicine.ts:166`).
- RNG: 없음.
- 전투 중 콜로니 시계 정지 (해석): 정책 판정은 허기(colony)를 읽으므로 전투 중 허기가 멈추면 새 식사·급식 수요도 생기지 않는다. 절식 23h 시계와 호화 버프 24h도 콜로니 시간으로 재는 것이 일관적이다(해석).
- 명령/이벤트화: `setFoodPolicy { colonistId, policy }`, `setAllFoodPolicy { policy }`(거부 `unknownColonist → invalidFoodPolicy`, `commandOps.ts:19-28`) → `GameCommand`. 이벤트 `mealEaten { colonistId, itemKind, units }`(`actionLifeCook.ts:239-244`); 급식 완료는 이벤트가 없다.
- 저장 형식: `foodPolicyById`는 희소(`?? defaultPolicy`, `needsWorld.ts:45`) — JSON-plain. `undefined` 위험 없음(키 생략 방식).
- 순수 → 제자리 mutate: `preemptForNeeds`는 `colonistIds` 순서로 한 사람씩 결과를 누적한다(`jobNeeds.ts:125-245`). 앞사람의 식사 배정이 뒷사람의 공급 주장에 반영되는 순서를 제자리 방식에서도 지켜야 같은 결과가 나온다.

### 테스트
- 그대로 쓸 것: `needs.test.ts` › `NDS-20/22 meal decisions`, `NDS-21/23 food choice`(제목만 고침), `autonomy.test.ts` › `④`(순수 함수).
- 고쳐 쓸 것: `autonomy.test.ts` › `정책·작업·훈련`의 정책 수치 부분.
- 다시 써야 할 것: `needsFood.test.ts` › `NDS-20 food policy commands`, `WLD-106 eating`; `autonomy.test.ts` › `⑤ 의료 배정`, 일괄 명령, R4-02 급식, 구판 세이브 거절.

### 크기·위험: 중간 — 위험: 호화 버프가 무드 기억 이름(`ateLuxuryMeal`)으로 판정돼 무드 카드를 바꾸면 식량 정책이 조용히 깨질 수 있다.

### 내정 → 전투 최소 인터페이스
- `isOnDuty(colonistId)`(징집 — 선점·급식 담당 제외, 징집 시 작업 취소).
- `safeZone(): tile 집합 | null`(대피령 — 급식·수면 경로 제한).
- `isReservedForCombatTask(colonistId)`(현재는 레버 조작자 `operateLever` 하나).
- 전투 쪽이 읽는 값: `isBusyWithNeed(colonistId)`(식사·수면·급식 중이면 반납 지연).

### 디렉터 결정 필요
- 급식 때 환자 정책을 따를지(호화 정책 환자에게 호화식 제공 포함) — 현재 따름.

---

## 3e. 욕구 (추가함) — 구 저장소 이름: `NeedsState`(`hunger`·`rest`·`lastMealStartTick`), `advanceNeedsTick`, `advanceNeedsWorld`, `getColonistActivity`, `NeedsActivity`, `ActivityTier`, 영양실조 `malnutrition`·탈진 `exhaustion`(건강 상태에 저장), `eat`/`sleep` 작업, `NDS-01~50`
- 범위: 추가함(공용 기반)

### 위치
- 파일:
  - `src/sim/needs/needs.ts` (266) — 전체 순수 구현(`advanceNeedsTick` `:53-109`, `eatFood` `:117-136`, `getMalnutritionStage` `:217-224`, `getNeedsEffects` `:227-241`, `getHungerState` `:244-248`)
  - `src/sim/needs/types.ts` (366) — 계약
  - `src/sim/world/needsWorld.ts` (339) — 활동 유도 `getColonistActivity`(`:59-128`), 효과 `getColonistNeedsEffects`(`:131-145`), 1단위 꺼내기 `takeFoodUnit`(`:219-244`), 수면 장소 `getSleepPlan`(`:274-283`), 매 틱 진행 `advanceNeedsWorld`(`:293-339`)
  - `src/sim/world/actionLifeCook.ts` — 식사 `startEatUnit/arriveEat/eatWork`(`:23-57,186-248`), 수면 `sleepWork`(`:251-292`)
  - `src/sim/world/jobNeeds.ts` — 식사·수면 작업 시작(`:30-87`)
  - `src/sim/world/step.ts:342-349` — 욕구 진행 + 무리 경보
  - `src/sim/world/create.ts:134,242,288` — 정착민 생성·제거 시 욕구
- 주요 함수·타입: 위 목록
- config: `src/data/needsConfig.ts:39-99` — `hunger.{hoursToEmpty 16, tierMultiplier, hungryBelow 15}`, `activityTier`(`:44-63`), `rest.{hoursToEmpty 20, bedHoursToFull 8, floorMultiplier 0.7, sleepAtOrBelow 25, wakeAtOrAbove 100}`, `malnutrition.{72, 120, 1.25, stages}`(`:71-80`), `exhaustion.{12,12}`, `nutrition`(`:85-94`), `meal.{satisfiedBelow 80, eatTicksPerUnit 75, spoilingAtOrBelow 0.2}`(`:95-99`); 무리 문턱은 AI 쪽 `ai.activity.{warnAt 0.5, stopAt 0.85}`
- 테스트: `needs.test.ts`(38 it / 10 describe); `needsFood.test.ts` › `WLD-20/21`(2), `WLD-101/111`(2), `WLD-107 sleeping`(4), `NDS-40~44 / HLT-28`(4), `WLD-113 deleted`(2); `autonomy.test.ts` › 무리 수면 4건(`:351-432`), 오락·과식 제거(`:309-312`)
- 명세: `needs.md` `NDS-01~50`(`:46-96`, 단 R4로 오락·포만 삭제 — `autonomy.md:8`), `autonomy.md` R4-01 활동 3단계(`:14-17`), R4-08 무리 수면 해석(`:118`), R4-04 기상 경계(`:63`)

### 의존
- 다른 도메인:
  - 건강: 영양실조·탈진 값은 `HealthState`에 저장되고 욕구가 진행시킨다(`needsWorld.ts:321-334`). 행동불능 판정(`HLT-48`)·기상 경계는 건강 카드.
  - AI: 언제 자고 깨고 먹는지(선점 계층·일과 슬롯)는 `getNeedLayers`(`ai/ai.ts:33-58`)와 `sleepWork`의 활동 정책 분기(`actionLifeCook.ts:263-272`) — AI/활동 정책 카드 경계.
  - 무드: 수면 기억 `privateBedroom/wellRested`(`actionLifeCook.ts:275-287`), 허기 상태 `getHungerState`→무드 요인(`moodWorld.ts:66`).
  - 작업 속도: 영양실조 단계 %가 모든 작업 속도에 들어감(`actionLifeCook.ts:319`, `actionWorkLabor.ts:365`).
  - 침대: `availableBed`(`bedWorld.ts:15`, 의무실 우선 등 R4 침대 규칙).
- UI/렌더: 욕구 블록(`src/ui/sheets/NeedsBlock.tsx`), 영양실조 단계 표시(`src/ui/needsFoodStatus.ts:9`).
- 변동 구역 경계:
  - **무리 경보** 이벤트 `overworkWarning`(`step.ts:343-348`, `commandOps.ts:49-51`)는 통합 경보 UI로 간다(경보 = 변동 구역).
  - **아사 행동불능** `colonistIncapacitated`의 `causeKey: 'food'`(`step.ts:101-105`).
  - 징집 중엔 욕구 선점이 꺼진다(`jobNeeds.ts:127-128`) — 3d와 같음.
  - 수면 경로·침대 선택이 대피령 안전 구역을 따른다(`jobNeeds.ts:64`, `bedWorld.ts:7-17`).

### 건강
- 등급: **B** — 계산은 명세 공식과 같고 경계 스냅·입력값 판정(`NDS-44`)까지 테스트되지만, R4 삭제 뒤 남은 죽은 타입·인자·거짓 주석과 명세 표류가 많다.
- 발견:
  - (중간, 명세·주석 표류) `needs.md`가 오락(`NDS-13`)·포만(`NDS-12`·`30`)을 그대로 적고 있음(3d와 같은 원인). 코드 주석도 옛 상태: "three need gauges"(`needs/types.ts:25`), 머리말의 well-fed buff(`:4-6`), `EatResult`의 존재하지 않는 필드 설명(`:250`), `getNeedsEffects`의 "well-fed blood multiplier"(`:356`). 테스트 제목도("recreation capped at 100" `needsFood.test.ts:131`, "recreation 48 h" `needs.test.ts:170`, "well-fed" `needs.test.ts:297,445`) 본문과 다르다.
  - (낮음, 죽은 코드) `NeedsActivity`의 `clean`·`firefight`·`hunt`(`needs/types.ts:56,64-65`)와 그 설정 키(`needsConfig.ts:53,61-62`)는 어떤 경로에서도 만들어지지 않는다(`getColonistActivity` `needsWorld.ts:59-128`, `workConfig.ts:37-43`). `eatFood`의 `_policy/_tick/_itemCategory`(`needs.ts:120-122`), `getNeedsEffects`의 `_needs/_tick`(`needs.ts:228-230`)는 안 쓰는 인자. `wantsToSleep`(`needs.ts:207`)·`activityTier`(`needs.ts:48`)는 테스트에서만 쓰임(AI는 설정을 직접 읽음 `ai/ai.ts:53`).
  - (낮음, 해석) 행동불능 정착민의 수면 표면은 침대 위여도 항상 `floor`(`needsWorld.ts:66`)인데, 건강 쪽 회복 판정은 침대 위면 `bed`(`step.ts:57-62`). 휴식 회복이 0.7배로 계산된다. 명세에 정해진 바 없음.
  - (낮음, 성능) `advanceNeedsWorld`가 정착민마다 `needsById` 전체를 복사(`needsWorld.ts:318`) — 인원이 적어 무시 가능.
  - 하드코딩: 게이지 상한 100(`needs.ts:41-42,65,88-91,129-130`)은 척도 경계라 허용 범위. mutate·비결정·전역: 없음.
  - 세이브: `needsById`의 `hunger/rest/lastMealStartTick` 검사 있음(`saveEnvelope.ts:229-231`).

### 판정: 손봐서 옮김 — `advanceNeedsTick`은 `dt` 변환만 하면 복사 가능. 활동 유도(`getColonistActivity`)는 새 게임의 작업 종류 목록에 맞춰 다시 쓰고, 죽은 멤버·옛 주석은 옮기지 않는다.

### 새 엔진에 맞추려면 바꿀 것
- 고정 틱: 모든 증감이 "시간당 비율 ÷ 375"를 매 틱 적용(`needs.ts:56-97`). 새 엔진에서는 `rate × dt(게임시간)`으로. 식사 1단위 75틱(`needsConfig.ts:97`, `actionLifeCook.ts:199`). 무리 수면은 일과 시각(04:00)과 탈진 문턱을 읽음(`actionLifeCook.ts:268-272`).
- RNG: 없음.
- 전투 중 콜로니 시계 정지 (해석): 허기·영양실조 = colony(새 엔진 문서에 '배고픔'이 colony). 휴식·탈진을 어느 시계에 둘지는 정해져 있지 않다 — 무리 근무 탈진과 전투원의 피로가 얽혀 디렉터 결정 필요.
- 명령/이벤트화: 욕구 자체의 플레이어 명령은 없음(활동 정책 명령은 AI 카드). 이벤트: `mealEaten`, `overworkWarning`, `colonistIncapacitated(food)`.
- 저장 형식: `needsById`는 JSON-plain. `lastMealStartTick`은 절대 틱 → 콜로니 시간으로. `chooseFood`의 `Infinity`(`needs.ts:186`)는 지역 변수라 상태에 들어가지 않음.
- 순수 → 제자리 mutate: `NDS-44`(한 틱의 모든 조건은 입력값으로 판정 — 허기 0이었는지로 영양실조, 휴식 0이었는지로 탈진, `needs.ts:60-103`). 제자리 방식에서 허기를 먼저 덮어쓰고 영양실조를 계산하면 결과가 달라지므로 "옛 값 읽기 → 새 값 계산 → 한꺼번에 쓰기"를 유지해야 한다. 활동은 그 틱 행동 뒤(4단계 끝) 상태에서 유도한다(`step.ts:342`).

### 테스트
- 그대로 쓸 것: `needs.test.ts` › `NDS-02/03`, `NDS-40~42`, `NDS-11/12/43`(제목 정리), `NDS-42/50`, `W2-4.5 ⑥ boundary snap`.
- 고쳐 쓸 것: `needs.test.ts` › `NDS config spec values`(죽은 키 제거·제목), `NDS module`.
- 다시 써야 할 것: `needsFood.test.ts` › `WLD-101/111`, `WLD-107 sleeping`, `NDS-40~44 / HLT-28`; `autonomy.test.ts` 무리 수면 4건(AI·일과에 묶임).

### 크기·위험: 중간 — 위험: 활동 유도가 모든 작업 종류(`job.kind` 전수 switch, `needsWorld.ts:84-127`)에 기대어, 새 게임의 작업 목록이 바뀌면 같이 다시 써야 한다.

### 내정 → 전투 최소 인터페이스
- `isOnDuty(colonistId)`(욕구 선점 끄기).
- `safeZone()`(수면 경로·침대 선택).
- 전투 쪽이 받는 이벤트: `overworkWarning`, `colonistIncapacitated{cause}`(경보로).
- (해석) 전투 행동 중 허기 소모 단계: 지금은 전투 이동이 `move`(light) 등 기존 활동으로 잡힌다(`needsWorld.ts:79-81`). 전투 활동을 따로 둘지는 전투 설계에 따름 — 판단 보류.

### 디렉터 결정 필요
- 전투 중 휴식·탈진을 콜로니 시계(멈춤)에 둘지 실제 시계에 둘지.
- 행동불능 환자의 휴식 회복을 침대 기준으로 할지(현재 항상 바닥 0.7배).

---

## 종합: 내정 → 전투 최소 인터페이스 (지금 코드의 실제 경계를 일반화)
| 값/이벤트 | 지금 코드에서 쓰는 곳 | 쓰는 카드 |
|---|---|---|
| `isCombatActive(): boolean` (새 엔진 `clock.frozen`) | 구판엔 없음 — 새 엔진의 콜로니 시계 정지로 생김 | 3a·3b·3d·3e |
| `isOnDuty(colonistId): boolean` + 징집 시작 시 작업 취소 | `isDrafted` `combatGating.ts:19-21` → `jobNeeds.ts:128`, `medicine.ts:193`, `jobs.ts:33`; `takeOnDuty` `commandCombat.ts:87-90` | 3c·3d·3e |
| `consumerPowered(buildingId): boolean` | `readPowerSlots(...).powered` `farmFood.ts:202`, `actionLifeCook.ts:310`; 전투 전력 전환 `power/balance.ts:285-288` | 3c |
| `tilePowered(tile): boolean` | `tileModulePower[tile].powered` `farmFood.ts:352`, `realtime.ts:160` | 3a·3b |
| `safeZone(): Set<tile> \| null` | `careNav` `bedWorld.ts:7-13` → `jobNeeds.ts:64`, `medicine.ts:182,228-235` | 3d·3e |
| `workLightMultiplier(colonistId): number` | `domesticMultiplier` `realtime.ts:191-199` → `actionLifeCook.ts:315`, `actionWorkLabor.ts:361` | 3a·3c |
| `dropLoot(kind, amount, tile)` (상자, 냉장 제외) | `addToSupplyCrate` `combatStep.ts:689-699`, `farmFood.ts:381` | 3b |
| 전투 쪽이 읽는 `isBusyWithNeed(colonistId)` | `GEAR_RETURN_WAITS_FOR` `combatMoves.ts:315` | 3d·3e |
| 이벤트 `overworkWarning`, `colonistIncapacitated{cause:'food'}` | `step.ts:343-348`, `step.ts:101-105` | 3e |
| 약속: 체력 없는 칸(밭)은 공격·돌파 대상 아님 | `foodLogistics.md:56-58` | 3a |

## 종합: 디렉터 결정 필요
1. **시간 척도:** 새 엔진에서 "게임 1시간 = 콜로니 시간 몇 초"인지. 구판의 375틱/시간, 작업량(파종·수확 100, 레시피 120~260), 식사 75틱이 모두 이 비율에 기대어 있다.
2. **전투 중 시계 배정:** 냉동 보냉(전력=real)과 부패(colony 후보)를 같은 시계에 둘지 / 휴식·탈진 시계 / 내정 작업(조리·파종) 진행을 전투 중 멈출지.
3. 작물 성장 조건을 "버킷 순간 표본"으로 둘지 시간 적분으로 할지.
4. 보냉 값 32비트 반올림 유지 여부.
5. 급식 때 환자 정책(호화식 포함)을 따를지.
6. 행동불능 환자 휴식 회복을 침대 기준으로 할지.

## 조사하지 못한 것
- 월드 테스트 파일(`foodLogistics.test.ts`, `needsFood.test.ts`, `autonomy.test.ts`, `act1World.test.ts`)은 실행하지 않았다(메인 세션 담당). 직접 돌린 것은 `food.test.ts`·`needs.test.ts` 2파일(71건 통과)뿐.
- 물류안 A 운반 전체(`supply.ts:322-420`, `actionLogistics.ts`)·수리 비용 공급(`WLD-192`)은 냉장 보관과 맞닿는 순위 부분만 봤다. 적치·운반 카드에서 따로 다뤄야 한다.
- 무드(식사·수면 기억 값과 사기 수렴), AI 선점 계층(`getNeedLayers`)·활동 정책(무리·요양) 세부, 의료 5계층 선택 규칙은 경계만 적고 내부는 검사하지 않았다.
- 전력 부하 차단·재가동 쿨다운이 냉동 랙·버섯 랙에 실제로 어떻게 걸리는지(`power/balance.ts` 타일 모듈 경로)는 읽지 않았다(전력 카드).
- 35일 배치 시뮬·틱 벤치(`src/sim/__bench__`)에서 식량 지표가 어떻게 나오는지는 보지 않았다.
- `jobById`의 `cook`·`eat` 작업 모양 세이브 검증 여부는 `feed`만 확인했다(`saveEnvelope.ts:238-244`). 나머지 작업 검증은 세이브 카드에서 확인 필요.
- Google 드라이브 설계 문서는 이 임무 범위가 아니어서 읽지 않았다.
