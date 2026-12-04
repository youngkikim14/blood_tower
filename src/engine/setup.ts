import {
  PLAYER_COUNT_DISTRIBUTION,
  ROLES,
  TEN_PLAYER_ACTIVE_PRESET,
  TEN_PLAYER_BARON_PRESET,
  TEN_PLAYER_CLASSIC_PRESET,
  getRolesByCategory,
} from '@data/troubleBrewing';
import type { GrimoirePlayer, RoleId, RoomSettings } from '@domain/types';

export interface LobbyParticipant {
  id: string;
  name: string;
  pin: string;
  seatIndex: number;
  connected: boolean;
}

export function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function pickOne<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.floor(rng() * items.length);
  return items[idx]!;
}

export interface DeckValidationResult {
  valid: boolean;
  reason?: string;
}

export function validateCustomDeck(
  playerCount: number,
  customRoles: readonly RoleId[],
): DeckValidationResult {
  const base = PLAYER_COUNT_DISTRIBUTION[playerCount];
  if (!base) {
    return { valid: false, reason: '인원은 5명에서 15명 사이여야 합니다.' };
  }
  if (customRoles.length !== playerCount) {
    return {
      valid: false,
      reason: `선택된 역할 수(${customRoles.length})가 참가자 수(${playerCount})와 다릅니다.`,
    };
  }
  const unique = new Set(customRoles);
  if (unique.size !== customRoles.length) {
    return { valid: false, reason: '중복된 역할이 포함되어 있습니다.' };
  }

  let townsfolk = 0;
  let outsiders = 0;
  let minions = 0;
  let demons = 0;
  for (const roleId of customRoles) {
    const cat = ROLES[roleId].category;
    if (cat === 'townsfolk') townsfolk++;
    else if (cat === 'outsider') outsiders++;
    else if (cat === 'minion') minions++;
    else demons++;
  }

  const hasBaron = customRoles.includes('baron');
  const expectedOutsiders = hasBaron ? Math.min(4, base.outsiders + 2) : base.outsiders;
  const expectedTownsfolk = playerCount - base.demons - base.minions - expectedOutsiders;

  if (demons !== base.demons) {
    return { valid: false, reason: '악마(임프)는 정확히 1명이어야 합니다.' };
  }
  if (minions !== base.minions) {
    return {
      valid: false,
      reason: `${playerCount}인 기준 하수인은 ${base.minions}명이어야 합니다.`,
    };
  }
  if (outsiders !== expectedOutsiders) {
    return {
      valid: false,
      reason: hasBaron
        ? `남작 포함 ${playerCount}인 기준 외지인은 ${expectedOutsiders}명이어야 합니다.`
        : `${playerCount}인 기준 외지인은 ${expectedOutsiders}명이어야 합니다.`,
    };
  }
  if (townsfolk !== expectedTownsfolk) {
    return {
      valid: false,
      reason: `${playerCount}인 기준 마을주민은 ${expectedTownsfolk}명이어야 합니다.`,
    };
  }
  return { valid: true };
}

function buildRolePoolByDistribution(
  playerCount: number,
  preferActive: boolean,
  includeBaron: boolean,
  rng: () => number,
): RoleId[] {
  const base = PLAYER_COUNT_DISTRIBUTION[playerCount];
  if (!base) {
    throw new Error(`Unsupported player count: ${playerCount}`);
  }

  const allMinions = getRolesByCategory('minion').map((r) => r.id);
  let chosenMinions: RoleId[];

  if (includeBaron) {
    const others = shuffleWithRng(
      allMinions.filter((id) => id !== 'baron'),
      rng,
    );
    chosenMinions = ['baron', ...others.slice(0, base.minions - 1)];
  } else if (preferActive) {
    const activeMinions = shuffleWithRng(
      allMinions.filter((id) => ROLES[id].isActivePreference),
      rng,
    );
    const passiveMinions = shuffleWithRng(
      allMinions.filter((id) => !ROLES[id].isActivePreference),
      rng,
    );
    chosenMinions = [...activeMinions, ...passiveMinions].slice(0, base.minions);
  } else {
    chosenMinions = shuffleWithRng(allMinions, rng).slice(0, base.minions);
  }

  const hasBaron = chosenMinions.includes('baron');
  const outsiderCount = hasBaron ? Math.min(4, base.outsiders + 2) : base.outsiders;
  const townsfolkCount = playerCount - base.demons - base.minions - outsiderCount;

  const allOutsiders = getRolesByCategory('outsider').map((r) => r.id);
  const chosenOutsiders = preferActive
    ? [
        ...shuffleWithRng(
          allOutsiders.filter((id) => ROLES[id].isActivePreference),
          rng,
        ),
        ...shuffleWithRng(
          allOutsiders.filter((id) => !ROLES[id].isActivePreference),
          rng,
        ),
      ].slice(0, outsiderCount)
    : shuffleWithRng(allOutsiders, rng).slice(0, outsiderCount);

  const allTownsfolk = getRolesByCategory('townsfolk')
    .map((r) => r.id)
    // 5~6인 남작 판처럼 마을주민이 단 1명뿐이고 스파이도 없으면 세탁부가 0명 대상이 되므로 자동 배정에서 제외
    .filter((id) => !(townsfolkCount === 1 && !chosenMinions.includes('spy') && id === 'washerwoman'));
  const chosenTownsfolk = preferActive
    ? [
        ...shuffleWithRng(
          allTownsfolk.filter((id) => ROLES[id].isActivePreference),
          rng,
        ),
        ...shuffleWithRng(
          allTownsfolk.filter((id) => !ROLES[id].isActivePreference),
          rng,
        ),
      ].slice(0, townsfolkCount)
    : shuffleWithRng(allTownsfolk, rng).slice(0, townsfolkCount);

  return [...chosenTownsfolk, ...chosenOutsiders, ...chosenMinions, 'imp'];
}

