import { ROLES, getRolesByCategory } from '@data/troubleBrewing';
import type {
  GameLogEntry,
  GrimoirePlayer,
  GrimoireState,
  NightInfoCard,
  RoleId,
  Team,
} from '@domain/types';
import {
  buildFalsePairInfo,
  getApparentRoleForInspect,
  isPlayerHealthy,
  pickDifferentCount,
  pickPlausibleFalseRole,
  registersAsDemon,
  registersAsEvil,
  registersAsMinion,
  registersAsOutsider,
  registersAsTownsfolk,
} from '@engine/misinfo';
import { pickOne, shuffleWithRng } from '@engine/setup';

export function clearPoisonIfPoisonerDead(players: GrimoirePlayer[]): void {
  const livingPoisoner = players.some((p) => p.trueRole === 'poisoner' && p.alive);
  if (!livingPoisoner) {
    for (const p of players) {
      p.poisoned = false;
    }
  }
}

export function tryPromoteScarletWoman(
  players: GrimoirePlayer[],
  aliveCountBeforeDeath: number,
): GrimoirePlayer | null {
  if (aliveCountBeforeDeath < 5) return null;
  const sw = players.find(
    (p) => p.trueRole === 'scarlet_woman' && p.alive && isPlayerHealthy(p),
  );
  if (!sw) return null;
  sw.trueRole = 'imp';
  sw.perceivedRole = 'imp';
  sw.team = 'evil';
  return sw;
}

function clonePlayers(players: readonly GrimoirePlayer[]): GrimoirePlayer[] {
  return players.map((p) => ({ ...p }));
}

function formatRoleName(roleId: RoleId): string {
  const def = ROLES[roleId];
  return `${def.nameKo}(${def.nameEn})`;
}

function getLivingNeighbor(
  ordered: readonly GrimoirePlayer[],
  startIdx: number,
  step: -1 | 1,
): GrimoirePlayer | null {
  const n = ordered.length;
  for (let offset = 1; offset < n; offset++) {
    const idx = (startIdx + offset * step + n) % n;
    const candidate = ordered[idx]!;
    if (candidate.alive) return candidate;
  }
  return null;
}

export function checkVictoryAfterDeaths(
  players: readonly GrimoirePlayer[],
): { winner: Team; winReason: string } | null {
  const livingDemon = players.some(
    (p) => p.alive && ROLES[p.trueRole].category === 'demon',
  );
  if (!livingDemon) {
    return {
      winner: 'good',
      winReason: '악마가 사망하고 승계할 수 있는 악인이 없어 선한 팀이 승리했습니다!',
    };
  }
  const aliveCount = players.filter((p) => p.alive).length;
  if (aliveCount <= 2) {
    return {
      winner: 'evil',
      winReason: '생존자가 2명 이하가 되어 악한 팀이 승리했습니다!',
    };
  }
  return null;
}

