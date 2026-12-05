import { describe, expect, it } from 'vitest';
import { ROLES } from '@data/troubleBrewing';
import type { GrimoirePlayer, GrimoireState, PlayerActionEnvelope, RoleId } from '@domain/types';
import { resolveSlayerAction } from '@engine/dayResolver';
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

/**
 * 실제 Firebase Realtime Database의 직렬화 동작을 시뮬레이션합니다:
 * - 쓰기: undefined가 있으면 예외 발생
 * - 저장/읽기: null, 빈 배열([]), 빈 객체({}) 프로퍼티가 모두 생략됨
 */
function simulateFirebaseRoundTrip<T>(raw: T): unknown {
  function assertNoUndefined(val: unknown, path = 'root'): void {
    if (val === undefined) {
      throw new Error(`Firebase write failed: undefined at ${path}`);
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

  function stripEmptyLikeRtdb(val: unknown): unknown {
    if (val === null || val === undefined) return undefined;
    if (typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      const cleaned = val
        .map((item) => stripEmptyLikeRtdb(item))
        .filter((item) => item !== undefined);
      return cleaned.length === 0 ? undefined : cleaned;
    }
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const cleaned = stripEmptyLikeRtdb(v);
      if (cleaned !== undefined) {
        obj[k] = cleaned;
      }
    }
    return Object.keys(obj).length === 0 ? undefined : obj;
  }

  assertNoUndefined(raw);
  return stripEmptyLikeRtdb(raw);
}

function makePlayer(idx: number, role: RoleId): GrimoirePlayer {
  return {
    id: `p${idx + 1}`,
    name: `친구${idx + 1}`,
    pin: '1234',
    seatIndex: idx,
    connected: true,
    trueRole: role,
    perceivedRole: role,
    team: ROLES[role].team,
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
}

describe('Firebase RTDB 직렬화 안전성 및 핵심 버그 회귀 테스트', () => {
  it('빈 배열/빈 객체/null이 제거되는 Firebase RTDB 왕복 후에도 모든 페이즈 상태와 액션이 크래시 없이 복원된다', () => {
    let state = createInitialGrimoireState('ABCD', 'p1', '방장', '1234');
    for (let i = 2; i <= 7; i++) {
      state = applyPlayerAction(state, {
        type: 'join',
        playerId: `p${i}`,
        name: `친구${i}`,
        pin: '1234',
      });
    }

    // 1. 대기실 상태 Firebase 왕복
    const lobbyPub = normalizePublicState(
      simulateFirebaseRoundTrip(stripUndefinedDeep(projectPublicState(state))) as Record<
        string,
        unknown
      >,
    );
    expect(lobbyPub.settings.customRoles).toEqual([]);
    expect(lobbyPub.nightSubmittedIds).toEqual([]);
    expect(lobbyPub.publicLogs).toEqual([]);
    expect(lobbyPub.revealGrimoire).toBeNull();

    // 2. 게임 시작 후 빈 targetIds 액션 Firebase 왕복 (비능력직 플레이어로 결정적 검증)
    state = applyPlayerAction(state, { type: 'start_game', playerId: 'p1' }, () => 0.42);
    const initialPrivs = projectPrivateStates(state);
    const passivePlayer = state.players.find(
      (p) => initialPrivs[p.id]?.nightPrompt?.mode === 'none',
    )!;
    expect(passivePlayer).toBeDefined();

    const emptyNightAction: PlayerActionEnvelope = {
      actionId: 'a1',
      createdAt: 1000,
      payload: {
        type: 'submit_night_action',
        playerId: passivePlayer.id,
        targetIds: [],
        noteOnly: true,
      },
    };
    const roundTrippedAction = normalizeActionEnvelope(
      simulateFirebaseRoundTrip(
        stripUndefinedDeep(emptyNightAction),
      ) as PlayerActionEnvelope,
    );
    expect(roundTrippedAction.payload.type).toBe('submit_night_action');
    if (roundTrippedAction.payload.type === 'submit_night_action') {
      expect(roundTrippedAction.payload.targetIds).toEqual([]);
    }

    // 빈 targetIds 액션 적용 시 iterable 에러가 나지 않아야 함
    state = applyPlayerAction(state, roundTrippedAction.payload);
    const privMap = projectPrivateStates(state);
    const roundTrippedPriv = normalizePrivateState(
      simulateFirebaseRoundTrip(
        stripUndefinedDeep(privMap[passivePlayer.id]!),
      ) as Record<string, unknown>,
    );
    expect(roundTrippedPriv.nightResults).toEqual([]);
    expect(roundTrippedPriv.nightHistory).toEqual([]);
    expect(roundTrippedPriv.nightPrompt?.submittedTargetIds).toEqual([]);
  });

  it('낮이 되어도 nightHistory에 첫날 밤 정보(세탁부/공감인 등)가 사라지지 않고 보존된다', () => {
    const players = [
      makePlayer(0, 'washerwoman'),
      makePlayer(1, 'empath'),
      makePlayer(2, 'chef'),
      makePlayer(3, 'monk'),
      makePlayer(4, 'slayer'),
      makePlayer(5, 'poisoner'),
      makePlayer(6, 'imp'),
    ];
    let state: GrimoireState = {
      ...createInitialGrimoireState('TEST', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 1,
      players,
      demonBluffs: ['mayor', 'virgin', 'soldier'],
    };

    state = resolveNightPhase(state, () => 0.9);
    for (const p of state.players) {
      state = applyPlayerAction(state, {
        type: 'confirm_night_result',
        playerId: p.id,
      });
    }
    expect(state.phase).toBe('day_discuss');

    const privs = projectPrivateStates(state);
    expect(privs.p1!.nightHistory).toHaveLength(1);
    expect(privs.p1!.nightHistory[0]!.cards[0]!.title).toContain('세탁부');
    expect(privs.p2!.nightHistory[0]!.cards[0]!.title).toContain('공감인');
  });

  it('낮에 진홍빛 여인이 임프를 승계하면 evilBrief가 살아있는 새 임프를 가리키고 승계 알림이 즉시 기록된다', () => {
    const players = [
      makePlayer(0, 'slayer'),
      makePlayer(1, 'imp'),
      makePlayer(2, 'scarlet_woman'),
      makePlayer(3, 'poisoner'),
      makePlayer(4, 'empath'),
      makePlayer(5, 'chef'),
      makePlayer(6, 'monk'),
    ];
    const state: GrimoireState = {
      ...createInitialGrimoireState('TEST', 'p1', '친구1', '1234'),
      phase: 'day_nomination',
      dayNumber: 1,
      players,
      demonBluffs: ['mayor', 'virgin', 'soldier'],
    };

    const next = resolveSlayerAction(state, 'p1', 'p2', () => 0.9);
    const privs = projectPrivateStates(next);

    // 새 임프(p3)가 살아있는 악마로 인식되어야 함 (죽은 p2가 아님!)
    expect(privs.p3!.perceivedRole).toBe('imp');
    expect(privs.p3!.evilBrief!.demonId).toBe('p3');
    expect(privs.p4!.evilBrief!.demonId).toBe('p3');
    expect(privs.p3!.nightHistory).toHaveLength(1);
    expect(privs.p3!.nightHistory[0]!.cards[0]!.headline).toContain('새로운 임프');
  });

  it('1하수인(스파이) 게임에서 스파이가 선으로 굴림돼도 건강한 조사관이 엉뚱한 거짓 쌍을 받지 않는다', () => {
    const players = [
      makePlayer(0, 'investigator'),
      makePlayer(1, 'chef'),
      makePlayer(2, 'empath'),
      makePlayer(3, 'monk'),
      makePlayer(4, 'slayer'),
      makePlayer(5, 'spy'),
      makePlayer(6, 'imp'),
    ];
    const state: GrimoireState = {
      ...createInitialGrimoireState('TEST', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 1,
      players,
      demonBluffs: ['mayor', 'virgin', 'soldier'],
    };

    // rng=0.1 -> registersAsMinion(spy)가 false 반환하지만 건강한 조사관 fallback으로 실제 스파이 포함
    const next = resolveNightPhase(state, () => 0.1);
    const invCard = next.pendingNightResults.p1!.find((c) =>
      c.title.includes('조사관'),
    )!;
    expect(invCard.referencedPlayerIds).toContain('p6');
    expect(invCard.headline).toContain('스파이');
  });
});
