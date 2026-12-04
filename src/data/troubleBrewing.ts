import type { RoleCategory, RoleDefinition, RoleId } from '@domain/types';

export interface AlignmentCounts {
  townsfolk: number;
  outsiders: number;
  minions: number;
  demons: number;
}

/**
 * 공식 《시계탑에 흐른 피》 5~15인 진영 배분표.
 * 7인 이상 표준 규칙과 5~6인 Teensyville 인원표를 모두 지원합니다.
 */
export const PLAYER_COUNT_DISTRIBUTION: Record<number, AlignmentCounts> = {
  5: { townsfolk: 3, outsiders: 0, minions: 1, demons: 1 },
  6: { townsfolk: 3, outsiders: 1, minions: 1, demons: 1 },
  7: { townsfolk: 5, outsiders: 0, minions: 1, demons: 1 },
  8: { townsfolk: 5, outsiders: 1, minions: 1, demons: 1 },
  9: { townsfolk: 5, outsiders: 2, minions: 1, demons: 1 },
  10: { townsfolk: 7, outsiders: 0, minions: 2, demons: 1 },
  11: { townsfolk: 7, outsiders: 1, minions: 2, demons: 1 },
  12: { townsfolk: 7, outsiders: 2, minions: 2, demons: 1 },
  13: { townsfolk: 9, outsiders: 0, minions: 3, demons: 1 },
  14: { townsfolk: 9, outsiders: 1, minions: 3, demons: 1 },
  15: { townsfolk: 9, outsiders: 2, minions: 3, demons: 1 },
};

