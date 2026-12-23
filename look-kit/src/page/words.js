// The words on the director's page (Korean). Only this folder and page.html hold words for people.
export const GROUPS = [
  ['기지', ['wall', 'door', 'deck', 'pod', 'anchor', 'collector']],
  ['발판', ['platform', 'walkway', 'step']],
  ['장치', ['heart', 'lever', 'drill', 'smelter', 'refinery', 'workbench', 'research', 'stove', 'rack', 'freezer', 'combatRack', 'bed', 'hospital', 'mushroom', 'potato', 'fiberwood']],
  ['물자', ['goods']],
  ['수달', ['otterLooks', 'otterWork', 'otterLife', 'otterFight']],
  ['괴물', ['monster', 'monsterMoves']],
  ['무기', ['turret', 'mortar']],
];
export const NAME = {
  wall: '벽', door: '문', deck: '갑판 타일', pod: '구석 궤도', anchor: '앵커', collector: '수집기', walkway: '발판 (가) 한 층', step: '발판 (나) 낱개', platform: '발판 (다) 이어지는 판',
  heart: '심장 발전기', lever: '레버', drill: '드릴', smelter: '제련로', refinery: '정제기', workbench: '작업대', research: '연구대', stove: '화덕', rack: '자재 선반', freezer: '냉동 선반', combatRack: '전투 선반', bed: '침대', hospital: '병상', mushroom: '버섯 타일', potato: '감자 타일', fiberwood: '섬유목 타일',
  goods: '물자 14종', otterLooks: '열 마리 구별', otterWork: '일하는 동작', otterLife: '지내는 동작', otterFight: '싸우는 동작', monster: '몸 여섯 종', monsterMoves: '움직임', turret: '기본 포탑', mortar: '곡사포',
};
export const GOODS = { shale: '셰일', ore: '광석', stone: '석재', steel: '강철', mushrooms: '버섯', potato: '감자', fiberwood: '섬유목', simpleMeal: '간단한 식사', fineMeal: '좋은 식사', luxuryMeal: '호화 식사', preservedMeal: '보존 식량', chemfuel: '화학연료', polymer: '폴리머', component: '부품' };
export const ACT = {
  idle: '가만히', walk: '걷기', carry: '나르기', dig: '드릴 작업', build: '짓기·망치질', cook: '요리', plant: '심기', harvest: '거두기', eat: '먹기', sleep: '자기', ready: '전투 준비', fire: '벽 너머로 쏘기', hit: '맞음', down: '쓰러짐', haul: '동료 업기', gear: '전투복 갈아입기', relax: '저녁 쉬기', tired: '피곤', hungry: '배고픔', study: '연구·조작', reach: '집기·놓기',
};
const DEV = ['대기', '작동', '전력 없음', '손상'];
export const STATE = {
  wall: ['멀쩡', '손상 1', '손상 2', '손상 3', '잔해'], door: ['닫힘', '열림', '잠김', '손상 1', '손상 2', '손상 3', '잔해'], collector: ['대기 (멈춤)', '작동 (주행 중)', '손상'],
  drill: ['대기', '셰일 캐기', '광석 캐기', '전력 없음', '손상'], smelter: DEV, stove: DEV, workbench: DEV, research: DEV, refinery: ['대기', '화학연료', '폴리머', '전력 없음', '손상'],
  heart: ['1단계 · 연료 가득', '1단계 · 절반', '1단계 · 바닥', '1단계 · 손상', '2단계 · 연료 가득', '2단계 · 절반 아래'], lever: ['올림 (평시)', '내리는 중', '내림 (전투)'],
  combatRack: ['여덟 벌', '네 벌 나감', '모두 나감', '손상'], bed: ['비어 있음', '자는 중', '손상'], hospital: ['비어 있음', '치료 중', '전력 없음', '손상'],
  mushroom: ['1단계', '2단계', '3단계', '4단계 (다 자람)', '손상'], potato: ['1단계', '2단계', '3단계', '4단계 (다 자람)', '전력 없음 (시듦)', '손상'], fiberwood: ['1단계', '2단계', '3단계', '4단계 (다 자람)', '손상'],
  turret: ['잠듦', '깨는 중', '깸 · 겨눔', '발사', '전력 부족 (빨간 불)', '손상', '잔해'], mortar: ['잠듦', '깨는 중', '깸 · 겨눔', '발사', '전력 부족 (빨간 불)', '손상', '잔해'],
};
export const NOTE = {
  platform: '(가)와 (나)를 합친 안입니다. 바닥과 뚜렷이 다른 짙은 판이고, 이어 놓으면 테두리와 줄무늬가 한 덩어리로 이어집니다. 작은 노란 눈금이 칸의 경계입니다.',
  walkway: '바깥벽 안쪽을 따라 저절로 이어지는 한 층입니다. 모서리·끝·빈칸이 알아서 모양을 바꿉니다.', step: '지금처럼 칸마다 따로 놓는 발판입니다. 크기와 규칙은 (가)와 같습니다.',
  heart: '둘레의 열 칸 불과 네 통의 셰일이 연료량입니다. 연료가 바닥나면 빨갛게 바뀝니다.', combatRack: '빈 자리에는 걸려 있던 총과 투구의 자국이 보입니다.',
  drill: '초록 불 = 작동, 은은한 불 = 대기, 빨간 불 = 전력 없음, 주황 깜빡임 = 손상. 모든 장치가 같습니다.', otterLooks: '목도리 색과 머리의 특징 하나로 구별합니다. 전투복에서는 투구 줄무늬가 목도리 색입니다.',
  monster: '모두 같은 돌 조각 가족입니다. 광택 없이, 능선 몇 곳만 빛을 받습니다.', monsterMoves: '멈췄다가 튀듯 움직입니다. 죽으면 조각과 재로 부서집니다.',
};