export function resolveNightPhase(
  state: GrimoireState,
  rng: () => number = Math.random,
): GrimoireState {
  const players = clonePlayers(state.players).sort((a, b) => a.seatIndex - b.seatIndex);
  const byId = new Map<string, GrimoirePlayer>(players.map((p) => [p.id, p]));
  const isFirstNight = state.dayNumber === 1;
  const results: Record<string, NightInfoCard[]> = {};
  for (const p of players) {
    results[p.id] = [];
    p.poisoned = false;
    p.protectedByMonk = false;
    p.nominatedToday = false;
    p.wasNominatedToday = false;
  }

  const storytellerLogs: GameLogEntry[] = [...state.logs];
  const killedIds: string[] = [];
  let promotedNewImpId: string | null = null;

  // 0. 첫날 밤: 악팀 상견례 & 악마 블러프 (7인 이상 표준 규칙)
  if (isFirstNight) {
    if (players.length >= 7) {
      const demon = players.find((p) => ROLES[p.trueRole].category === 'demon');
      const minions = players.filter((p) => ROLES[p.trueRole].category === 'minion');
      const minionNames = minions.map((m) => m.name).join(', ');
      const bluffNames = state.demonBluffs.map(formatRoleName).join(', ');

      if (demon) {
        results[demon.id]!.push({
          title: '악마 상견례 및 거짓 신분',
          headline: minions.length > 0 ? `하수인: ${minionNames}` : '하수인 없음',
          detail:
            state.demonBluffs.length > 0
              ? `정체를 숨길 거짓 신분용 선한 직업 3개: ${bluffNames}`
              : '사용할 거짓 신분 직업이 없습니다.',
          referencedPlayerIds: minions.map((m) => m.id),
          referencedRoles: state.demonBluffs,
          isEvilAlert: true,
        });
      }
      for (const minion of minions) {
        results[minion.id]!.push({
          title: '하수인 상견례',
          headline: demon ? `당신의 악마: ${demon.name}` : '악마 없음',
          detail:
            minions.length > 1
              ? `동료 하수인: ${minions
                  .filter((m) => m.id !== minion.id)
                  .map((m) => m.name)
                  .join(', ')}`
              : '당신이 유일한 하수인입니다.',
          referencedPlayerIds: demon ? [demon.id] : [],
          isEvilAlert: true,
        });
      }
    } else {
      for (const p of players.filter((pl) => pl.team === 'evil')) {
        results[p.id]!.push({
          title: '소규모 인원 규칙 (5~6인)',
          headline: '악팀 상호 비공개',
          detail: '7인 미만 게임에서는 악마와 하수인이 첫날 밤 서로를 알 수 없습니다.',
          isEvilAlert: true,
        });
      }
    }
  }

  // 1. 독살범 (Poisoner)
  const poisoner = players.find((p) => p.trueRole === 'poisoner' && p.alive);
  if (poisoner) {
    const sub = state.pendingNightActions[poisoner.id];
    const targetId = sub?.targetIds[0];
    const target = targetId ? byId.get(targetId) : undefined;
    if (target) {
      target.poisoned = true;
      storytellerLogs.push({
        id: `n${state.dayNumber}-poison-${storytellerLogs.length}-${Date.now()}`,
        day: state.dayNumber,
        phase: 'night',
        publicMessage: `${state.dayNumber}일차 밤이 지나갔습니다.`,
        storytellerDetail: `독살범(${poisoner.name})이 ${target.name}을(를) 중독시켰습니다.`,
      });
    }
  }

  // 2. 집사 (Butler) 주인 갱신
  for (const p of players) {
    if (p.trueRole === 'butler') {
      if (!p.alive) {
        p.butlerMasterId = null;
      } else {
        const sub = state.pendingNightActions[p.id];
        const targetId = sub?.targetIds[0];
        if (targetId && targetId !== p.id && byId.has(targetId)) {
          p.butlerMasterId = targetId;
        }
      }
    }
  }

  // 3. 둘째 밤 이후: 수도승 보호 & 임프 살해
  if (!isFirstNight) {
    const monk = players.find((p) => p.trueRole === 'monk' && p.alive);
    if (monk && isPlayerHealthy(monk)) {
      const targetId = state.pendingNightActions[monk.id]?.targetIds[0];
      const target = targetId ? byId.get(targetId) : undefined;
      if (target && target.id !== monk.id) {
        target.protectedByMonk = true;
      }
    }

    // 까마귀지기 사전 지목 저장
    for (const p of players) {
      if (p.perceivedRole === 'ravenkeeper' && p.alive) {
        const rkTarget = state.pendingNightActions[p.id]?.targetIds[0];
        if (rkTarget && rkTarget !== p.id && byId.has(rkTarget)) {
          p.preselectedRavenkeeperTargetId = rkTarget;
        }
      }
    }

    const imp = players.find((p) => p.trueRole === 'imp' && p.alive);
    if (imp && isPlayerHealthy(imp)) {
      const targetId = state.pendingNightActions[imp.id]?.targetIds[0];
      const target = targetId ? byId.get(targetId) : undefined;
      if (target) {
        if (target.id === imp.id) {
          // 스타패스 (임프 자결)
          if (!imp.protectedByMonk) {
            imp.alive = false;
            killedIds.push(imp.id);
            const livingMinions = players.filter(
              (p) => p.alive && ROLES[p.trueRole].category === 'minion',
            );
            if (livingMinions.length > 0) {
              const sw = livingMinions.find(
                (m) => m.trueRole === 'scarlet_woman' && isPlayerHealthy(m),
              );
              const successor = sw ?? pickOne(livingMinions, rng);
              successor.trueRole = 'imp';
              successor.perceivedRole = 'imp';
              successor.team = 'evil';
              promotedNewImpId = successor.id;
            }
          }
        } else if (target.alive) {
          const aliveBeforeKill = players.filter((p) => p.alive).length;
          let victim: GrimoirePlayer | null = target;

          if (target.protectedByMonk) {
            victim = null;
          } else if (target.trueRole === 'soldier' && isPlayerHealthy(target)) {
            victim = null;
          } else if (target.trueRole === 'mayor' && isPlayerHealthy(target)) {
            // 시장 밤 공격 튕기기 (80% 확률)
            if (rng() < 0.8) {
              const hasHealthySw = players.some(
                (p) =>
                  p.alive &&
                  p.trueRole === 'scarlet_woman' &&
                  isPlayerHealthy(p),
              );
              const allowDemonBounce = aliveBeforeKill >= 5 && hasHealthySw;
              const bounceCandidates = players.filter(
                (p) =>
                  p.alive &&
                  p.id !== target.id &&
                  (allowDemonBounce || ROLES[p.trueRole].category !== 'demon'),
              );
              if (bounceCandidates.length > 0) {
                const redirected = pickOne(bounceCandidates, rng);
                if (
                  redirected.protectedByMonk ||
                  (redirected.trueRole === 'soldier' && isPlayerHealthy(redirected))
                ) {
                  victim = null;
                } else {
                  victim = redirected;
                }
              }
            }
          }

          if (victim && victim.alive) {
            victim.alive = false;
            killedIds.push(victim.id);
            if (victim.id === imp.id) {
              const sw = tryPromoteScarletWoman(players, aliveBeforeKill);
              if (sw) {
                promotedNewImpId = sw.id;
              }
            }
          }
        }
      }
    }
  }

  // 독살범이 밤중에 사망했으면 이후 밤 순서를 위해 즉시 독 해제
  clearPoisonIfPoisonerDead(players);

  // 밤중에 집사가 사망했으면 주인 제약 즉시 해제
  for (const p of players) {
    if (p.trueRole === 'butler' && !p.alive) {
      p.butlerMasterId = null;
    }
  }

  // 새 임프 승계 알림 (스타패스 또는 진홍빛 여인)
  if (promotedNewImpId) {
    results[promotedNewImpId]!.push({
      title: '악마 승계',
      headline: '당신이 새로운 임프입니다!',
      detail:
        '기존 악마가 사라져 당신이 새로운 임프(악마)가 되었습니다. 다음 밤부터 살해를 실행합니다.',
      isEvilAlert: true,
    });
  }

  // 4. 까마귀지기 (오늘 밤 사망 시 사전 지정 대상 확인; 주정뱅이 가짜 까마귀지기도 속이기 위해 출력)
  if (!isFirstNight) {
    for (const rk of players) {
      if (rk.perceivedRole === 'ravenkeeper' && killedIds.includes(rk.id)) {
        const targetId =
          state.pendingNightActions[rk.id]?.targetIds[0] ??
          rk.preselectedRavenkeeperTargetId;
        const fallbackPool = players.filter((p) => p.id !== rk.id);
        const target =
          (targetId ? byId.get(targetId) : undefined) ??
          (fallbackPool.length > 0 ? pickOne(fallbackPool, rng) : rk);

        const healthy = isPlayerHealthy(rk);
        const seenRole = healthy
          ? getApparentRoleForInspect(target, rng)
          : pickPlausibleFalseRole(target.trueRole, rng);

        results[rk.id]!.push({
          title: '까마귀지기의 최후 시선',
          headline: `${target.name} 님은 [${formatRoleName(seenRole)}]입니다.`,
          detail: '오늘 밤 살해당하면서 미리 지목해 둔 플레이어의 정체를 확인했습니다.',
          referencedPlayerIds: [target.id],
          referencedRoles: [seenRole],
        });
      }
    }
  }

  // 5. 정보직 결과 생성 (perceivedRole 기준 호출 + isPlayerHealthy 기준 진위 분기)
  for (let idx = 0; idx < players.length; idx++) {
    const observer = players[idx]!;
    if (!observer.alive) continue;
    const healthy = isPlayerHealthy(observer);

    if (isFirstNight && observer.perceivedRole === 'washerwoman') {
      let candidates = players.filter(
        (p) => p.id !== observer.id && registersAsTownsfolk(p, rng),
      );
      if (healthy && candidates.length === 0) {
        candidates = players.filter(
          (p) =>
            p.id !== observer.id && ROLES[p.trueRole].category === 'townsfolk',
        );
      }
      if (healthy && candidates.length === 0) {
        results[observer.id]!.push({
          title: '세탁부의 정보',
          headline: '본인 외에 다른 마을주민이 없습니다 (0명).',
          detail: '현재 마을에 본인을 제외한 다른 마을주민이 배치되지 않았습니다.',
        });
      } else {
        let pair = null;
        if (healthy && candidates.length > 0) {
          const actual = pickOne(candidates, rng);
          const others = players.filter(
            (p) => p.id !== observer.id && p.id !== actual.id,
          );
          if (others.length > 0) {
            const decoy = pickOne(others, rng);
            const spyTownsfolkPool = getRolesByCategory('townsfolk')
              .map((r) => r.id)
              .filter((id) => id !== observer.perceivedRole && id !== decoy.trueRole);
            const shownRole =
              actual.trueRole === 'spy'
                ? pickOne(
                    spyTownsfolkPool.length > 0
                      ? spyTownsfolkPool
                      : getRolesByCategory('townsfolk').map((r) => r.id),
                    rng,
                  )
                : actual.trueRole;
            const orderedPair = shuffleWithRng([actual, decoy], rng);
            pair = {
              playerA: orderedPair[0]!,
              playerB: orderedPair[1]!,
              role: shownRole,
            };
          }
        }
        if (!pair) {
          pair = buildFalsePairInfo(observer, players, 'townsfolk', rng);
        }
        if (pair) {
          results[observer.id]!.push({
            title: '세탁부의 정보',
            headline: `${pair.playerA.name} 또는 ${pair.playerB.name} 중 1명이 [${formatRoleName(pair.role)}]입니다.`,
            detail:
              '두 사람 중 1명만 진짜 그 마을주민이며, 나머지 1명은 섞여 나온 다른 사람입니다.',
            referencedPlayerIds: [pair.playerA.id, pair.playerB.id],
            referencedRoles: [pair.role],
          });
        }
      }
    }

    if (isFirstNight && observer.perceivedRole === 'librarian') {
      const candidates = players.filter(
        (p) => p.id !== observer.id && registersAsOutsider(p, rng),
      );
      if (healthy) {
        if (candidates.length === 0) {
          results[observer.id]!.push({
            title: '사서의 정보',
            headline: '이 게임에는 외지인이 없습니다 (0명).',
            detail: '현재 마을에 외지인이 배치되지 않았습니다.',
          });
        } else {
          const actual = pickOne(candidates, rng);
          const others = players.filter(
            (p) => p.id !== observer.id && p.id !== actual.id,
          );
          const decoy = pickOne(others, rng);
          const spyOutsiderPool = getRolesByCategory('outsider')
            .map((r) => r.id)
            .filter((id) => id !== decoy.trueRole);
          const shownRole =
            actual.trueRole === 'spy'
              ? pickOne(
                  spyOutsiderPool.length > 0
                    ? spyOutsiderPool
                    : getRolesByCategory('outsider').map((r) => r.id),
                  rng,
                )
              : actual.trueRole;
          const orderedPair = shuffleWithRng([actual, decoy], rng);
          results[observer.id]!.push({
            title: '사서의 정보',
            headline: `${orderedPair[0]!.name} 또는 ${orderedPair[1]!.name} 중 1명이 [${formatRoleName(shownRole)}]입니다.`,
            detail:
              '두 사람 중 1명이 해당 외지인이고, 나머지 1명은 섞여 나온 다른 사람입니다.',
            referencedPlayerIds: [orderedPair[0]!.id, orderedPair[1]!.id],
            referencedRoles: [shownRole],
          });
        }
      } else {
        if (candidates.length > 0 && rng() < 0.35) {
          results[observer.id]!.push({
            title: '사서의 정보',
            headline: '이 게임에는 외지인이 없습니다 (0명).',
            detail: '현재 마을에 외지인이 배치되지 않았습니다.',
          });
        } else {
          const pair = buildFalsePairInfo(observer, players, 'outsider', rng);
          if (pair) {
            results[observer.id]!.push({
              title: '사서의 정보',
              headline: `${pair.playerA.name} 또는 ${pair.playerB.name} 중 1명이 [${formatRoleName(pair.role)}]입니다.`,
              detail:
                '두 사람 중 1명이 해당 외지인이고, 나머지 1명은 섞여 나온 다른 사람입니다.',
              referencedPlayerIds: [pair.playerA.id, pair.playerB.id],
              referencedRoles: [pair.role],
            });
          }
        }
      }
    }

    if (isFirstNight && observer.perceivedRole === 'investigator') {
      let candidates = players.filter(
        (p) => p.id !== observer.id && registersAsMinion(p, rng),
      );
      if (healthy && candidates.length === 0) {
        candidates = players.filter(
          (p) => p.id !== observer.id && ROLES[p.trueRole].category === 'minion',
        );
      }
      let pair = null;
      if (healthy && candidates.length > 0) {
        const actual = pickOne(candidates, rng);
        const others = players.filter(
          (p) => p.id !== observer.id && p.id !== actual.id,
        );
        const decoy = pickOne(others, rng);
        const recluseMinionPool = getRolesByCategory('minion')
          .map((r) => r.id)
          .filter((id) => id !== decoy.trueRole);
        const shownRole =
          actual.trueRole === 'recluse'
            ? pickOne(
                recluseMinionPool.length > 0
                  ? recluseMinionPool
                  : getRolesByCategory('minion').map((r) => r.id),
                rng,
              )
            : actual.trueRole;
        const orderedPair = shuffleWithRng([actual, decoy], rng);
        pair = {
          playerA: orderedPair[0]!,
          playerB: orderedPair[1]!,
          role: shownRole,
        };
      }
      if (!pair) {
        pair = buildFalsePairInfo(observer, players, 'minion', rng);
      }
      if (pair) {
        results[observer.id]!.push({
          title: '조사관의 정보',
          headline: `${pair.playerA.name} 또는 ${pair.playerB.name} 중 1명이 [${formatRoleName(pair.role)}]입니다.`,
          detail: '두 플레이어 중 한 명이 이 하수인 역할을 맡고 있습니다.',
          referencedPlayerIds: [pair.playerA.id, pair.playerB.id],
          referencedRoles: [pair.role],
        });
      }
    }

    if (isFirstNight && observer.perceivedRole === 'chef') {
      const evilFlags = players.map((p) => registersAsEvil(p, rng));
      let actualPairs = 0;
      for (let i = 0; i < players.length; i++) {
        const next = (i + 1) % players.length;
        if (evilFlags[i] && evilFlags[next]) {
          actualPairs++;
        }
      }
      const totalEvil = players.filter((p) => p.team === 'evil').length;
      const shownPairs = healthy
        ? actualPairs
        : pickDifferentCount(actualPairs, Math.max(1, totalEvil - 1), rng);
      results[observer.id]!.push({
        title: '요리사의 정보',
        headline: `서로 이웃한 악인 쌍: ${shownPairs}쌍`,
        detail: '원형 좌석 기준으로 바로 옆에 앉아 있는 악한 플레이어 쌍의 수입니다.',
      });
    }

    if (observer.perceivedRole === 'empath') {
      const left = getLivingNeighbor(players, idx, -1);
      const right = getLivingNeighbor(players, idx, 1);
      let actualEvil = 0;
      if (left && registersAsEvil(left, rng)) actualEvil++;
      if (right && right.id !== left?.id && registersAsEvil(right, rng)) {
        actualEvil++;
      }
      const shown = healthy ? actualEvil : pickDifferentCount(actualEvil, 2, rng);
      const neighborNames =
        left && right && left.id !== right.id
          ? `${left.name}, ${right.name}`
          : left
            ? left.name
            : '없음';
      results[observer.id]!.push({
        title: '공감인의 직감',
        headline: `살아있는 양옆 이웃 중 악한 플레이어: ${shown}명`,
        detail: `현재 살아있는 인접 이웃(${neighborNames}) 기준입니다.`,
        referencedPlayerIds: [left?.id, right?.id].filter(
          (id): id is string => Boolean(id),
        ),
      });
    }

    if (observer.perceivedRole === 'fortune_teller') {
      const sub = state.pendingNightActions[observer.id];
      const chosenIds = sub?.targetIds ?? [];
      const chosen = chosenIds
        .map((id) => byId.get(id))
        .filter((p): p is GrimoirePlayer => Boolean(p));
      const actualHit = chosen.some(
        (t) => t.isRedHerring || registersAsDemon(t, rng),
      );
      let shownHit: boolean;
      if (healthy) {
        shownHit = actualHit;
      } else if (observer.trueRole === 'drunk') {
        // 주정뱅이 점쟁이: 매번 반전하면 금방 들통나므로 현실적인 오정보 비율 적용
        shownHit = actualHit ? rng() < 0.2 : rng() < 0.35;
      } else {
        // 독살범 1회 중독: 해당 밤 점술 결과를 반전시켜 방해
        shownHit = !actualHit;
      }
      const targetNames =
        chosen.length > 0 ? chosen.map((c) => c.name).join(' · ') : '지정 안 됨';
      results[observer.id]!.push({
        title: '점쟁이의 점술 결과',
        headline: shownHit
          ? '예 — 지목한 2명 안에 악마(또는 고정 함정 1명)의 기운이 감지됩니다.'
          : '아니오 — 지목한 2명 모두 악마가 아닙니다.',
        detail: `점술 대상: ${targetNames} (하수인은 반응하지 않으며, 게임 끝까지 고정된 선한 함정 1명이 포함되어도 예가 뜰 수 있습니다)`,
        referencedPlayerIds: chosen.map((c) => c.id),
      });
    }

    if (!isFirstNight && observer.perceivedRole === 'undertaker') {
      if (state.executedTodayPlayerId) {
        const executed = byId.get(state.executedTodayPlayerId);
        if (executed) {
          const seenRole = healthy
            ? getApparentRoleForInspect(executed, rng)
            : pickPlausibleFalseRole(executed.trueRole, rng);
          results[observer.id]!.push({
            title: '장의사의 시신 확인',
            headline: `오늘 처형된 ${executed.name} 님은 [${formatRoleName(seenRole)}]였습니다.`,
            detail: '낮 처형으로 사망한 플레이어의 실제 역할입니다.',
            referencedPlayerIds: [executed.id],
            referencedRoles: [seenRole],
          });
        }
      }
    }
  }

  // 6. 스파이 (사망 후에도 매 밤 전체 역할표 열람 가능)
  for (const spy of players) {
    if (spy.trueRole === 'spy') {
      results[spy.id]!.push({
        title: '스파이 전체 역할표',
        headline: !spy.poisoned
          ? '마을 전체의 최신 역할표가 열렸습니다.'
          : '중독 상태로 인해 전체 역할표를 볼 수 없습니다.',
        detail: !spy.poisoned
          ? '아래 "스파이 전체 역할표 열람" 버튼으로 모든 친구의 실제 직업·중독·보호 상태를 확인하세요.'
          : '오늘 밤 독살범 등의 영향으로 시야가 차단되었습니다.',
        isEvilAlert: true,
      });
    }
  }

  // 의미 있는 밤 정보·알림 카드는 플레이어별 영구 기록(nightHistory)에 누적
  const nextNightHistory: GrimoireState['nightHistory'] = {
    ...(state.nightHistory ?? {}),
  };
  for (const p of players) {
    const meaningfulCards = results[p.id] ?? [];
    if (meaningfulCards.length > 0) {
      const prevRounds = nextNightHistory[p.id] ?? [];
      nextNightHistory[p.id] = [
        ...prevRounds,
        { nightNumber: state.dayNumber, cards: [...meaningfulCards] },
      ];
    }
  }

  // 비정보직 또는 알림 없는 플레이어에게 기본 밤 확인 카드 제공 (메타 누설 차단)
  for (const p of players) {
    if (results[p.id]!.length === 0) {
      results[p.id]!.push({
        title: `${state.dayNumber}일차 밤 기록`,
        headline: p.alive
          ? '평온한 밤이 지나갔습니다.'
          : '유령 상태로 밤을 지켜보았습니다.',
        detail: '확인 버튼을 눌러 아침으로 이동하세요.',
      });
    }
  }

  const killedNames = killedIds
    .map((id) => byId.get(id)?.name)
    .filter((n): n is string => Boolean(n));

  const morningAnnouncement = isFirstNight
    ? '첫날 아침이 밝았습니다. 자유롭게 밀담과 토론을 나누세요.'
    : killedNames.length === 0
      ? '어젯밤 아무도 사망하지 않았습니다.'
      : `어젯밤 ${killedNames.join(', ')} 님이 사망한 채 발견되었습니다.`;

  storytellerLogs.push({
    id: `night-${state.dayNumber}-summary-${storytellerLogs.length}`,
    day: state.dayNumber,
    phase: 'night',
    publicMessage: morningAnnouncement,
    storytellerDetail:
      killedNames.length > 0
        ? `밤 사망자: ${killedNames.join(', ')}`
        : '밤 사망자 없음',
  });

  const victory = isFirstNight ? null : checkVictoryAfterDeaths(players);

  // 모든 사망자는 즉시 확인 완료로 간주해 대기 병목 방지 (단, 살아있는 전원 확인 시 낮 전환; 스파이는 죽어도 결과 화면 접근 가능)
  return {
    ...state,
    phase: victory ? 'game_over' : 'night_result',
    players,
    killedLastNightIds: killedIds,
    executedTodayPlayerId: null,
    pendingNightResults: results,
    nightHistory: nextNightHistory,
    nightConfirmedIds: [],
    onTheBlock: null,
    activeNomination: null,
    winner: victory?.winner ?? null,
    winReason: victory?.winReason ?? null,
    announcements: victory ? [morningAnnouncement, victory.winReason] : [morningAnnouncement],
    logs: storytellerLogs,
    updatedAt: Date.now(),
  };
}