export const ROLES: Record<RoleId, RoleDefinition> = {
  washerwoman: {
    id: 'washerwoman',
    nameKo: '세탁부',
    nameEn: 'Washerwoman',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '첫날 밤 자동 정보',
    abilitySummary: '첫날 밤, 앱이 골라준 2명 중 1명이 어떤 마을주민인지 알게 됩니다.',
    abilityDetail:
      '내가 누굴 고르는 게 아니라 첫날 밤에 앱이 자동으로 "철수 또는 영희 중 1명이 [점쟁이]입니다" 같은 단서를 줍니다. 둘 중 1명만 진짜 그 직업이고, 다른 1명은 섞여 나온 아무 사람입니다(중독이나 주정뱅이 상태면 거짓 단서).',
    playTip:
      '안내받은 2명과 낮에 따로 대화해 누가 그 직업인지 확인하면, 그 사람은 확실한 선한 편입니다. 단, 주정뱅이는 세탁부 단서에 잡히지 않습니다.',
    firstNightOrder: 5,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: true,
  },
  librarian: {
    id: 'librarian',
    nameKo: '사서',
    nameEn: 'Librarian',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '첫날 밤 자동 정보',
    abilitySummary: '첫날 밤, 앱이 골라준 2명 중 1명이 어떤 외지인인지(또는 0명인지) 알게 됩니다.',
    abilityDetail:
      '내가 누굴 고르는 게 아니라 첫날 밤에 앱이 자동으로 "민수 또는 지수 중 1명이 [주정뱅이]입니다"처럼 알려주거나, 외지인이 없으면 "외지인 0명"이라고 알려줍니다.',
    playTip:
      '10인 게임에서 "외지인 없음"이 떴다면 하수인 중 남작이 없을 가능성이 큽니다. 반대로 주정뱅이 단서를 봤다면 두 사람 중 1명이 가짜 정보를 받고 있으니 꼭 알려주세요.',
    firstNightOrder: 6,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: true,
  },
  investigator: {
    id: 'investigator',
    nameKo: '조사관',
    nameEn: 'Investigator',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '첫날 밤 자동 정보',
    abilitySummary: '첫날 밤, 앱이 골라준 2명 중 1명이 어떤 악한 하수인인지 알게 됩니다.',
    abilityDetail:
      '내가 누굴 고르는 게 아니라 첫날 밤에 앱이 자동으로 "민수 또는 철수 중 1명이 [독살범]입니다" 같은 단서를 줍니다. 둘 중 1명이 그 하수인이고 다른 1명은 섞인 사람입니다(은둔자가 하수인으로 잘못 잡힐 수 있음).',
    playTip:
      '둘 중 1명이 확실한 악한 편(또는 은둔자)이라는 강한 단서입니다. 특히 본 하수인이 "남작"이라면 게임에 외지인이 2명 들어왔다는 뜻이므로 큰 힌트가 됩니다.',
    firstNightOrder: 7,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: true,
  },
  chef: {
    id: 'chef',
    nameKo: '요리사',
    nameEn: 'Chef',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '첫날 밤 자동 정보',
    abilitySummary: '첫날 밤, 바로 옆자리에 나란히 앉은 악한 사람 쌍이 몇 쌍인지 압니다.',
    abilityDetail:
      '첫날 밤에 앱이 원형 좌석 기준으로 서로 바로 옆에 붙어 앉은 악한 사람 쌍의 개수를 자동으로 알려줍니다(예: 악 2명이 나란히 앉으면 1쌍, 3명이 나란히 앉으면 2쌍).',
    playTip:
      '0쌍이면 악한 팀끼리 떨어져 앉았다는 뜻이고, 1쌍 이상이면 누군가 바로 옆 친구와 한패입니다. 첫날 정보를 얻고 난 뒤에는 편하게 공유해 추리를 도우세요.',
    firstNightOrder: 8,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: true,
  },
  empath: {
    id: 'empath',
    nameKo: '공감인',
    nameEn: 'Empath',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '매 밤 자동 정보',
    abilitySummary: '매일 밤, 살아있는 양옆 이웃 중 악한 사람이 몇 명(0~2)인지 압니다.',
    abilityDetail:
      '매일 밤 앱이 자동으로 내 양옆에 앉은 "살아있는" 이웃 중 악한 사람이 몇 명인지 숫자로 알려줍니다. 바로 옆 사람이 죽으면 건너뛰고 그 다음 살아있는 이웃을 봅니다.',
    playTip:
      '어젯밤까지 0명이었는데 옆 사람이 죽고 나서 숫자가 1명으로 바뀌었다면, 새로 인접해진 사람이 악한 팀일 확률이 매우 높습니다.',
    firstNightOrder: 9,
    otherNightOrder: 6,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: true,
  },
  fortune_teller: {
    id: 'fortune_teller',
    nameKo: '점쟁이',
    nameEn: 'Fortune Teller',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '매 밤 2명 선택',
    abilitySummary:
      '매일 밤 2명을 고르면, 그 2명 안에 악마(임프)가 있는지 답 1개("예/아니오")만 받습니다.',
    abilityDetail:
      '매일 밤 원하는 2명(본인 포함 가능)을 묶어서 점칩니다. 둘 중 1명이라도 진짜 악마(임프)면 "예", 둘 다 아니면 "아니오"가 뜹니다(하수인은 "아니오"가 나옵니다). 단, 게임 시작 시 점쟁이 본인을 제외한 선한 사람 중 딱 1명이 게임 끝까지 고정으로 "악마처럼 보이는 함정 인물"로 몰래 정해져 있어, 그 사람이 섞여 있어도 "예"가 뜹니다.',
    playTip:
      '"아니오"가 뜨면 두 사람 모두 확실히 악마가 아닙니다! 반대로 "철수+영희"를 찍어 "예"가 나왔다면, 다음 날 밤 "철수+민수"처럼 1명만 바꿔 다시 점쳐 보세요. "아니오"가 나오면 철수는 결백하고 영희가 악마(또는 고정 함정 1명)라는 뜻입니다.',
    firstNightOrder: 10,
    otherNightOrder: 7,
    firstNightAction: 'pick_two_any',
    otherNightAction: 'pick_two_any',
    actionInstruction: '악마가 있는지 확인해 볼 플레이어 2명을 선택하세요.',
    isActivePreference: true,
  },
  undertaker: {
    id: 'undertaker',
    nameKo: '장의사',
    nameEn: 'Undertaker',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '둘째 밤~ 자동 정보',
    abilitySummary: '오늘 낮 투표로 처형된 사람이 있다면 그 사람의 진짜 직업을 압니다.',
    abilityDetail:
      '둘째 밤부터 낮 투표(또는 처녀 능력)로 처형되어 죽은 사람이 있을 때, 앱이 자동으로 그 사람의 실제 직업을 알려줍니다. 주정뱅이는 "주정뱅이"로 보입니다.',
    playTip:
      '처형당한 친구가 낮에 주장하던 직업과 다르게 나왔다면 거짓말을 한 악한 팀이었거나, 내가 독살범에게 중독/주정뱅이 상태라는 뜻입니다.',
    firstNightOrder: null,
    otherNightOrder: 8,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: true,
  },
  monk: {
    id: 'monk',
    nameKo: '수도승',
    nameEn: 'Monk',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '둘째 밤~ 1명 보호',
    abilitySummary: '둘째 밤부터 매일 밤 본인 외 1명을 골라 악마의 살해로부터 지켜줍니다.',
    abilityDetail:
      '둘째 밤부터 매일 밤 본인을 제외한 친구 1명을 선택하면, 오늘 밤 임프가 그 사람을 죽이려 해도 죽지 않습니다(독살범의 중독은 막지 못함).',
    playTip:
      '점쟁이·공감인·장의사처럼 임프가 노릴 만한 핵심 정보직을 몰래 지켜 밤 사망자를 0명으로 만들어 보세요. 내가 수도승임을 너무 일찍 말하면 악마가 나부터 노립니다.',
    firstNightOrder: null,
    otherNightOrder: 2,
    firstNightAction: 'none',
    otherNightAction: 'pick_one_other',
    actionInstruction: '오늘 밤 악마의 공격으로부터 지켜줄 플레이어 1명을 선택하세요 (본인 제외).',
    isActivePreference: true,
  },
  ravenkeeper: {
    id: 'ravenkeeper',
    nameKo: '까마귀지기',
    nameEn: 'Ravenkeeper',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '밤 사망 시 정체 확인',
    abilitySummary: '밤에 죽임을 당하면 친구 1명의 진짜 직업을 확인할 수 있습니다.',
    abilityDetail:
      '죽었을 때만 따로 폰을 조작하면 남에게 들통나기 때문에, 둘째 밤부터 "오늘 밤 내가 죽으면 정체를 볼 1명"을 미리 지정해 둡니다. 실제로 그날 밤 죽으면 즉시 그 사람의 직업을 봅니다.',
    playTip:
      '일부러 중요한 정보직(점쟁이·공감인 등)인 척 연기를 해서 임프가 나를 밤에 죽이도록 유도해 보세요. 가장 의심되는 친구 1명을 미리 찍어두면 좋습니다.',
    firstNightOrder: null,
    otherNightOrder: 5,
    firstNightAction: 'none',
    otherNightAction: 'preselect_ravenkeeper',
    actionInstruction: '만약 오늘 밤 살해당한다면 직업을 확인할 1명을 미리 지정하세요.',
    isActivePreference: true,
  },
  virgin: {
    id: 'virgin',
    nameKo: '처녀',
    nameEn: 'Virgin',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '낮 첫 지목 시 자동 발동',
    abilitySummary: '처음 처형 지목을 당했을 때, 지목한 사람이 마을주민이면 지목자가 즉시 처형됩니다.',
    abilityDetail:
      '게임 중 처음으로 처형 후보로 지목당했을 때, 나를 지목한 사람이 진짜 마을주민(또는 마을주민으로 잘못 감지된 스파이)이라면 투표 없이 그 사람이 즉시 처형되고 그날 낮이 바로 끝납니다.',
    playTip:
      '첫날 이미 단서를 다 쓴 마을주민(세탁부·요리사 등)에게 나를 지목해 달라고 하거나, 나 자신을 직접 지목해 내가 확실한 선한 편임을 증명할 수 있습니다.',
    firstNightOrder: null,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: false,
  },
  slayer: {
    id: 'slayer',
    nameKo: '처단자',
    nameEn: 'Slayer',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '낮 1회 공개 사격',
    abilitySummary: '게임 중 1번, 낮에 공개적으로 1명을 쏴서 악마라면 즉시 죽입니다.',
    abilityDetail:
      '낮 동안 언제든 1번 "처단자 공개 선언" 버튼으로 친구 1명을 쏠 수 있습니다. 대상이 실제 악마(임프)라면 즉시 사망합니다(다른 사람들도 가짜 선언은 1번 해볼 수 있습니다).',
    playTip:
      '초반에 감으로 쏘지 말고 유력한 악마 후보가 좁혀졌을 때 쓰세요. 설령 빗나가더라도 다른 처단자가 나타나지 않으면 선한 편으로 신뢰를 얻는 데 도움이 됩니다.',
    firstNightOrder: null,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: true,
  },
  soldier: {
    id: 'soldier',
    nameKo: '군인',
    nameEn: 'Soldier',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '자동 발동 (버튼 없음)',
    abilitySummary: '밤에 악마의 공격을 받아도 죽지 않습니다.',
    abilityDetail:
      '독살범에게 중독된 상태가 아닌 한, 임프가 밤에 나를 죽이려고 찍어도 실패하여 그날 밤 아무도 죽지 않습니다.',
    playTip:
      '일부러 중요한 정보직인 척 거짓 연기해서 임프가 밤에 나에게 공격을 낭비하게 만들어 보세요! 단, 독살범에게 중독되면 죽을 수 있으니 조심하세요.',
    firstNightOrder: null,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: false,
  },
  mayor: {
    id: 'mayor',
    nameKo: '시장',
    nameEn: 'Mayor',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '자동 발동 / 3인 승리 조건',
    abilitySummary: '생존자 3명이고 처형이 없으면 선 팀 승리. 밤 공격이 다른 사람에게 튕길 수 있습니다.',
    abilityDetail:
      '살아있는 사람이 정확히 3명인 날 아무도 처형되지 않고(동률 포함) 밤으로 넘어가면 선한 팀이 즉시 승리합니다. 밤에 임프가 시장을 죽이려 하면 다른 사람이 대신 죽을 수 있습니다.',
    playTip:
      '최후의 3인이 남았을 때 투표를 부결시키거나 동률을 만들어 처형 없이 밤으로 넘기면 선 팀이 바로 이깁니다! 끝까지 살아남아 신뢰를 얻는 것이 핵심입니다.',
    firstNightOrder: null,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: false,
  },
  butler: {
    id: 'butler',
    nameKo: '집사',
    nameEn: 'Butler',
    category: 'outsider',
    team: 'good',
    timingLabel: '매 밤 주인 선택',
    abilitySummary: '매일 밤 주인 1명을 고르며, 다음 날 주인이 찬성할 때만 나도 찬성할 수 있습니다.',
    abilityDetail:
      '살아있는 동안 매일 밤 본인을 제외한 주인 1명을 고릅니다. 다음 날 낮 투표에서 그 주인이 찬성해야만 나도 찬성할 수 있습니다(죽으면 이 제한이 사라져 유령표를 자유롭게 씁니다).',
    playTip:
      '가장 믿을 만한 선한 친구를 주인으로 고르세요. 투표에서 주인보다 순서가 먼저라면 앱이 "주인 대기"로 묶어주었다가 주인의 선택에 맞춰 자동 반영합니다.',
    firstNightOrder: 11,
    otherNightOrder: 9,
    firstNightAction: 'pick_one_other',
    otherNightAction: 'pick_one_other',
    actionInstruction: '내일 낮 투표를 따를 주인 1명을 선택하세요 (본인 제외).',
    isActivePreference: true,
  },
  drunk: {
    id: 'drunk',
    nameKo: '주정뱅이',
    nameEn: 'Drunk',
    category: 'outsider',
    team: 'good',
    timingLabel: '비밀 위장 (본인도 모름)',
    abilitySummary: '자신이 선한 마을주민이라고 믿지만 실제로는 외지인이며 능력이 작동하지 않습니다.',
    abilityDetail:
      '내 화면에는 게임에 없는 다른 마을주민 직업으로 표시되지만, 실제로는 주정뱅이라서 받는 단서가 거짓이며 처녀·처단자·군인·시장 같은 능력도 발동하지 않습니다.',
    playTip:
      '내 정보가 다른 친구들 이야기와 계속 어긋나거나 처녀·처단자 능력이 안 터졌다면 "혹시 내가 주정뱅이인가?" 의심하고 함께 추리해 보세요.',
    firstNightOrder: 1,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: false,
  },
  recluse: {
    id: 'recluse',
    nameKo: '은둔자',
    nameEn: 'Recluse',
    category: 'outsider',
    team: 'good',
    timingLabel: '자동 발동 (죽은 뒤에도 유지)',
    abilitySummary: '착한 선한 편이지만 남의 능력에 악한 팀·하수인·악마로 잘못 잡힐 수 있습니다.',
    abilityDetail:
      '조사관·요리사·공감인·점쟁이·장의사·처단자 등의 능력에 걸렸을 때, 죽은 뒤에도 악한 팀이나 하수인·악마로 잘못 감지될 수 있습니다.',
    playTip:
      '공감인이나 점쟁이의 단서를 헷갈리게 만들 수 있으니, 의심을 너무 많이 받기 전에 적당한 시점에 "내가 은둔자다"라고 밝혀 오해를 푸세요.',
    firstNightOrder: null,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: false,
  },
  saint: {
    id: 'saint',
    nameKo: '성자',
    nameEn: 'Saint',
    category: 'outsider',
    team: 'good',
    timingLabel: '낮 처형 시 즉시 패배',
    abilitySummary: '낮 투표로 처형당해 죽으면 선한 팀이 즉시 패배합니다.',
    abilityDetail:
      '독살범에게 중독되지 않은 성자가 낮 투표로 처형되면 악한 팀이 곧바로 승리합니다(밤에 임프에게 죽거나 처단자에게 맞는 것은 패배하지 않습니다).',
    playTip:
      '절대 처형당하지 않도록 조심하세요! 다만 악마가 살려고 성자인 척 연기하는 경우도 많으니 사서·조사관의 단서와 함께 신중히 설득하세요.',
    firstNightOrder: null,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: false,
  },
  poisoner: {
    id: 'poisoner',
    nameKo: '독살범',
    nameEn: 'Poisoner',
    category: 'minion',
    team: 'evil',
    timingLabel: '매 밤 1명 중독',
    abilitySummary: '매일 밤 1명을 골라 오늘 밤과 내일 낮 동안 능력을 고장 내고 거짓 정보를 줍니다.',
    abilityDetail:
      '중독된 플레이어는 능력이 작동하지 않거나 틀린 단서를 받게 됩니다(본인은 중독된 줄 모릅니다). 독살범이 죽으면 걸려 있던 독은 즉시 풀립니다.',
    playTip:
      '첫날 밤에는 점쟁이·공감인·요리사 같은 정보직을 노리고, 중반 이후에는 처단자·처녀·시장·군인 같은 위협적인 상대를 중독시켜 무력화하세요.',
    firstNightOrder: 4,
    otherNightOrder: 1,
    firstNightAction: 'pick_one_any',
    otherNightAction: 'pick_one_any',
    actionInstruction: '중독시킬 플레이어 1명을 선택하세요.',
    isActivePreference: true,
  },
  spy: {
    id: 'spy',
    nameKo: '스파이',
    nameEn: 'Spy',
    category: 'minion',
    team: 'evil',
    timingLabel: '매 밤 전체 역할표 열람',
    abilitySummary: '매일 밤 모든 사람의 진짜 역할표를 훔쳐봅니다. 선한 편으로 잘못 감지될 수도 있습니다.',
    abilityDetail:
      '죽은 뒤에도 매일 밤 "전체 역할표" 버튼으로 모든 친구의 실제 직업·주정뱅이·중독·보호 상태를 열람합니다. 남의 조사나 처녀 지목 시 선한 편/마을주민으로 잘못 잡힐 수 있습니다.',
    playTip:
      '게임에 없는 선한 직업으로 당당하게 연기하고, 밤에 훔쳐본 핵심 정보(누가 점쟁이·수도승·주정뱅이인지)를 낮에 임프·독살범과 몰래 공유하세요.',
    firstNightOrder: 12,
    otherNightOrder: 10,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: true,
  },
  scarlet_woman: {
    id: 'scarlet_woman',
    nameKo: '진홍빛 여인',
    nameEn: 'Scarlet Woman',
    category: 'minion',
    team: 'evil',
    timingLabel: '악마 사망 시 자동 승계',
    abilitySummary: '생존자가 5명 이상일 때 악마(임프)가 죽으면 내가 새로운 임프가 됩니다.',
    abilityDetail:
      '임프가 죽기 직전 기준 생존자가 5명 이상이고 중독 상태가 아니라면, 공지 없이 자신이 즉시 새로운 임프가 되어 게임을 이어갑니다.',
    playTip:
      '악마의 보험 역할입니다! 낮에 절대 의심받지 않도록 조용히 선한 편처럼 행동해, 임프가 먼저 처형당하더라도 끝까지 살아남아 역전하세요.',
    firstNightOrder: null,
    otherNightOrder: 3,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: false,
  },
  baron: {
    id: 'baron',
    nameKo: '남작',
    nameEn: 'Baron',
    category: 'minion',
    team: 'evil',
    timingLabel: '시작 시 인원 구성 변경',
    abilitySummary: '게임 시작 시 선한 마을주민 2명을 빼고 대신 외지인 2명을 추가합니다.',
    abilityDetail:
      '남작이 포함되면 착한 정보직이 2명 줄고, 대신 마을을 헷갈리게 만드는 외지인(주정뱅이·은둔자·성자·집사 중 2명)이 게임에 들어갑니다.',
    playTip:
      '게임 시작 순간 이미 역할을 다 해낸 셈입니다! 낮에 대신 처형당해 임프에게 가는 의심을 돌리더라도 팀에 큰 손해가 없습니다.',
    firstNightOrder: null,
    otherNightOrder: null,
    firstNightAction: 'none',
    otherNightAction: 'none',
    isActivePreference: false,
  },
  imp: {
    id: 'imp',
    nameKo: '임프',
    nameEn: 'Imp',
    category: 'demon',
    team: 'evil',
    timingLabel: '둘째 밤~ 1명 살해',
    abilitySummary: '둘째 밤부터 매일 밤 1명을 죽입니다. 자결하면 살아있는 하수인이 임프가 됩니다.',
    abilityDetail:
      '둘째 밤부터 1명을 골라 살해합니다. 밤에 자기 자신을 찍어 자결하면(수도승 보호를 안 받았을 때) 살아있는 하수인 1명이 새 임프로 승계되며 그날 밤 추가 살해는 없습니다.',
    playTip:
      '첫날 밤 받은 "거짓 신분용 선한 직업 3개" 중 하나로 정체를 속이세요. 내가 의심받아 몰릴 때 밤에 자결해 믿음직한 하수인에게 악마 자리를 넘기는 전략도 가능합니다!',
    firstNightOrder: null,
    otherNightOrder: 4,
    firstNightAction: 'none',
    otherNightAction: 'pick_one_any',
    actionInstruction: '살해할 플레이어 1명을 선택하세요 (본인 선택 시 살아있는 하수인이 새 임프가 됨).',
    isActivePreference: true,
  },
};

