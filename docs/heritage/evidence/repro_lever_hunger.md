# 재현 기록 — 배고픈 레버 담당의 '작업 뒤집힘' 교착 (pocket-rim main `77409c6`)

> 보조 자료. 2026-12-19 분석 세션이 저장소 밖 임시 폴더에서 돌린 탐침 테스트의 기록이다. pocket-rim 저장소 파일은 하나도 바꾸지 않았다. 처음 돌린 것은 작업 배정 분석 에이전트이고, 메인 세션이 같은 탐침을 다시 돌려 같은 결과를 얻었다.

## 무엇을 봤나
- 상황: 시작 월드(`W0`) + 배전반 1개 + 정착민 전원 허기 10 + 해치에 간편식 50개. 그 상태에서 `toggleCombatPower { on: true }`(전투 전력 전환 레버 당기기 요청)를 넣고 400틱을 돌린다.
- 결과(두 번 실행 모두 같음):
  - 400틱 동안 `combat.combatPowerMode`가 끝내 `false`다. 레버가 한 번도 당겨지지 않았다.
  - 레버 담당 `c1`은 매 틱 끝에 `eat/eat/p0` 상태다. 진척이 0인 채로 매 틱 새로 시작한다.
  - 바닥 아이템이 1틱에 1개씩 늘어 37개가 됐다. 식사가 취소될 때마다 꺼낸 식사가 바닥에 떨어진다.
  - 허기는 10 → 5.3으로 계속 떨어졌다.
- 대조군(같은 배치, 허기 정상): **42틱** 만에 전환이 끝났다.

## 원인(코드)
- 욕구 선점 `preemptForNeeds`는 징집자, 의료 작업(`feed`·`tend`·`rescue`), 식사 중, 이동 명령만 건너뛴다(`src/sim/world/jobNeeds.ts:126-132`). 비징집 정착민의 `operateLever` 작업은 빠져 있다. 그래서 배고픈 레버 담당은 식사로 선점된다.
- 다음 틱에 레버 단계가 같은 정착민을 다시 레버 담당으로 고르고 식사를 취소한다. 이 두 규칙이 매 틱 서로를 되돌린다.
- 같은 꼴의 교착 5건을 R8에서 고쳤다(`docs/spec/act1Wrap.md` §6-1, `docs/spec/OPEN_QUESTIONS.md` `OQ-337`). 레버 ↔ 의료 배정 뒤집힘은 고쳤지만 레버 ↔ 식사는 남아 있다.

## 새 게임에 주는 교훈
- 여러 규칙이 같은 틱 안에서 같은 정착민의 작업을 서로 되돌리면, 틱 끝 상태만 보는 테스트로는 보이지 않는다. OQ-337이 이미 적어 둔 교훈 그대로다.
- 새 작업 배정 시스템은 "전투 심부름(레버·환복·반납)과 욕구·의료 선점 사이의 우선순위"를 표 하나로 정하고, 한 틱 안에서 일어난 작업 취소 흔적까지 테스트해야 한다. (해석) 이것은 설계 제안이 아니라 테스트 방식에 대한 기록이다. 우선순위 자체는 변동 구역 설계와 함께 정한다.

## 탐침 코드 (다시 돌리는 법)
pocket-rim 체크아웃 밖에 빈 폴더를 만들고 아래 파일을 `lever.test.ts`로 저장한다. `<POCKET_RIM>`을 체크아웃 경로로 바꾼 뒤 그 폴더에서 `npx vitest run lever.test.ts --root . --globals`로 돌린다(pocket-rim의 `node_modules`가 설치돼 있어야 한다).

```ts
// Read-only probe: does a hungry undrafted lever operator thrash between operateLever and eat?
import { W0, step, withBuildings, withNeeds, withStorage, at, cfg } from '<POCKET_RIM>/src/sim/world/testHelpers';
import { placeBuildingBlueprint } from '<POCKET_RIM>/src/sim/map';

function spot(w: any) {
  for (let r = 6; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const pos = at(dx, dy);
    if (placeBuildingBlueprint(w.map, 'powerPanel', pos, 0, cfg.map, cfg.build).placed !== null) return pos;
  }
  throw new Error('no spot');
}

describe('probe', () => {
  it('lever operator with a forced warning meal', () => {
    const base = { ...W0, tick: 10 };
    const { world } = withBuildings(base, [{ kind: 'powerPanel', pos: spot(base) }]);
    let w: any = withStorage(withNeeds(world, { hunger: 10 }), { simpleMeal: 50 });
    w = step(w, [{ type: 'toggleCombatPower', on: true }]).world;
    for (let i = 0; i < 400 && !w.combat.combatPowerMode; i++) w = step(w).world;
    console.log('hungry: combatPowerMode', w.combat.combatPowerMode, 'tick', w.tick, 'items', Object.keys(w.items).length);
  });
  it('control: fed operator', () => {
    const base = { ...W0, tick: 10 };
    const { world } = withBuildings(base, [{ kind: 'powerPanel', pos: spot(base) }]);
    let w: any = step(world, [{ type: 'toggleCombatPower', on: true }]).world;
    let i = 0;
    for (; i < 400 && !w.combat.combatPowerMode; i++) w = step(w).world;
    console.log('control: combatPowerMode', w.combat.combatPowerMode, 'after', i);
  });
});
```
(원본 탐침은 매 틱 레버 담당의 작업 종류·단계·진척·허기·바닥 아이템 수·레버 예약을 기록했다. 위는 결론만 출력하도록 줄인 판이다.)
