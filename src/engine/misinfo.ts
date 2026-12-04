import { ROLES, getRolesByCategory } from '@data/troubleBrewing';
import type { GrimoirePlayer, RoleId } from '@domain/types';
import { pickOne, shuffleWithRng } from '@engine/setup';

export function isPlayerHealthy(player: GrimoirePlayer): boolean {
  return !player.poisoned && player.trueRole !== 'drunk';
}

export function registersAsEvil(player: GrimoirePlayer, rng: () => number): boolean {
  if (player.trueRole === 'recluse' && !player.poisoned) {
    return rng() < 0.45;
  }
  if (player.trueRole === 'spy' && !player.poisoned) {
    return rng() >= 0.45;
  }
  return player.team === 'evil';
}

export function registersAsTownsfolk(player: GrimoirePlayer, rng: () => number): boolean {
  if (player.trueRole === 'spy' && !player.poisoned) {
    return rng() < 0.45;
  }
  return ROLES[player.trueRole].category === 'townsfolk';
}

export function registersAsOutsider(player: GrimoirePlayer, rng: () => number): boolean {
  if (player.trueRole === 'spy' && !player.poisoned) {
    return rng() < 0.35;
  }
  return ROLES[player.trueRole].category === 'outsider';
}

export function registersAsMinion(player: GrimoirePlayer, rng: () => number): boolean {
  if (player.trueRole === 'recluse' && !player.poisoned) {
    return rng() < 0.4;
  }
  if (player.trueRole === 'spy' && !player.poisoned) {
    return rng() >= 0.45;
  }
  return ROLES[player.trueRole].category === 'minion';
}

export function registersAsDemon(
  player: GrimoirePlayer,
  rng: () => number,
  recluseChance = 0.45,
): boolean {
  if (player.trueRole === 'recluse' && !player.poisoned) {
    return rng() < recluseChance;
  }
  return ROLES[player.trueRole].category === 'demon';
}

export function getApparentRoleForInspect(player: GrimoirePlayer, rng: () => number): RoleId {
  if (player.trueRole === 'recluse' && !player.poisoned && rng() < 0.4) {
    const evilRoles: RoleId[] = [
      ...getRolesByCategory('minion').map((r) => r.id),
      'imp',
    ];
    return pickOne(evilRoles, rng);
  }
  if (player.trueRole === 'spy' && !player.poisoned && rng() < 0.4) {
    const goodRoles: RoleId[] = [
      ...getRolesByCategory('townsfolk').map((r) => r.id),
      ...getRolesByCategory('outsider').map((r) => r.id),
    ];
    return pickOne(goodRoles, rng);
  }
  return player.trueRole;
}

export interface PairRoleInfo {
  playerA: GrimoirePlayer;
  playerB: GrimoirePlayer;
  role: RoleId;
}

export function buildFalsePairInfo(
  observer: GrimoirePlayer,
  players: readonly GrimoirePlayer[],
  category: 'townsfolk' | 'outsider' | 'minion',
  rng: () => number,
): PairRoleInfo | null {
  const others = shuffleWithRng(
    players.filter((p) => p.id !== observer.id),
    rng,
  );
  if (others.length < 2) return null;

  const allCategoryRoles = getRolesByCategory(category).map((r) => r.id);
  const filteredRoles = allCategoryRoles.filter((id) => id !== observer.perceivedRole);
  const candidateRoles = shuffleWithRng(
    filteredRoles.length > 0 ? filteredRoles : allCategoryRoles,
    rng,
  );

  for (const role of candidateRoles) {
    const nonMatching = others.filter((p) => p.trueRole !== role);
    if (nonMatching.length >= 2) {
      return {
        playerA: nonMatching[0]!,
        playerB: nonMatching[1]!,
        role,
      };
    }
  }

  return {
    playerA: others[0]!,
    playerB: others[1]!,
    role: candidateRoles[0]!,
  };
}

export function pickPlausibleFalseRole(
  actualRole: RoleId,
  rng: () => number,
): RoleId {
  const candidates = [
    ...getRolesByCategory('townsfolk'),
    ...getRolesByCategory('outsider'),
    ...getRolesByCategory('minion'),
    ...getRolesByCategory('demon'),
  ]
    .map((r) => r.id)
    .filter((id) => id !== actualRole);
  return pickOne(candidates, rng);
}

export function pickDifferentCount(
  actual: number,
  maxAllowed: number,
  rng: () => number,
): number {
  const choices: number[] = [];
  for (let i = 0; i <= maxAllowed; i++) {
    if (i !== actual) choices.push(i);
  }
  if (choices.length === 0) return actual;
  return pickOne(choices, rng);
}