export const ROLE_LIST: RoleDefinition[] = Object.values(ROLES);

export function getRolesByCategory(category: RoleCategory): RoleDefinition[] {
  return ROLE_LIST.filter((r) => r.category === category);
}

export function getRoleNightGuide(role: RoleDefinition): string {
  switch (role.id) {
    case 'washerwoman':
    case 'librarian':
    case 'investigator':
    case 'chef':
      return '첫날 밤: 1단계 비밀 메모 선택 후 2단계에 자동 단서 확인 / 둘째 밤~: 메모 후 평온한 밤 확인';
    case 'empath':
      return '매 밤: 1단계 비밀 메모 선택 후 2단계에 살아있는 양옆 이웃 중 악한 사람 수 자동 확인';
    case 'fortune_teller':
      return '매 밤: 1단계에 2명 선택 → 2단계에 둘 중 악마(또는 고정 함정 선한 사람 1명) 포함 여부 답 1개(예/아니오) 확인';
    case 'undertaker':
      return '첫날 밤: 비밀 메모 선택 / 둘째 밤~: 오늘 낮 처형자가 있을 때 2단계에 진짜 직업 자동 확인';
    case 'monk':
      return '첫날 밤: 비밀 메모 선택 / 둘째 밤~: 1단계에 본인 제외 지켜줄 친구 1명 직접 선택';
    case 'ravenkeeper':
      return '첫날 밤: 비밀 메모 선택 / 둘째 밤~: 1단계에 사망 시 확인할 1명 사전 지정 → 그날 밤 죽으면 정체 확인';
    case 'butler':
      return '매 밤(생존 시): 1단계에 내일 주인 1명 직접 선택 (사망하면 제한 해제)';
    case 'poisoner':
      return '매 밤: 1단계에 중독시킬 1명 직접 선택 → 그날 밤과 내일 낮 동안 능력 고장 내기';
    case 'spy':
      return '매 밤(죽은 뒤에도): 1단계 비밀 메모 선택 후 2단계에 "스파이 전체 역할표" 버튼으로 전원 직업 열람';
    case 'imp':
      return '첫날 밤: 메모 후 2단계에 하수인·거짓 신분 3개 확인 / 둘째 밤~: 1단계에 살해할 1명 직접 선택';
    case 'drunk':
      return '비밀 위장 상태: 화면에는 가짜 마을주민 조작법대로 보이지만 실제로는 거짓 단서를 받음';
    default:
      return '밤에는 비밀 메모 선택(또는 바로 넘기기) 후 평온한 밤 확인 — 고유 능력은 낮/자동 조건에서 발동';
  }
}

