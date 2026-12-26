/** What the player reads when the game itself has met a fault; part of the table in ./i18n.ts. */
export const FAULT_EN = {
  'fault.title': 'The game has met a fault',
  'fault.about': 'It cannot go on from this moment. Your saved games are as they were.',
  'fault.line': '{what} · tick {tick}',
  'fault.load': 'Open the last save',
  'fault.title.go': 'To the title',
  'loads.fault': 'The game met a fault opening it',
  'say.openFault': 'The game met a fault while opening this. Your saved games are as they were.',
};

export const FAULT_KO: Record<keyof typeof FAULT_EN, string> = {
  'fault.title': '게임에 오류가 났습니다',
  'fault.about': '지금 상태에서는 더 진행할 수 없습니다. 저장된 게임은 그대로 있습니다.',
  'fault.line': '{what} · tick {tick}',
  'fault.load': '마지막 저장 열기',
  'fault.title.go': '처음 화면으로',
  'loads.fault': '여는 중 게임 오류',
  'say.openFault': '여는 중에 게임 오류가 났습니다. 저장된 게임은 그대로 있습니다.',
};
