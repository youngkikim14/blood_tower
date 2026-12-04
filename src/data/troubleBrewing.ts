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
    timingLabel: '첫날 밤 정보',
    abilitySummary: '첫날 밤, 플레이어 2명 중 1명이 특정 마을주민임을 알게 됩니다.',
    abilityDetail:
      '첫날 밤에만 깨어나 마을주민 직업 이름 1개와 플레이어 2명을 확인합니다. 두 명 중 정확히 한 명이 그 마을주민입니다(중독/취함 시 거짓 정보).',
    playTip:
      '첫날 얻은 두 사람과 밀담해 누가 그 직업인지 확인하면 둘 다 선한 편일 가능성이 높아집니다. 단, 주정뱅이는 세탁부에게 마을주민으로 잡히지 않습니다.',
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
    timingLabel: '첫날 밤 정보',
    abilitySummary: '첫날 밤, 플레이어 2명 중 1명이 특정 외지인임을(또는 없음을) 알게 됩니다.',
    abilityDetail:
      '첫날 밤에만 깨어나 외지인 직업 이름 1개와 플레이어 2명을 확인합니다. 외지인이 게임에 없다면 "외지인 없음"을 봅니다. 주정뱅이도 외지인으로 잡힙니다.',
    playTip:
      '10인 게임에서 "외지인 없음"을 봤다면 남작이 없는 판일 가능성이 큽니다. 반대로 주정뱅이 정보를 봤다면 두 사람 중 1명이 가짜 정보를 받고 있으니 빨리 알려주세요.',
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
    timingLabel: '첫날 밤 정보',
    abilitySummary: '첫날 밤, 플레이어 2명 중 1명이 특정 하수인임을 알게 됩니다.',
    abilityDetail:
      '첫날 밤에만 깨어나 하수인 직업 이름 1개와 플레이어 2명을 확인합니다. 두 명 중 한 명이 그 하수인입니다(은둔자가 오인될 수 있음).',
    playTip:
      '두 사람 중 한 명이 하수인이라는 강력한 단서입니다. 특히 본 하수인이 "남작"이라면 외지인이 2명 추가되었다는 뜻이므로 마을 전체 추리에 큰 힌트가 됩니다.',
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
    timingLabel: '첫날 밤 정보',
    abilitySummary: '첫날 밤, 이웃해 앉은 악한 플레이어 쌍이 몇 쌍인지 알게 됩니다.',
    abilityDetail:
      '첫날 밤에만 원형 좌석 기준으로 서로 바로 옆에 앉아있는 악한 플레이어 쌍의 개수를 확인합니다. 악 3명이 나란히 앉으면 2쌍입니다.',
    playTip:
      '0쌍이면 악팀이 서로 떨어져 앉았다는 뜻이고, 1쌍 이상이면 누군가 바로 옆 사람과 한패입니다. 첫날 밤 정보가 끝나면 다른 역할로 위장하지 말고 공유 시점을 잡으세요.',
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
    timingLabel: '매 밤 정보',
    abilitySummary: '매일 밤, 살아있는 양옆 이웃 중 악한 플레이어가 몇 명인지 압니다.',
    abilityDetail:
      '죽은 플레이어는 건너뛰고 가장 가까운 살아있는 왼쪽·오른쪽 이웃 중 악한 플레이어 수(0~2)를 매일 밤 확인합니다.',
    playTip:
      '양옆 사람이 처형되거나 죽으면 그 다음 살아있는 사람으로 대상이 바뀝니다! 숫자가 0에서 1로 바뀌었다면 새로 인접한 사람이 악팀일 확률이 매우 높습니다.',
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
    timingLabel: '매 밤 2인 선택',
    abilitySummary: '매일 밤, 2명을 선택해 그중 악마가 있는지 확인합니다. (선인 1명 오인)',
    abilityDetail:
      '매일 밤 2명(본인 포함 가능)을 지목하면 그중 악마가 있는지 예/아니오로 봅니다. 단, 선한 플레이어 중 고정 지정된 1명(레드 헤링)도 악마로 반응합니다.',
    playTip:
      '"아니오"가 나오면 두 명 모두 악마가 아니라는 귀중한 증거입니다! "예"가 나왔다면 두 명 중 1명과 다른 사람을 섞어 다시 점쳐 악마인지 가짜 반응(레드 헤링)인지 구분하세요.',
    firstNightOrder: 10,
    otherNightOrder: 7,
    firstNightAction: 'pick_two_any',
    otherNightAction: 'pick_two_any',
    actionInstruction: '점술을 볼 플레이어 2명을 선택하세요.',
    isActivePreference: true,
  },
  undertaker: {
    id: 'undertaker',
    nameKo: '장의사',
    nameEn: 'Undertaker',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '둘째 밤~ 정보',
    abilitySummary: '오늘 낮에 처형으로 죽은 플레이어가 있다면 그 실제 역할을 압니다.',
    abilityDetail:
      '둘째 밤부터 낮 투표(또는 처녀 능력)로 처형된 플레이어의 실제 캐릭터를 확인합니다. 주정뱅이는 주정뱅이로 보입니다.',
    playTip:
      '처형당한 사람이 말하던 직업과 다른 직업이 나왔다면 거짓말쟁이(악팀)였거나 당신이 중독/주정뱅이 상태입니다. 살아남아 정보를 모으는 게 중요합니다.',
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
    timingLabel: '둘째 밤~ 1인 보호',
    abilitySummary: '둘째 밤부터 자신을 제외한 1명을 악마의 살해로부터 보호합니다.',
    abilityDetail:
      '둘째 밤부터 매일 밤 본인을 제외한 플레이어 1명을 선택하면 그날 밤 악마의 공격으로부터 안전해집니다(독은 막지 못함).',
    playTip:
      '공감인·점쟁이·장의사처럼 악마가 노릴 만한 핵심 정보직을 몰래 지켜 밤 사망자 0명을 만들어 보세요. 내가 수도승임을 너무 일찍 밝히면 악마가 나부터 죽이려 합니다.',
    firstNightOrder: null,
    otherNightOrder: 2,
    firstNightAction: 'none',
    otherNightAction: 'pick_one_other',
    actionInstruction: '오늘 밤 악마로부터 보호할 플레이어 1명을 선택하세요 (본인 제외).',
    isActivePreference: true,
  },
  ravenkeeper: {
    id: 'ravenkeeper',
    nameKo: '까마귀지기',
    nameEn: 'Ravenkeeper',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '사망한 밤 발동',
    abilitySummary: '밤에 살해당하면 깨어나 플레이어 1명의 실제 역할을 확인합니다.',
    abilityDetail:
      '메타 추리 방지를 위해 둘째 밤부터 사망 시 정체를 확인할 대상 1명을 미리 지정하며, 실제로 그날 밤 사망하면 즉시 해당 플레이어의 역할을 봅니다.',
    playTip:
      '악마가 나를 밤에 죽이도록 유도하기 위해 중요한 정보직(점쟁이·공감인 등)인 척 연기를 해보는 것도 좋은 전략입니다. 가장 의심되는 1명을 미리 찍어두세요.',
    firstNightOrder: null,
    otherNightOrder: 5,
    firstNightAction: 'none',
    otherNightAction: 'preselect_ravenkeeper',
    actionInstruction: '만약 오늘 밤 살해당한다면 역할을 확인할 1명을 미리 지정하세요.',
    isActivePreference: true,
  },
  virgin: {
    id: 'virgin',
    nameKo: '처녀',
    nameEn: 'Virgin',
    category: 'townsfolk',
    team: 'good',
    timingLabel: '낮 피지목 발동',
    abilitySummary: '처음 지목당했을 때, 지목자가 마을주민이면 지목자가 즉시 처형됩니다.',
    abilityDetail:
      '게임 중 첫 피지목 시 지목자가 마을주민(또는 마을주민으로 등록된 스파이)이라면 투표 없이 지목자가 즉시 처형되고 그날 낮이 끝납니다.',
    playTip:
      '첫날 믿을 만한 마을주민(예: 첫날 밤 정보를 이미 쓴 세탁부·요리사)에게 나를 지목해 달라고 하거나, 나 자신을 직접 지목해 선한 팀임을 확실히 증명할 수 있습니다.',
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
    abilitySummary: '게임 중 1회, 낮에 공개적으로 1명을 지목해 악마라면 즉시 처치합니다.',
    abilityDetail:
      '낮 동안 언제든 1회 공개 선언으로 대상을 쏠 수 있습니다. 대상이 실제 악마라면 즉시 사망합니다(모든 플레이어가 블러프로 선언 버튼 사용 가능).',
    playTip:
      '초반에 아무나 쏘지 말고, 유력한 악마 후보가 모였을 때 쏘세요. 설령 빗나가더라도 살아있는 다른 처단자가 없다면 마을 사람들이 당신을 믿는 근거가 되기도 합니다.',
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
    timingLabel: '상시 패시브',
    abilitySummary: '밤에 악마의 능력으로 죽지 않습니다.',
    abilityDetail:
      '중독 상태가 아닌 한, 임프가 밤에 군인을 지목하더라도 살해가 실패하고 밤 사망자가 발생하지 않습니다.',
    playTip:
      '일부러 중요한 정보직인 척 블러프해서 악마가 밤에 나에게 공격을 낭비하게 만드세요! 단, 독살범에게 중독되면 죽을 수 있으니 주의하세요.',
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
    timingLabel: '상시/종반 승리 조건',
    abilitySummary: '생존자 3명이고 낮 처형이 없으면 선 팀 승리. 밤 공격이 튕길 수 있습니다.',
    abilityDetail:
      '생존자가 정확히 3명인 날 처형 없이(동률 포함) 밤으로 넘어가면 선 팀이 승리합니다. 밤에 악마에게 공격당하면 다른 플레이어가 대신 죽을 수 있습니다.',
    playTip:
      '최종 3인이 남았을 때 처형 투표를 하지 않고(또는 동률을 만들어) 밤으로 넘어가면 즉시 승리합니다! 마지막 날까지 살아남아 신뢰를 얻는 것이 핵심입니다.',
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
    abilitySummary: '매일 밤 주인 1명을 고르며, 다음 날 주인이 투표할 때만 투표할 수 있습니다.',
    abilityDetail:
      '살아있는 동안 매일 밤 본인을 제외한 주인 1명을 지정합니다. 다음 낮 투표에서 주인이 찬성할 때만 찬성할 수 있으며, 사망 시 제약이 사라집니다.',
    playTip:
      '가장 믿을 만한 선한 사람을 주인으로 고르세요. 설령 처형되어 죽더라도 죽은 뒤에는 주인 제약이 없어져 유령 투표 1회를 자유롭게 쓸 수 있습니다.',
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
    timingLabel: '비밀 위장 상태',
    abilitySummary: '자신이 마을주민이라고 믿지만 실제로는 외지인이며 능력이 작동하지 않습니다.',
    abilityDetail:
      '플레이어 화면에는 덱에 없는 마을주민 역할로 표시되지만, 실제로는 주정뱅이여서 얻는 정보는 거짓이며 처녀/처단자/군인/시장 등 능력도 발동하지 않습니다.',
    playTip:
      '내 정보가 다른 사람들의 추리와 계속 어긋나거나, 처녀/처단자 능력이 발동하지 않았다면 "혹시 내가 주정뱅이인가?" 의심하고 마을과 상의해 보세요.',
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
    timingLabel: '상시/사망 후 오인정',
    abilitySummary: '선한 팀이지만 악한 팀·하수인·악마로 잘못 감지될 수 있습니다(사망 후 포함).',
    abilityDetail:
      '조사관, 요리사, 공감인, 점쟁이, 장의사, 처단자 등의 판정 시 사망 여부와 무관하게 악팀/하수인/악마로 오인될 수 있습니다.',
    playTip:
      '공감인이나 점쟁이, 조사관의 추리를 혼란스럽게 만들 수 있으므로, 적절한 시점에 내가 은둔자임을 밝혀 선 팀의 오해를 풀어주는 것이 좋습니다.',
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
    timingLabel: '낮 처형 시 패배',
    abilitySummary: '낮에 처형되어 사망하면 선한 팀이 즉시 패배합니다.',
    abilityDetail:
      '중독 상태가 아닌 성자가 낮 투표로 처형되면 악한 팀이 즉시 승리합니다(밤 사망이나 처단자 사격은 해당되지 않음).',
    playTip:
      '절대 처형 후보에 오르지 않도록 조심하세요! 단, 악마가 성자를 사칭해 처형을 피하려는 경우가 많으므로 사서·조사관 등의 확인과 함께 신중히 어필해야 합니다.',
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
    timingLabel: '매 밤 1인 중독',
    abilitySummary: '매일 밤 1명을 선택해 오늘 밤과 내일 낮 동안 중독시킵니다.',
    abilityDetail:
      '중독된 플레이어는 능력이 무효화되거나 거짓 정보를 받습니다. 독살범이 사망하면 기존 독은 즉시 풀립니다.',
    playTip:
      '첫날 밤에는 점쟁이·공감인·요리사 등 정보직을 맞히고, 중반 이후에는 처단자·처녀·시장·군인 같은 위협적인 역할을 중독시켜 무력화하세요.',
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
    timingLabel: '매 밤 마도서 열람',
    abilitySummary: '매일 밤 전체 역할표(마도서)를 봅니다. 선한 팀·마을주민·외지인으로 오인될 수 있습니다.',
    abilityDetail:
      '사망 후에도 매일 밤 모든 플레이어의 실제 직업, 주정뱅이 여부, 중독, 수도승 보호 상태를 열람합니다. 정보직이나 처녀 판정 시 선한 팀/마을주민으로 잘못 감지될 수 있습니다.',
    playTip:
      '게임에 없는 선한 역할이나 주정뱅이가 믿고 있는 역할 정보를 독살범·임프와 은밀히 공유해 완벽한 알리바이를 짜세요. 죽은 뒤에도 마도서를 계속 볼 수 있습니다.',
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
    timingLabel: '악마 사망 시 승계',
    abilitySummary: '생존자가 5명 이상일 때 악마가 죽으면 새로운 임프가 됩니다.',
    abilityDetail:
      '악마 사망 직전 기준 생존자가 5명 이상이고 중독 상태가 아니라면, 즉시 새로운 임프로 승계되어 공지 없이 게임을 이어갑니다.',
    playTip:
      '악마의 든든한 보험입니다! 낮에 의심받지 않도록 조용히 신뢰를 쌓아두어야, 나중에 임프가 처형되거나 처단자에게 맞아도 끝까지 살아남아 역전할 수 있습니다.',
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
    timingLabel: '게임 셋업 변형',
    abilitySummary: '게임 셋업 시 외지인이 2명 추가됩니다(마을주민 -2, 외지인 +2).',
    abilityDetail:
      '남작이 포함되면 외지인이 2명 늘어나므로, 10인 게임에서도 주정뱅이·은둔자·성자·집사 중 2명이 투입됩니다.',
    playTip:
      '당신이 살아있는 것만으로도 선 팀 정보직 2명이 줄고 방해꾼 외지인 2명이 들어옵니다! 낮에 처형당해 죽어도 이미 역할 구성을 망가뜨렸기 때문에 악팀에 큰 이득입니다.',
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
    timingLabel: '둘째 밤~ 1인 살해',
    abilitySummary: '둘째 밤부터 매일 밤 1명을 죽입니다. 자결 시 하수인이 임프가 됩니다.',
    abilityDetail:
      '둘째 밤부터 1명을 살해합니다. 자기 자신을 지목해 자결하면(보호받지 않았을 때) 살아있는 하수인 1명이 새 임프로 승계되며 그날 밤 추가 살해는 없습니다.',
    playTip:
      '첫날 밤 받은 블러프 3개 중 하나로 정체를 위장하세요. 내가 처형당할 위기가 오면 밤에 자기 자신을 찍어(스타패스) 신뢰받는 하수인에게 악마 자리를 넘기는 고도의 전략이 가능합니다!',
    firstNightOrder: null,
    otherNightOrder: 4,
    firstNightAction: 'none',
    otherNightAction: 'pick_one_any',
    actionInstruction: '살해할 플레이어 1명을 선택하세요 (자결 시 살아있는 하수인에게 승계).',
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
      return '첫날 밤: 1단계 직감 메모 후 2단계에 자동 단서 수신 / 둘째 밤~: 직감 메모 후 평온한 밤 확인';
    case 'empath':
      return '매 밤: 1단계 직감 메모 제출 → 2단계에 살아있는 양옆 이웃 중 악인 수 자동 수신';
    case 'fortune_teller':
      return '매 밤: 1단계에 2명 선택 → 2단계에 악마(또는 레드 헤링) 포함 여부(예/아니오) 수신';
    case 'undertaker':
      return '첫날 밤: 직감 메모 / 둘째 밤~: 오늘 낮 처형자가 있을 때 2단계에 실제 역할 자동 수신';
    case 'monk':
      return '첫날 밤: 직감 메모 / 둘째 밤~: 1단계에 본인 제외 보호 대상 1명 선택';
    case 'ravenkeeper':
      return '첫날 밤: 직감 메모 / 둘째 밤~: 1단계에 사망 시 확인할 1명 사전 지정 → 그날 밤 사망 시 2단계에 정체 수신';
    case 'butler':
      return '매 밤(생존 시): 1단계에 내일 주인 1명 선택 (사망 후 제약 해제)';
    case 'poisoner':
      return '매 밤: 1단계에 중독시킬 1명 선택 → 그날 밤과 내일 낮 동안 능력 교란';
    case 'spy':
      return '매 밤(사망 후 포함): 1단계 직감 메모 → 2단계에 "스파이 전용 마도서 열람" 버튼으로 전체 역할 열람';
    case 'imp':
      return '첫날 밤: 직감 메모 후 2단계에 하수인·블러프 3개 확인 / 둘째 밤~: 1단계에 살해 대상 1명 선택';
    case 'drunk':
      return '위장 상태: 본인이 배정받은 가짜 마을주민의 밤 조작법대로 보이지만 실제로는 오정보 수신';
    default:
      return '밤에는 직감 메모(또는 넘기기) 후 평온한 밤 확인 — 고유 능력은 낮/상시/특수 조건에서 자동 발동';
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