export const CATEGORY_LABEL_KO: Record<RoleCategory, string> = {
  townsfolk: '마을주민',
  outsider: '외지인',
  minion: '하수인',
  demon: '악마',
};

/**
 * 10인 기준 능동 능력 중심 추천 조합 (마을주민 7 / 외지인 0 / 하수인 2 / 악마 1)
 */
export const TEN_PLAYER_ACTIVE_PRESET: RoleId[] = [
  'washerwoman',
  'investigator',
  'empath',
  'fortune_teller',
  'undertaker',
  'monk',
  'slayer',
  'poisoner',
  'spy',
  'imp',
];

/**
 * 10인 기준 입문 표준 균형 조합 (처녀·까마귀지기·시장·진홍빛 여인 포함)
 */
export const TEN_PLAYER_CLASSIC_PRESET: RoleId[] = [
  'washerwoman',
  'chef',
  'empath',
  'fortune_teller',
  'undertaker',
  'ravenkeeper',
  'virgin',
  'poisoner',
  'scarlet_woman',
  'imp',
];

/**
 * 10인 남작 혼란 조합 (남작 포함 시 마을주민 5 / 외지인 2 / 하수인 2 / 악마 1)
 */
export const TEN_PLAYER_BARON_PRESET: RoleId[] = [
  'librarian',
  'empath',
  'fortune_teller',
  'monk',
  'slayer',
  'drunk',
  'recluse',
  'poisoner',
  'baron',
  'imp',
];