export function selectRolePool(
  playerCount: number,
  settings: RoomSettings,
  rng: () => number = Math.random,
): RoleId[] {
  if (settings.presetId === 'custom') {
    const validation = validateCustomDeck(playerCount, settings.customRoles);
    if (!validation.valid) {
      throw new Error(validation.reason ?? '커스텀 덱 구성이 올바르지 않습니다.');
    }
    return [...settings.customRoles];
  }

  if (playerCount === 10) {
    if (settings.presetId === 'active_balanced') return [...TEN_PLAYER_ACTIVE_PRESET];
    if (settings.presetId === 'classic_intro') return [...TEN_PLAYER_CLASSIC_PRESET];
    if (settings.presetId === 'baron_chaos') return [...TEN_PLAYER_BARON_PRESET];
  }

  if (settings.presetId === 'baron_chaos') {
    return buildRolePoolByDistribution(playerCount, false, true, rng);
  }
  if (settings.presetId === 'active_balanced') {
    return buildRolePoolByDistribution(playerCount, true, false, rng);
  }
  if (settings.presetId === 'classic_intro') {
    return buildRolePoolByDistribution(playerCount, false, false, rng);
  }
  return buildRolePoolByDistribution(playerCount, false, false, rng);
}

export interface SetupResult {
  players: GrimoirePlayer[];
  demonBluffs: RoleId[];
}

export function setupGamePlayers(
  participants: readonly LobbyParticipant[],
  settings: RoomSettings,
  rng: () => number = Math.random,
): SetupResult {
  const ordered = [...participants].sort((a, b) => a.seatIndex - b.seatIndex);
  const rolePool = shuffleWithRng(selectRolePool(ordered.length, settings, rng), rng);

  const usedTownsfolk = new Set<RoleId>(
    rolePool.filter((id) => ROLES[id].category === 'townsfolk'),
  );
  const unusedTownsfolk = shuffleWithRng(
    getRolesByCategory('townsfolk')
      .map((r) => r.id)
      .filter((id) => !usedTownsfolk.has(id)),
    rng,
  );

  let fakeTownsfolkCursor = 0;

  const players: GrimoirePlayer[] = ordered.map((p, index) => {
    const trueRole = rolePool[index]!;
    let perceivedRole: RoleId = trueRole;

    if (trueRole === 'drunk') {
      const candidate = unusedTownsfolk[fakeTownsfolkCursor];
      fakeTownsfolkCursor++;
      if (!candidate) {
        throw new Error('주정뱅이에게 배정할 여분 마을주민 역할이 부족합니다.');
      }
      perceivedRole = candidate;
    }

    return {
      id: p.id,
      name: p.name,
      pin: p.pin,
      seatIndex: index,
      connected: p.connected,
      trueRole,
      perceivedRole,
      team: ROLES[trueRole].team,
      alive: true,
      ghostVoteUsed: false,
      poisoned: false,
      protectedByMonk: false,
      isRedHerring: false,
      virginUsed: false,
      slayerUsed: false,
      butlerMasterId: null,
      preselectedRavenkeeperTargetId: null,
      nominatedToday: false,
      wasNominatedToday: false,
    };
  });

  // 점쟁이가 존재하면 선한 플레이어 중 1명을 Red Herring으로 고정 지정 (본인 제외 우선)
  const fortuneTeller = players.find((p) => p.trueRole === 'fortune_teller');
  if (fortuneTeller) {
    const goodCandidates = players.filter(
      (p) => p.team === 'good' && p.id !== fortuneTeller.id,
    );
    const fallbackGood = players.filter((p) => p.team === 'good');
    const pool = goodCandidates.length > 0 ? goodCandidates : fallbackGood;
    if (pool.length > 0) {
      const redHerring = pickOne(pool, rng);
      redHerring.isRedHerring = true;
    }
  }

  // 7인 이상 표준 규칙: 악마에게 게임에 없는 선한 역할 3개(블러프) 제공
  // 주정뱅이가 믿고 있는 가짜 마을주민(perceivedRole)도 제외해야 충돌하지 않음
  let demonBluffs: RoleId[] = [];
  if (players.length >= 7) {
    const blockedRoles = new Set<RoleId>();
    for (const p of players) {
      blockedRoles.add(p.trueRole);
      blockedRoles.add(p.perceivedRole);
    }
    const availableGoodBluffs = shuffleWithRng(
      [...getRolesByCategory('townsfolk'), ...getRolesByCategory('outsider')]
        .map((r) => r.id)
        .filter((id) => !blockedRoles.has(id)),
      rng,
    );
    demonBluffs = availableGoodBluffs.slice(0, 3);
  }

  return { players, demonBluffs };
}
