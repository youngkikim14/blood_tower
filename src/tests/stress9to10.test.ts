import { describe, expect, it } from 'vitest';
import { ROLES, ROLE_LIST } from '@data/troubleBrewing';
import type {
  DeckPresetId,
  GrimoirePlayer,
  GrimoireState,
  PlayerActionEnvelope,
  PrivatePlayerState,
  PublicRoomState,
  RoleId,
} from '@domain/types';
import {
  castSequentialVote,
  resolveEndOfDay,
  resolveSlayerAction,
  startNomination,
} from '@engine/dayResolver';
import {
  applyPlayerAction,
  createInitialGrimoireState,
  projectPrivateStates,
  projectPublicState,
} from '@engine/hostController';
import { resolveNightPhase } from '@engine/nightResolver';
import {
  normalizeActionEnvelope,
  normalizePrivateState,
  normalizePublicState,
  stripUndefinedDeep,
} from '@sync/firebaseSafe';
import { derivePlayerId } from '@sync/identity';
import { InMemoryRoomHub, InMemoryTransport } from '@sync/localTransport';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Firebase Realtime Database 직렬화 시뮬레이터:
 * - 쓰기: undefined 존재 시 예외
 * - 읽기: null, 빈 배열([]), 빈 객체({}) 제거
 */
function simulateRtdb<T>(raw: T): unknown {
  const cleanedForWrite = stripUndefinedDeep(raw);

  function assertNoUndefined(val: unknown, path = 'root'): void {
    if (val === undefined) {
      throw new Error(`RTDB write error: undefined at ${path}`);
    }
    if (val === null || typeof val !== 'object') return;
    if (Array.isArray(val)) {
      val.forEach((v, idx) => assertNoUndefined(v, `${path}[${idx}]`));
      return;
    }
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      assertNoUndefined(v, `${path}.${k}`);
    }
  }

  function stripEmpty(val: unknown): unknown {
    if (val === null || val === undefined) return undefined;
    if (typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      const arr = val
        .map((item) => stripEmpty(item))
        .filter((item) => item !== undefined);
      return arr.length === 0 ? undefined : arr;
    }
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const next = stripEmpty(v);
      if (next !== undefined) {
        obj[k] = next;
      }
    }
    return Object.keys(obj).length === 0 ? undefined : obj;
  }

  assertNoUndefined(cleanedForWrite);
  return stripEmpty(cleanedForWrite) ?? {};
}

function rtdbPublic(state: GrimoireState): PublicRoomState {
  const raw = simulateRtdb(projectPublicState(state)) as Partial<PublicRoomState>;
  return normalizePublicState(raw);
}

function rtdbPrivates(state: GrimoireState): Record<string, PrivatePlayerState> {
  const projected = projectPrivateStates(state);
  const out: Record<string, PrivatePlayerState> = {};
  for (const [pid, priv] of Object.entries(projected)) {
    const raw = simulateRtdb(priv) as Partial<PrivatePlayerState>;
    out[pid] = normalizePrivateState(raw);
  }
  return out;
}

function rtdbAction(payload: PlayerActionEnvelope['payload']): PlayerActionEnvelope['payload'] {
  const env: PlayerActionEnvelope = {
    actionId: `act_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    payload,
  };
  const roundTripped = normalizeActionEnvelope(
    simulateRtdb(env) as PlayerActionEnvelope,
  );
  return roundTripped.payload;
}

function assertInvariants(
  grimoire: GrimoireState,
  pub: PublicRoomState,
  privs: Record<string, PrivatePlayerState>,
  expectedPlayerCount: number,
  spentGhostVoters: Set<string>,
): void {
  expect(grimoire.players).toHaveLength(expectedPlayerCount);
  expect(pub.players).toHaveLength(expectedPlayerCount);

  // 좌석 인덱스 연속성 검증
  pub.players.forEach((p, idx) => {
    expect(p.seatIndex).toBe(idx);
  });

  // 종료 전 공개 상태에 전체 역할표(revealGrimoire)가 절대 노출되지 않아야 함
  if (grimoire.phase !== 'game_over') {
    expect(pub.revealGrimoire).toBeNull();
  } else {
    expect(pub.revealGrimoire).not.toBeNull();
    expect(pub.revealGrimoire!.players).toHaveLength(expectedPlayerCount);
    expect(pub.winner === 'good' || pub.winner === 'evil').toBe(true);
    expect(pub.winReason).toBeTruthy();
  }

  // 투표 공개 상태에 집사 비밀(pending_butler / butlerMasterId) 누출 금지
  if (pub.activeNomination) {
    expect(pub.activeNomination.butlerMasterId ?? null).toBeNull();
    for (const v of Object.values(pub.activeNomination.votes)) {
      expect(v).not.toBe('pending_butler');
    }
    // 유령표를 이미 쓴 사망자는 votingOrder에 들어가면 안 됨
    for (const voterId of pub.activeNomination.votingOrder) {
      expect(spentGhostVoters.has(voterId)).toBe(false);
    }
  }

  // 블러프는 어떤 플레이어의 trueRole/perceivedRole과도 겹치면 안 됨 (게임 시작 후)
  if (grimoire.phase !== 'lobby' && expectedPlayerCount >= 7) {
    expect(grimoire.demonBluffs).toHaveLength(3);
    const used = new Set<RoleId>();
    for (const p of grimoire.players) {
      used.add(p.trueRole);
      used.add(p.perceivedRole);
    }
    for (const bluff of grimoire.demonBluffs) {
      expect(used.has(bluff)).toBe(false);
      expect(ROLES[bluff].team).toBe('good');
    }
  }

  // 플레이어별 비밀 상태 보안 및 정합성 검증
  const livingDemon = grimoire.players.find(
    (p) => p.alive && ROLES[p.trueRole].category === 'demon',
  );
  for (const p of grimoire.players) {
    const priv = privs[p.id];
    expect(priv).toBeDefined();
    if (!priv) continue;

    // 유령표 소진은 영구적 (게임 도중 되돌아가면 안 됨)
    if (spentGhostVoters.has(p.id)) {
      expect(p.ghostVoteUsed).toBe(true);
    }
    if (p.ghostVoteUsed) {
      spentGhostVoters.add(p.id);
    }

    if (grimoire.phase !== 'lobby') {
      // 주정뱅이는 절대 자신이 drunk라고 알면 안 됨
      if (p.trueRole === 'drunk') {
        expect(priv.perceivedRole).not.toBe('drunk');
        expect(ROLES[priv.perceivedRole].category).toBe('townsfolk');
      }

      // 선한 팀은 evilBrief 절대 미노출
      if (p.team === 'good') {
        expect(priv.evilBrief).toBeNull();
      } else if (expectedPlayerCount >= 7) {
        expect(priv.evilBrief).not.toBeNull();
        if (livingDemon) {
          expect(priv.evilBrief!.demonId).toBe(livingDemon.id);
        }
      }

      // 스파이가 아니면 spyGrimoire 절대 미노출
      if (p.trueRole !== 'spy') {
        expect(priv.spyGrimoire).toBeNull();
      }

      // night_result에서 모든 플레이어에게 최소 1장 카드 존재
      if (grimoire.phase === 'night_result') {
        expect(priv.nightResults.length).toBeGreaterThanOrEqual(1);
      }

      // night_action에서 생존자의 프롬프트 유효성 검증
      if (grimoire.phase === 'night_action') {
        expect(priv.nightPrompt).not.toBeNull();
        if (p.alive && priv.nightPrompt!.mode !== 'none') {
          expect(priv.nightPrompt!.eligibleTargetIds.length).toBeGreaterThan(0);
        }
      }
    }
  }
}

function makePlayer(
  idx: number,
  trueRole: RoleId,
  overrides: Partial<GrimoirePlayer> = {},
): GrimoirePlayer {
  return {
    id: `p${idx + 1}`,
    name: `친구${idx + 1}`,
    pin: '1234',
    seatIndex: idx,
    connected: true,
    trueRole,
    perceivedRole: trueRole,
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
    ...overrides,
  };
}

function runSimulatedGame(
  seed: number,
  playerCount: 9 | 10,
  presetId: DeckPresetId,
  customRoles: RoleId[] = [],
): {
  winner: 'good' | 'evil';
  days: number;
  rolesSeen: RoleId[];
  usedStarpass: boolean;
  usedVirgin: boolean;
  usedSlayerHit: boolean;
  usedSwPromotion: boolean;
} {
  const rng = createSeededRng(seed);
  const roomCode = `S${String(seed % 1000).padStart(3, '0')}`;
  const hostId = derivePlayerId(roomCode, '플레이어1', '1111');
  let grimoire = createInitialGrimoireState(roomCode, hostId, '플레이어1', '1111');

  for (let i = 2; i <= playerCount; i++) {
    const name = `플레이어${i}`;
    const pid = derivePlayerId(roomCode, name, '1111');
    grimoire = applyPlayerAction(
      grimoire,
      rtdbAction({ type: 'join', playerId: pid, name, pin: '1111' }),
      rng,
    );
  }

  grimoire = applyPlayerAction(
    grimoire,
    rtdbAction({
      type: 'update_settings',
      playerId: hostId,
      settings: {
        presetId,
        customRoles,
        discussionSeconds: 600,
        allowSelfNomination: true,
      },
    }),
    rng,
  );

  grimoire = applyPlayerAction(
    grimoire,
    rtdbAction({ type: 'start_game', playerId: hostId }),
    rng,
  );

  const rolesSeen = grimoire.players.map((p) => p.trueRole);
  const spentGhostVoters = new Set<string>();
  let usedStarpass = false;
  let usedVirgin = false;
  let usedSlayerHit = false;
  let usedSwPromotion = false;
  let guardSteps = 0;

  while (grimoire.phase !== 'game_over' && guardSteps < 200) {
    guardSteps++;
    const pub = rtdbPublic(grimoire);
    const privs = rtdbPrivates(grimoire);
    assertInvariants(grimoire, pub, privs, playerCount, spentGhostVoters);

    if (grimoire.phase === 'night_action') {
      const living = grimoire.players.filter((p) => p.alive);
      // 10% 확률로 마지막 1명이 미제출 상태에서 방장 강제 진행 시뮬레이션
      const forceLast = rng() < 0.1 && living.length >= 3;
      const submitList = forceLast ? living.slice(0, living.length - 1) : living;

      for (const p of submitList) {
        const prompt = privs[p.id]!.nightPrompt!;
        const livingEligible = prompt.eligibleTargetIds.filter((id) =>
          grimoire.players.some((pl) => pl.id === id && pl.alive),
        );
        const pool = livingEligible.length > 0 ? livingEligible : prompt.eligibleTargetIds;

        let targetIds: string[] = [];
        if (prompt.mode === 'pick_two_any') {
          const first = pool[Math.floor(rng() * pool.length)]!;
          const rest = prompt.eligibleTargetIds.filter((id) => id !== first);
          const second = rest[Math.floor(rng() * rest.length)]!;
          targetIds = [first, second];
        } else if (prompt.mode === 'pick_one_any') {
          // 임프인 경우 12% 확률로 살아있는 하수인이 있으면 스타패스 시도
          const hasLivingMinion = grimoire.players.some(
            (pl) => pl.alive && ROLES[pl.trueRole].category === 'minion',
          );
          if (p.trueRole === 'imp' && hasLivingMinion && rng() < 0.12) {
            targetIds = [p.id];
            usedStarpass = true;
          } else {
            const nonSelfLiving = pool.filter((id) => id !== p.id);
            const pickPool = nonSelfLiving.length > 0 ? nonSelfLiving : pool;
            targetIds = [pickPool[Math.floor(rng() * pickPool.length)]!];
          }
        } else if (prompt.mode !== 'none') {
          targetIds = [pool[Math.floor(rng() * pool.length)]!];
        } else if (rng() < 0.5 && prompt.eligibleTargetIds.length > 0) {
          targetIds = [prompt.eligibleTargetIds[Math.floor(rng() * prompt.eligibleTargetIds.length)]!];
        }

        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({
            type: 'submit_night_action',
            playerId: p.id,
            targetIds,
            noteOnly: prompt.mode === 'none',
          }),
          rng,
        );
      }

      if (grimoire.phase === 'night_action') {
        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({ type: 'host_force_advance', playerId: hostId }),
          rng,
        );
      }
      continue;
    }

    if (grimoire.phase === 'night_result') {
      const living = grimoire.players.filter((p) => p.alive);
      if (rng() < 0.1) {
        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({ type: 'host_force_advance', playerId: hostId }),
          rng,
        );
      } else {
        for (const p of living) {
          if (grimoire.phase !== 'night_result') break;
          grimoire = applyPlayerAction(
            grimoire,
            rtdbAction({ type: 'confirm_night_result', playerId: p.id }),
            rng,
          );
        }
      }
      continue;
    }

    if (grimoire.phase === 'day_discuss') {
      // 가끔 처단자(또는 블러프) 공개 선언
      const slayerCandidates = grimoire.players.filter(
        (p) => p.alive && !p.slayerUsed,
      );
      const realSlayer = slayerCandidates.find((p) => p.trueRole === 'slayer');
      const actor =
        realSlayer && rng() < 0.45
          ? realSlayer
          : rng() < 0.08 && slayerCandidates.length > 0
            ? slayerCandidates[Math.floor(rng() * slayerCandidates.length)]
            : undefined;

      if (actor) {
        const targets = grimoire.players.filter((p) => p.alive && p.id !== actor.id);
        if (targets.length > 0) {
          const target = targets[Math.floor(rng() * targets.length)]!;
          const beforeAlive = grimoire.players.filter((p) => p.alive).length;
          const prevImpId = grimoire.players.find(
            (p) => p.alive && p.trueRole === 'imp',
          )?.id;
          grimoire = applyPlayerAction(
            grimoire,
            rtdbAction({
              type: 'use_slayer',
              playerId: actor.id,
              targetId: target.id,
            }),
            rng,
          );
          if (grimoire.players.filter((p) => p.alive).length < beforeAlive) {
            usedSlayerHit = true;
            const afterImpId = grimoire.players.find(
              (p) => p.alive && p.trueRole === 'imp',
            )?.id;
            if (afterImpId && afterImpId !== prevImpId) {
              usedSwPromotion = true;
            }
          }
          if (grimoire.phase === 'game_over') break;
        }
      }

      grimoire = applyPlayerAction(
        grimoire,
        rtdbAction({ type: 'start_nomination_phase', playerId: hostId }),
        rng,
      );
      continue;
    }

    if (grimoire.phase === 'day_nomination') {
      // 하루에 1~2회 지목 시도 (생존자 3명 + 시장 생존이면 무처형도 30% 시도)
      const livingCount = grimoire.players.filter((p) => p.alive).length;
      const numNoms =
        livingCount === 3 && rng() < 0.3 ? 0 : rng() < 0.65 ? 1 : 2;

      for (let k = 0; k < numNoms; k++) {
        if (grimoire.phase !== 'day_nomination') break;
        const nominators = grimoire.players.filter(
          (p) => p.alive && !p.nominatedToday,
        );
        const nominees = grimoire.players.filter((p) => !p.wasNominatedToday);
        if (nominators.length === 0 || nominees.length === 0) break;

        const nominator = nominators[Math.floor(rng() * nominators.length)]!;
        // 주로 살아있는 대상을 지목하되 가끔 사망자 지목도 테스트
        const livingNominees = nominees.filter((p) => p.alive);
        const nomPool =
          livingNominees.length > 0 && rng() < 0.9 ? livingNominees : nominees;
        const nominee = nomPool[Math.floor(rng() * nomPool.length)]!;

        const dayBefore = grimoire.dayNumber;
        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({
            type: 'nominate',
            playerId: nominator.id,
            nomineeId: nominee.id,
          }),
          rng,
        );

        if (grimoire.phase === 'night_action' && grimoire.dayNumber > dayBefore) {
          usedVirgin = true;
          break;
        }
        if (grimoire.phase === 'game_over') break;

        // 순차 투표 진행
        while (grimoire.phase === 'day_voting' && grimoire.activeNomination) {
          const votePub = rtdbPublic(grimoire);
          expect(votePub.activeNomination!.butlerMasterId ?? null).toBeNull();
          for (const v of Object.values(votePub.activeNomination!.votes)) {
            expect(v).not.toBe('pending_butler');
          }
          if (grimoire.activeNomination.currentVoterIndex === 0) {
            const votePrivs = rtdbPrivates(grimoire);
            assertInvariants(
              grimoire,
              votePub,
              votePrivs,
              playerCount,
              spentGhostVoters,
            );
          }

          const voterId =
            grimoire.activeNomination.votingOrder[
              grimoire.activeNomination.currentVoterIndex
            ]!;
          const voter = grimoire.players.find((p) => p.id === voterId)!;
          // 살아있는 플레이어는 65% 찬성, 유령은 25% 확률로 1회 유령표 사용
          const vote: 'yes' | 'no' = voter.alive
            ? rng() < 0.65
              ? 'yes'
              : 'no'
            : rng() < 0.25
              ? 'yes'
              : 'no';

          grimoire = applyPlayerAction(
            grimoire,
            rtdbAction({
              type: 'cast_vote',
              playerId: voterId,
              vote,
            }),
            rng,
          );
        }
      }

      if (grimoire.phase === 'day_nomination') {
        const prevImpId = grimoire.players.find(
          (p) => p.alive && p.trueRole === 'imp',
        )?.id;
        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({ type: 'end_day', playerId: hostId }),
          rng,
        );
        const afterImpId = grimoire.players.find(
          (p) => p.alive && p.trueRole === 'imp',
        )?.id;
        if (afterImpId && afterImpId !== prevImpId) {
          usedSwPromotion = true;
        }
      }
    }
  }

  expect(grimoire.phase).toBe('game_over');
  const finalPub = rtdbPublic(grimoire);
  const finalPrivs = rtdbPrivates(grimoire);
  assertInvariants(grimoire, finalPub, finalPrivs, playerCount, spentGhostVoters);

  return {
    winner: grimoire.winner!,
    days: grimoire.dayNumber,
    rolesSeen,
    usedStarpass,
    usedVirgin,
    usedSlayerHit,
    usedSwPromotion,
  };
}

describe('9~10인 대규모 스트레스 시뮬레이션 및 엣지케이스 철저 검증', () => {
  it('9인 및 10인 전체 프리셋 + 커스텀 덱 120판 완주 (매 스텝 Firebase RTDB 직렬화 + 보안/규칙 불변식 검증)', () => {
    const presets: DeckPresetId[] = [
      'active_balanced',
      'classic_intro',
      'baron_chaos',
      'random',
    ];

    // 22종 전체 직업을 빠짐없이 강제 포함하는 9인·10인 커스텀 덱 세트
    const customDecks9: RoleId[][] = [
      // 9인 남작 덱 (3T/4O/1M/1D - 외지인 4종 전원 동시 출격)
      [
        'washerwoman',
        'librarian',
        'investigator',
        'butler',
        'drunk',
        'recluse',
        'saint',
        'baron',
        'imp',
      ],
      // 9인 일반 덱 1 (5T/2O/1M/1D)
      [
        'chef',
        'empath',
        'fortune_teller',
        'undertaker',
        'monk',
        'butler',
        'drunk',
        'poisoner',
        'imp',
      ],
      // 9인 일반 덱 2 (5T/2O/1M/1D)
      [
        'ravenkeeper',
        'virgin',
        'slayer',
        'soldier',
        'mayor',
        'recluse',
        'saint',
        'scarlet_woman',
        'imp',
      ],
      // 9인 스파이 덱
      [
        'washerwoman',
        'investigator',
        'empath',
        'fortune_teller',
        'mayor',
        'butler',
        'recluse',
        'spy',
        'imp',
      ],
    ];

    const customDecks10: RoleId[][] = [
      // 10인 일반 덱 (7T/0O/2M/1D)
      [
        'washerwoman',
        'librarian',
        'investigator',
        'chef',
        'empath',
        'virgin',
        'mayor',
        'spy',
        'scarlet_woman',
        'imp',
      ],
      // 10인 남작 덱 (5T/2O/2M/1D)
      [
        'fortune_teller',
        'undertaker',
        'monk',
        'ravenkeeper',
        'slayer',
        'butler',
        'saint',
        'baron',
        'poisoner',
        'imp',
      ],
      // 10인 병사+시장+까마귀지기+처단자
      [
        'soldier',
        'mayor',
        'ravenkeeper',
        'slayer',
        'monk',
        'drunk',
        'recluse',
        'baron',
        'scarlet_woman',
        'imp',
      ],
    ];

    const allRolesObserved = new Set<RoleId>();
    let goodWins = 0;
    let evilWins = 0;
    let starpassCount = 0;
    let virginCount = 0;
    let slayerHitCount = 0;

    // 1) 9인 프리셋 48판 + 10인 프리셋 48판 = 96판
    for (let i = 0; i < 96; i++) {
      const playerCount: 9 | 10 = i % 2 === 0 ? 9 : 10;
      const preset = presets[Math.floor(i / 2) % presets.length]!;
      const res = runSimulatedGame(1000 + i * 17, playerCount, preset);
      res.rolesSeen.forEach((r) => allRolesObserved.add(r));
      if (res.winner === 'good') goodWins++;
      else evilWins++;
      if (res.usedStarpass) starpassCount++;
      if (res.usedVirgin) virginCount++;
      if (res.usedSlayerHit) slayerHitCount++;
    }

    // 2) 커스텀 덱 24판 (총 120판)
    for (let i = 0; i < 24; i++) {
      const isNine = i % 2 === 0;
      const deck = isNine
        ? customDecks9[Math.floor(i / 2) % customDecks9.length]!
        : customDecks10[Math.floor(i / 2) % customDecks10.length]!;
      const res = runSimulatedGame(5000 + i * 31, isNine ? 9 : 10, 'custom', deck);
      res.rolesSeen.forEach((r) => allRolesObserved.add(r));
      if (res.winner === 'good') goodWins++;
      else evilWins++;
      if (res.usedStarpass) starpassCount++;
      if (res.usedVirgin) virginCount++;
      if (res.usedSlayerHit) slayerHitCount++;
    }

    // 22개 전 직업이 빠짐없이 시뮬레이션에 포함되었는지 검증
    expect(allRolesObserved.size).toBe(ROLE_LIST.length);
    expect(goodWins).toBeGreaterThan(0);
    expect(evilWins).toBeGreaterThan(0);
    expect(starpassCount).toBeGreaterThan(0);
    expect(virginCount).toBeGreaterThan(0);
    expect(slayerHitCount).toBeGreaterThan(0);
  }, 30000);

  it('방장 밤 강제 진행(host_force_advance) 시 0번 좌석 임프가 자결하거나 독살범이 자독하지 않는다', () => {
    // 독살범 없이 0번 좌석 임프 + 9번 좌석 스파이만 있을 때도 임프가 자결하면 안 됨!
    const players = [
      makePlayer(0, 'imp'), // Seat 0이 임프!
      makePlayer(1, 'scarlet_woman'),
      makePlayer(2, 'washerwoman'),
      makePlayer(3, 'empath'),
      makePlayer(4, 'chef'),
      makePlayer(5, 'monk'),
      makePlayer(6, 'slayer'),
      makePlayer(7, 'mayor'),
      makePlayer(8, 'soldier'),
      makePlayer(9, 'spy'),
    ];
    const night2: GrimoireState = {
      ...createInitialGrimoireState('FORC', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 2,
      players,
      demonBluffs: ['virgin', 'undertaker', 'librarian'],
    };

    const resolved = applyPlayerAction(
      night2,
      { type: 'host_force_advance', playerId: 'p1' },
      () => 0.9,
    );

    // 임프(p1)가 자기 자신을 찔러 자결하거나 하수인(p2/p10)을 죽이면 안 됨!
    expect(resolved.players.find((p) => p.id === 'p1')!.alive).toBe(true);
    expect(resolved.players.find((p) => p.id === 'p2')!.alive).toBe(true);
    expect(resolved.players.find((p) => p.id === 'p10')!.alive).toBe(true);
    expect(resolved.phase).toBe('night_result');

    // Seat 0이 독살범일 때도 자기 자신을 중독시키면 안 됨!
    const poisonerFirstPlayers = [
      makePlayer(0, 'poisoner'),
      makePlayer(1, 'imp'),
      makePlayer(2, 'empath'),
      makePlayer(3, 'chef'),
      makePlayer(4, 'monk'),
      makePlayer(5, 'slayer'),
      makePlayer(6, 'mayor'),
      makePlayer(7, 'soldier'),
      makePlayer(8, 'virgin'),
    ];
    const night1: GrimoireState = {
      ...createInitialGrimoireState('FOR2', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 1,
      players: poisonerFirstPlayers,
      demonBluffs: ['washerwoman', 'librarian', 'undertaker'],
    };
    const resolved1 = applyPlayerAction(
      night1,
      { type: 'host_force_advance', playerId: 'p1' },
      () => 0.9,
    );
    expect(resolved1.players.find((p) => p.id === 'p1')!.poisoned).toBe(false);
    // 다른 살아있는 선한 플레이어가 중독되어야 함
    expect(
      resolved1.players.some((p) => p.id !== 'p1' && p.team === 'good' && p.poisoned),
    ).toBe(true);
  });

  it('집사가 주인보다 먼저 찬성 투표해도 PublicRoomState에 pending_butler나 butlerMasterId가 노출되지 않으며, 중독된 집사는 제약이 해제된다', () => {
    const players = [
      makePlayer(0, 'chef'),
      makePlayer(1, 'butler', { butlerMasterId: 'p5' }),
      makePlayer(2, 'empath'),
      makePlayer(3, 'monk'),
      makePlayer(4, 'slayer'), // 주인 (p5)
      makePlayer(5, 'virgin'),
      makePlayer(6, 'soldier'),
      makePlayer(7, 'poisoner'),
      makePlayer(8, 'imp'),
    ];
    let state: GrimoireState = {
      ...createInitialGrimoireState('BTLR', 'p1', '친구1', '1234'),
      phase: 'day_nomination',
      dayNumber: 1,
      players,
    };

    // p3가 p1 지목 -> 투표 순서: p2(집사), p3, p4, p5(주인), p6, p7, p8, p9, p1
    state = startNomination(state, 'p3', 'p1', () => 0.9);
    state = castSequentialVote(state, 'p2', 'yes'); // 집사가 주인보다 먼저 찬성

    // 공개 상태에는 집사 정체나 주인이 노출되면 안 됨!
    const pub = rtdbPublic(state);
    expect(pub.activeNomination!.butlerMasterId ?? null).toBeNull();
    expect(pub.activeNomination!.votes.p2).toBe('yes');

    // 주인(p5)이 기권하면 내부 보류표가 'no'로 확정됨
    state = castSequentialVote(state, 'p3', 'no');
    state = castSequentialVote(state, 'p4', 'no');
    state = castSequentialVote(state, 'p5', 'no');
    expect(state.activeNomination!.votes.p2).toBe('no');

    // 중독된 집사는 주인이 기권해도 찬성이 유지됨 (공식 룰)
    const poisonedPlayers = players.map((p) =>
      p.id === 'p2' ? { ...p, poisoned: true } : p,
    );
    let poisonedState: GrimoireState = {
      ...createInitialGrimoireState('BTL2', 'p1', '친구1', '1234'),
      phase: 'day_nomination',
      dayNumber: 1,
      players: poisonedPlayers,
    };
    poisonedState = startNomination(poisonedState, 'p3', 'p1', () => 0.9);
    poisonedState = castSequentialVote(poisonedState, 'p2', 'yes');
    poisonedState = castSequentialVote(poisonedState, 'p3', 'no');
    poisonedState = castSequentialVote(poisonedState, 'p4', 'no');
    poisonedState = castSequentialVote(poisonedState, 'p5', 'no');
    expect(poisonedState.activeNomination!.votes.p2).toBe('yes');
  });

  it('Firebase에서 빈 customRoles 때문에 update_settings.settings가 생략되어도 normalizeActionEnvelope가 크래시하지 않는다', () => {
    const env: PlayerActionEnvelope = {
      actionId: 'a-empty-settings',
      createdAt: 1000,
      payload: {
        type: 'update_settings',
        playerId: 'p1',
        settings: { customRoles: [] },
      },
    };
    const simulated = simulateRtdb(env) as PlayerActionEnvelope;
    const normalized = normalizeActionEnvelope(simulated);
    expect(normalized.payload.type).toBe('update_settings');
    if (normalized.payload.type === 'update_settings') {
      expect(normalized.payload.settings).toBeDefined();
    }
  });

  it('지연된 이전 밤 액션, 중복 지목(점쟁이), 본인 지목(수도승/집사), 잘못된 차례 투표를 안전하게 방어한다', () => {
    const players = [
      makePlayer(0, 'fortune_teller'),
      makePlayer(1, 'monk'),
      makePlayer(2, 'butler'),
      makePlayer(3, 'empath'),
      makePlayer(4, 'chef'),
      makePlayer(5, 'slayer'),
      makePlayer(6, 'mayor'),
      makePlayer(7, 'poisoner'),
      makePlayer(8, 'imp'),
    ];
    const night2: GrimoireState = {
      ...createInitialGrimoireState('SAFE', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 2,
      players,
      demonBluffs: ['washerwoman', 'librarian', 'virgin'],
    };

    // 지연 도착한 1일차 밤 제출은 2일차 밤에 무시되어야 함
    const afterStale = applyPlayerAction(night2, {
      type: 'submit_night_action',
      playerId: 'p1',
      nightNumber: 1,
      targetIds: ['p2', 'p3'],
      noteOnly: false,
    });
    expect(afterStale.pendingNightActions.p1).toBeUndefined();

    // 점쟁이 같은 사람 2번 중복 선택 거부
    expect(() =>
      applyPlayerAction(night2, {
        type: 'submit_night_action',
        playerId: 'p1',
        nightNumber: 2,
        targetIds: ['p2', 'p2'],
        noteOnly: false,
      }),
    ).toThrow();

    // 수도승 본인 지목 거부
    expect(() =>
      applyPlayerAction(night2, {
        type: 'submit_night_action',
        playerId: 'p2',
        nightNumber: 2,
        targetIds: ['p2'],
        noteOnly: false,
      }),
    ).toThrow();

    // 투표 더블탭(이전 voterIndex 재전송)은 예외 없이 무시되어야 함
    const dayVoteStart = startNomination(
      { ...night2, phase: 'day_nomination' },
      'p1',
      'p9',
      () => 0.9,
    );
    const firstVoter = dayVoteStart.activeNomination!.votingOrder[0]!;
    const afterFirstVote = applyPlayerAction(dayVoteStart, {
      type: 'cast_vote',
      playerId: firstVoter,
      vote: 'yes',
      nomineeId: 'p9',
      voterIndex: 0,
    });
    const afterDoubleTap = applyPlayerAction(afterFirstVote, {
      type: 'cast_vote',
      playerId: firstVoter,
      vote: 'yes',
      nomineeId: 'p9',
      voterIndex: 0,
    });
    expect(afterDoubleTap.activeNomination!.currentVoterIndex).toBe(1);

    // 이전 날짜 end_day 재전송 무시
    const afterStaleEnd = applyPlayerAction(
      { ...night2, phase: 'day_nomination', dayNumber: 2 },
      { type: 'end_day', playerId: 'p1', dayNumber: 1 },
    );
    expect(afterStaleEnd.phase).toBe('day_nomination');
    expect(afterStaleEnd.dayNumber).toBe(2);
  });

  it('임프 자결 시 살아있는 하수인이 없으면 즉시 선팀 승리하고, 독살범에게 승계되면 독이 즉시 해제된다', () => {
    // 케이스 1: 하수인이 모두 사망한 상태에서 임프 자결 -> 선팀 승리
    const noMinionPlayers = [
      makePlayer(0, 'imp'),
      makePlayer(1, 'poisoner', { alive: false }),
      makePlayer(2, 'empath'),
      makePlayer(3, 'chef'),
      makePlayer(4, 'monk'),
      makePlayer(5, 'slayer'),
      makePlayer(6, 'mayor'),
      makePlayer(7, 'soldier'),
      makePlayer(8, 'virgin'),
    ];
    const noMinionNight: GrimoireState = {
      ...createInitialGrimoireState('STPN', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 2,
      players: noMinionPlayers,
      pendingNightActions: {
        p1: {
          playerId: 'p1',
          nightNumber: 2,
          targetIds: ['p1'],
          noteOnly: false,
          submittedAt: 1000,
        },
      },
    };
    const goodWin = resolveNightPhase(noMinionNight, () => 0.9);
    expect(goodWin.phase).toBe('game_over');
    expect(goodWin.winner).toBe('good');

    // 케이스 2: 임프 자결로 독살범이 새 임프가 되면 독살범이 걸어둔 독이 즉시 풀려 공감인이 정상 정보를 받음
    const poisonStarpassPlayers = [
      makePlayer(0, 'imp'),
      makePlayer(1, 'poisoner'),
      makePlayer(2, 'empath'),
      makePlayer(3, 'chef'),
      makePlayer(4, 'monk'),
      makePlayer(5, 'slayer'),
      makePlayer(6, 'mayor'),
      makePlayer(7, 'soldier'),
      makePlayer(8, 'virgin'),
    ];
    const poisonStarpassNight: GrimoireState = {
      ...createInitialGrimoireState('STPP', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 2,
      players: poisonStarpassPlayers,
      pendingNightActions: {
        p1: {
          playerId: 'p1',
          nightNumber: 2,
          targetIds: ['p1'], // 임프 자결
          noteOnly: false,
          submittedAt: 1000,
        },
        p2: {
          playerId: 'p2',
          nightNumber: 2,
          targetIds: ['p3'], // 독살범이 공감인 중독 시도
          noteOnly: false,
          submittedAt: 1000,
        },
      },
    };
    const afterStarpass = resolveNightPhase(poisonStarpassNight, () => 0.9);
    expect(afterStarpass.players.find((p) => p.id === 'p2')!.trueRole).toBe('imp');
    expect(afterStarpass.players.find((p) => p.id === 'p3')!.poisoned).toBe(false);
    // 공감인(p3)의 살아있는 양옆은 p2(새 임프=악)와 p4(요리사=선) -> 정확히 1명!
    const empathCard = afterStarpass.pendingNightResults.p3!.find((c) =>
      c.title.includes('공감인'),
    )!;
    expect(empathCard.headline).toContain('1명');
  });

  it('이미 처형 예정 후보가 있을 때 처녀가 발동하면 기존 후보가 초기화되고 지목자 처형 후 다음 밤 장의사가 지목자를 확인한다', () => {
    const players = [
      makePlayer(0, 'virgin'),
      makePlayer(1, 'empath'),
      makePlayer(2, 'undertaker'),
      makePlayer(3, 'chef'),
      makePlayer(4, 'monk'),
      makePlayer(5, 'slayer'),
      makePlayer(6, 'mayor'),
      makePlayer(7, 'poisoner'),
      makePlayer(8, 'imp'),
    ];
    const day1: GrimoireState = {
      ...createInitialGrimoireState('VRGN', 'p1', '친구1', '1234'),
      phase: 'day_nomination',
      dayNumber: 1,
      players,
      onTheBlock: { playerId: 'p8', votes: 6 },
    };
    const afterVirgin = startNomination(day1, 'p2', 'p1', () => 0.9);
    expect(afterVirgin.phase).toBe('night_action');
    expect(afterVirgin.dayNumber).toBe(2);
    expect(afterVirgin.onTheBlock).toBeNull();
    expect(afterVirgin.executedTodayPlayerId).toBe('p2');

    // 2일차 밤 장의사(p3)가 처녀에 의해 처형된 공감인(p2) 확인
    const afterNight2 = resolveNightPhase(afterVirgin, () => 0.9);
    const utCard = afterNight2.pendingNightResults.p3!.find((c) =>
      c.title.includes('장의사'),
    )!;
    expect(utCard.headline).toContain('공감인');
  });

  it('시장 튕기기로 까마귀지기가 밤에 사망해도 까마귀지기 최후 시선이 정상 발동한다', () => {
    const players = [
      makePlayer(0, 'mayor'),
      makePlayer(1, 'ravenkeeper', { preselectedRavenkeeperTargetId: 'p9' }),
      makePlayer(2, 'imp'),
      makePlayer(3, 'chef', { alive: false }),
      makePlayer(4, 'empath', { alive: false }),
      makePlayer(5, 'monk', { alive: false }),
      makePlayer(6, 'slayer', { alive: false }),
      makePlayer(7, 'virgin', { alive: false }),
      makePlayer(8, 'poisoner', { alive: false }),
    ];
    // 생존자: p1(시장), p2(까마귀지기), p3(임프) 3명 -> 시장 튕기기 시 유일한 후보 p2(까마귀지기) 사망
    const night2: GrimoireState = {
      ...createInitialGrimoireState('MVRK', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 2,
      players,
      pendingNightActions: {
        p3: {
          playerId: 'p3',
          nightNumber: 2,
          targetIds: ['p1'], // 임프가 시장 공격
          noteOnly: false,
          submittedAt: 1000,
        },
        p2: {
          playerId: 'p2',
          nightNumber: 2,
          targetIds: ['p9'],
          noteOnly: false,
          submittedAt: 1000,
        },
      },
    };
    const next = resolveNightPhase(night2, () => 0.1);
    expect(next.players.find((p) => p.id === 'p1')!.alive).toBe(true);
    expect(next.players.find((p) => p.id === 'p2')!.alive).toBe(false);
    // 2인 생존이므로 game_over지만 까마귀지기 최후 시선 카드도 기록됨
    const rkHistory = next.nightHistory.p2 ?? [];
    expect(rkHistory.some((r) => r.cards.some((c) => c.title.includes('까마귀지기')))).toBe(
      true,
    );
  });

  it('처형 예정 후보(On the Block)가 낮에 처단자 사격으로 먼저 죽으면 이미 사망한 시신 처형으로는 장의사가 발동하지 않는다', () => {
    const players = [
      makePlayer(0, 'slayer'),
      makePlayer(1, 'imp'),
      makePlayer(2, 'scarlet_woman'),
      makePlayer(3, 'undertaker'),
      makePlayer(4, 'empath'),
      makePlayer(5, 'chef'),
      makePlayer(6, 'monk'),
      makePlayer(7, 'soldier'),
      makePlayer(8, 'mayor'),
    ];
    let state: GrimoireState = {
      ...createInitialGrimoireState('SLUT', 'p1', '친구1', '1234'),
      phase: 'day_nomination',
      dayNumber: 1,
      players,
      onTheBlock: { playerId: 'p2', votes: 6 },
    };

    // 처단자가 이미 처형 예정 후보인 임프(p2)를 사격 -> 진홍빛 여인(p3) 승계
    state = resolveSlayerAction(state, 'p1', 'p2', () => 0.9);
    expect(state.players.find((p) => p.id === 'p2')!.alive).toBe(false);
    expect(state.players.find((p) => p.id === 'p3')!.trueRole).toBe('imp');

    // 낮 마감 시 이미 죽은 p2가 처형 후보 -> executedTodayPlayerId는 null이어야 장의사가 오동작하지 않음
    state = resolveEndOfDay(state);
    expect(state.phase).toBe('night_action');
    expect(state.executedTodayPlayerId).toBeNull();
  });

  it('스파이가 세탁부 단서에 마을주민으로 잡혀도 세탁부 본인 직업이나 섞인 사람의 직업을 중복 출력하지 않는다', () => {
    const players = [
      makePlayer(0, 'washerwoman'),
      makePlayer(1, 'spy'),
      makePlayer(2, 'imp'),
      makePlayer(3, 'poisoner'),
      makePlayer(4, 'butler'),
      makePlayer(5, 'saint'),
      makePlayer(6, 'recluse'),
      makePlayer(7, 'drunk', { perceivedRole: 'empath' }),
      makePlayer(8, 'baron'),
    ];
    // 유일한 마을주민 후보는 스파이(p2)! 여러 시드로 검증
    for (let s = 1; s <= 40; s++) {
      const rng = createSeededRng(s * 97);
      const st: GrimoireState = {
        ...createInitialGrimoireState('SPYW', 'p1', '친구1', '1234'),
        phase: 'night_action',
        dayNumber: 1,
        players,
      };
      const next = resolveNightPhase(st, rng);
      const wwCard = next.pendingNightResults.p1!.find((c) => c.title.includes('세탁부'))!;
      expect(wwCard).toBeDefined();
      expect(wwCard.referencedRoles?.[0]).not.toBe('washerwoman');
    }
  });

  it('동일한 10인 방에서 reset_to_lobby로 3연속 새 판 + 좌석 변경 + 퇴장/재입장을 반복해도 잔여 상태가 남지 않는다', async () => {
    const hub = new InMemoryRoomHub();
    const hostTransport = new InMemoryTransport(hub);
    const roomCode = 'MULT';
    const hostId = derivePlayerId(roomCode, '방장', '1111');
    let state = createInitialGrimoireState(roomCode, hostId, '방장', '1111');

    for (let i = 2; i <= 10; i++) {
      const name = `친구${i}`;
      const pid = derivePlayerId(roomCode, name, '2222');
      state = applyPlayerAction(state, {
        type: 'join',
        playerId: pid,
        name,
        pin: '2222',
      });
    }

    await hostTransport.createRoom(
      roomCode,
      rtdbPublic(state),
      rtdbPrivates(state),
    );

    for (let round = 1; round <= 3; round++) {
      const rng = createSeededRng(round * 777);
      // 좌석 역순 정렬 테스트
      const reversedIds = [...state.players].reverse().map((p) => p.id);
      state = applyPlayerAction(state, {
        type: 'reorder_seats',
        playerId: hostId,
        orderedIds: reversedIds,
      });

      // 게임 시작
      state = applyPlayerAction(state, { type: 'start_game', playerId: hostId }, rng);
      expect(state.dayNumber).toBe(1);
      expect(state.nightHistory).toEqual({});
      expect(state.onTheBlock).toBeNull();
      expect(state.players.every((p) => p.alive && !p.ghostVoteUsed && !p.slayerUsed)).toBe(
        true,
      );

      // 1일차 밤 강제 진행 -> 결과 강제 진행 -> 낮 마감 -> 바로 reset_to_lobby
      state = applyPlayerAction(
        state,
        { type: 'host_force_advance', playerId: hostId },
        rng,
      );
      state = applyPlayerAction(
        state,
        { type: 'host_force_advance', playerId: hostId },
        rng,
      );

      // 도중 재입장 테스트 (같은 이름 + PIN)
      const guest2Id = derivePlayerId(roomCode, '친구2', '2222');
      state = applyPlayerAction(state, {
        type: 'join',
        playerId: guest2Id,
        name: '친구2',
        pin: '2222',
      });
      expect(state.players).toHaveLength(10);

      // 새 판으로 리셋
      state = applyPlayerAction(state, { type: 'reset_to_lobby', playerId: hostId });
      const pub = rtdbPublic(state);
      expect(pub.phase).toBe('lobby');
      expect(pub.dayNumber).toBe(0);
      expect(pub.onTheBlock).toBeNull();
      expect(pub.players).toHaveLength(10);
      expect(pub.players.every((p) => p.alive && !p.ghostVoteUsed)).toBe(true);
    }

    hostTransport.destroy();
  });

  it('10명의 클라이언트가 동시에 입장·밤 행동 제출·밤 결과 확인을 버스트 전송해도 큐 직렬화로 누락 없이 완주한다', async () => {
    const hub = new InMemoryRoomHub();
    const hostTransport = new InMemoryTransport(hub);
    const guestTransports = Array.from({ length: 9 }, () => new InMemoryTransport(hub));

    const roomCode = 'BRST';
    const hostId = derivePlayerId(roomCode, '방장', '1111');
    let hostState = createInitialGrimoireState(roomCode, hostId, '방장', '1111');
    const rng = createSeededRng(20261204);

    let queue: Promise<void> = Promise.resolve();
    const enqueue = (payload: PlayerActionEnvelope['payload'], actionId?: string) => {
      queue = queue.then(async () => {
        try {
          hostState = applyPlayerAction(hostState, payload, rng);
          await hostTransport.publishHostSnapshot(
            roomCode,
            rtdbPublic(hostState),
            rtdbPrivates(hostState),
          );
        } catch {
          // 게스트 무효 요청 무시(실제 useClocktowerRoom과 동일)
        } finally {
          if (actionId) {
            await hostTransport.clearAction(roomCode, actionId);
          }
        }
      });
    };

    const guestPrivates: Record<string, PrivatePlayerState> = {};
    let latestPub: PublicRoomState | null = null;
    hostTransport.subscribePublic(roomCode, (st) => {
      latestPub = st;
    });
    hostTransport.subscribePrivate(roomCode, hostId, (priv) => {
      guestPrivates[hostId] = priv;
    });
    hostTransport.subscribeActions(roomCode, (env) => {
      const normalized = normalizeActionEnvelope(
        simulateRtdb(env) as PlayerActionEnvelope,
      );
      enqueue(normalized.payload, normalized.actionId);
    });

    await hostTransport.createRoom(
      roomCode,
      rtdbPublic(hostState),
      rtdbPrivates(hostState),
    );

    const guestIds = guestTransports.map((t, idx) => {
      const name = `게스트${idx + 2}`;
      const pid = derivePlayerId(roomCode, name, '1234');
      t.subscribePrivate(roomCode, pid, (priv) => {
        guestPrivates[pid] = priv;
      });
      return { pid, name, transport: t };
    });

    // 1) 9명 동시 입장 버스트
    await Promise.all(
      guestIds.map(({ pid, name, transport }, idx) =>
        transport.submitAction(roomCode, {
          actionId: `join_${idx}_${pid}`,
          createdAt: Date.now(),
          payload: { type: 'join', playerId: pid, name, pin: '1234' },
        }),
      ),
    );
    await queue;
    expect(latestPub!.players).toHaveLength(10);

    // 2) 방장 게임 시작
    enqueue({ type: 'start_game', playerId: hostId });
    await queue;
    expect(latestPub!.phase).toBe('night_action');

    // 3) 10명 동시 밤 행동 제출 버스트 (일부 더블탭 포함)
    const allIds = [hostId, ...guestIds.map((g) => g.pid)];
    await Promise.all(
      allIds.flatMap((pid, idx) => {
        const prompt = guestPrivates[pid]!.nightPrompt!;
        const targets =
          prompt.mode === 'pick_two_any'
            ? prompt.eligibleTargetIds.slice(0, 2)
            : prompt.mode !== 'none'
              ? [prompt.eligibleTargetIds[0]!]
              : [];
        const payload: PlayerActionEnvelope['payload'] = {
          type: 'submit_night_action',
          playerId: pid,
          targetIds: targets,
          noteOnly: prompt.mode === 'none',
          nightNumber: 1,
        };
        if (pid === hostId) {
          enqueue(payload);
          enqueue(payload); // 의도적 더블탭
          return [];
        }
        const transport = guestIds[idx - 1]!.transport;
        return [
          transport.submitAction(roomCode, {
            actionId: `n1_${pid}_a`,
            createdAt: Date.now(),
            payload,
          }),
          transport.submitAction(roomCode, {
            actionId: `n1_${pid}_b`, // 의도적 더블탭
            createdAt: Date.now(),
            payload,
          }),
        ];
      }),
    );
    await queue;
    expect(latestPub!.phase).toBe('night_result');

    // 4) 10명 동시 밤 결과 확인 버스트 -> day_discuss 전환
    await Promise.all(
      allIds.map((pid, idx) => {
        const payload: PlayerActionEnvelope['payload'] = {
          type: 'confirm_night_result',
          playerId: pid,
          nightNumber: 1,
        };
        if (pid === hostId) {
          enqueue(payload);
          return Promise.resolve();
        }
        return guestIds[idx - 1]!.transport.submitAction(roomCode, {
          actionId: `c1_${pid}`,
          createdAt: Date.now(),
          payload,
        });
      }),
    );
    await queue;
    expect(latestPub!.phase).toBe('day_discuss');
    expect(latestPub!.dayTimerEndsAt).not.toBeNull();

    hostTransport.destroy();
    guestTransports.forEach((t) => t.destroy());
  });
});
