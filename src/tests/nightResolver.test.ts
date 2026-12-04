import { describe, expect, it } from 'vitest';
import { ROLES } from '@data/troubleBrewing';
import type { GrimoirePlayer, GrimoireState, RoleId } from '@domain/types';
import { projectPrivateStates } from '@engine/hostController';
import { resolveNightPhase } from '@engine/nightResolver';

function buildPlayer(
  idx: number,
  trueRole: RoleId,
  overrides: Partial<GrimoirePlayer> = {},
): GrimoirePlayer {
  return {
    id: `p${idx + 1}`,
    name: `P${idx + 1}`,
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

function baseNightState(
  dayNumber: number,
  players: GrimoirePlayer[],
  actions: Record<string, string[]> = {},
): GrimoireState {
  const pendingNightActions: GrimoireState['pendingNightActions'] = {};
  for (const [pid, targetIds] of Object.entries(actions)) {
    pendingNightActions[pid] = {
      playerId: pid,
      nightNumber: dayNumber,
      targetIds,
      noteOnly: false,
      submittedAt: 1000,
    };
  }
  return {
    roomCode: 'TEST',
    hostId: 'p1',
    phase: 'night_action',
    dayNumber,
    settings: {
      presetId: 'active_balanced',
      customRoles: [],
      discussionSeconds: 240,
      allowSelfNomination: false,
    },
    players,
    demonBluffs: ['saint', 'mayor', 'virgin'],
    executedTodayPlayerId: null,
    killedLastNightIds: [],
    pendingNightActions,
    pendingNightResults: {},
    nightHistory: {},
    nightConfirmedIds: [],
    activeNomination: null,
    onTheBlock: null,
    dayTimerEndsAt: null,
    winner: null,
    winReason: null,
    announcements: [],
    logs: [],
    updatedAt: 1000,
  };
}

describe('Trouble Brewing 밤 해결 엔진', () => {
  it('요리사와 공감인은 원형 좌석에서 악인 수와 살아있는 이웃 악인을 정확히 계산한다', () => {
    // 좌석: [P1 요리사, P2 임프, P3 독살범, P4 공감인, P5 사망자, P6 스파이(선 오인 테스트 시 0.9로 악 판정), P7 세탁부]
    const players = [
      buildPlayer(0, 'chef'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'poisoner'),
      buildPlayer(3, 'empath'),
      buildPlayer(4, 'soldier', { alive: false }),
      buildPlayer(5, 'spy'),
      buildPlayer(6, 'washerwoman'),
    ];
    const state = baseNightState(1, players);
    // rng = 0.9 -> spy registers as evil (>= 0.45)
    const next = resolveNightPhase(state, () => 0.9);
    const chefCard = next.pendingNightResults.p1!.find((c) =>
      c.title.includes('요리사'),
    )!;
    expect(chefCard.headline).toContain('1쌍'); // P2-P3 1쌍

    const empathCard = next.pendingNightResults.p4!.find((c) =>
      c.title.includes('공감인'),
    )!;
    // P4 왼쪽=P3(독살범, 악), P4 오른쪽 살아있는 이웃=P6(P5 사망 건너뜀, 스파이=악) -> 2명
    expect(empathCard.headline).toContain('2명');
  });

  it('점쟁이는 악마 또는 레드 헤링이 포함되면 예, 독살범에게 중독되면 반전 결과를 본다', () => {
    const players = [
      buildPlayer(0, 'fortune_teller'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'poisoner'),
      buildPlayer(3, 'washerwoman', { isRedHerring: true }),
      buildPlayer(4, 'chef'),
      buildPlayer(5, 'soldier'),
      buildPlayer(6, 'mayor'),
    ];

    // 건강한 상태 + 레드헤링 포함 -> 예
    const s1 = baseNightState(1, players, { p1: ['p4', 'p5'] });
    const n1 = resolveNightPhase(s1, () => 0.9);
    expect(n1.pendingNightResults.p1![0]!.headline).toContain('예');

    // 독살범이 점쟁이 중독 + 악마 직접 지목 -> 거짓(아니오)
    const s2 = baseNightState(1, players, {
      p3: ['p1'],
      p1: ['p2', 'p5'],
    });
    const n2 = resolveNightPhase(s2, () => 0.9);
    expect(n2.pendingNightResults.p1![0]!.headline).toContain('아니오');
  });

  it('수도승이 보호한 플레이어는 임프에게 살해당하지 않는다', () => {
    const players = [
      buildPlayer(0, 'monk'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'empath'),
      buildPlayer(3, 'poisoner'),
      buildPlayer(4, 'chef'),
      buildPlayer(5, 'washerwoman'),
      buildPlayer(6, 'slayer'),
    ];
    const state = baseNightState(2, players, {
      p1: ['p3'], // 수도승이 공감인(p3) 보호
      p2: ['p3'], // 임프가 공감인(p3) 공격
    });
    const next = resolveNightPhase(state, () => 0.9);
    expect(next.killedLastNightIds).toEqual([]);
    expect(next.players.find((p) => p.id === 'p3')!.alive).toBe(true);
  });

  it('군인은 건강할 때 임프에게 죽지 않으며, 중독 시에는 사망한다', () => {
    const players = [
      buildPlayer(0, 'soldier'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'poisoner'),
      buildPlayer(3, 'chef'),
      buildPlayer(4, 'empath'),
      buildPlayer(5, 'monk'),
      buildPlayer(6, 'slayer'),
    ];

    const healthyRun = resolveNightPhase(
      baseNightState(2, players, { p2: ['p1'] }),
      () => 0.9,
    );
    expect(healthyRun.killedLastNightIds).toEqual([]);

    const poisonedRun = resolveNightPhase(
      baseNightState(2, players, { p3: ['p1'], p2: ['p1'] }),
      () => 0.9,
    );
    expect(poisonedRun.killedLastNightIds).toEqual(['p1']);
  });

  it('임프 자결(스타패스) 시 살아있는 하수인이 새 임프가 되고 추가 살해는 없다', () => {
    const players = [
      buildPlayer(0, 'imp'),
      buildPlayer(1, 'poisoner'),
      buildPlayer(2, 'empath'),
      buildPlayer(3, 'chef'),
      buildPlayer(4, 'monk'),
      buildPlayer(5, 'washerwoman'),
      buildPlayer(6, 'slayer'),
    ];
    const next = resolveNightPhase(
      baseNightState(2, players, { p1: ['p1'] }),
      () => 0.5,
    );
    expect(next.killedLastNightIds).toEqual(['p1']);
    expect(next.players.find((p) => p.id === 'p1')!.alive).toBe(false);
    expect(next.players.find((p) => p.id === 'p2')!.trueRole).toBe('imp');
    expect(
      next.pendingNightResults.p2!.some((c) => c.title.includes('승계')),
    ).toBe(true);
  });

  it('시장이 밤에 공격당하면 다른 플레이어로 살해가 튕기며, 임프에게 튕기고 5인이상이면 진홍빛 여인이 승계한다', () => {
    const players = [
      buildPlayer(0, 'mayor'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'scarlet_woman'),
      buildPlayer(3, 'empath'),
      buildPlayer(4, 'chef'),
    ];
    // rng = 0.25 (< 0.8 튕김 성공) -> bounceCandidates [p2,p3,p4,p5] 중 index 0 = p2(임프) 선택!
    const next = resolveNightPhase(
      baseNightState(2, players, { p2: ['p1'] }),
      () => 0.2,
    );
    expect(next.players.find((p) => p.id === 'p1')!.alive).toBe(true);
    expect(next.players.find((p) => p.id === 'p2')!.alive).toBe(false);
    expect(next.players.find((p) => p.id === 'p3')!.trueRole).toBe('imp');
    expect(next.phase).toBe('night_result');
  });

  it('까마귀지기는 밤 사망 시 사전 지정 대상 역할을 확인하고, 주정뱅이 까마귀지기도 가짜 결과를 받는다', () => {
    const players = [
      buildPlayer(0, 'ravenkeeper'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'poisoner'),
      buildPlayer(3, 'drunk', { perceivedRole: 'ravenkeeper' }),
      buildPlayer(4, 'empath'),
      buildPlayer(5, 'chef'),
      buildPlayer(6, 'slayer'),
    ];

    const realRkNight = resolveNightPhase(
      baseNightState(2, players, { p1: ['p3'], p2: ['p1'] }),
      () => 0.9,
    );
    expect(realRkNight.pendingNightResults.p1![0]!.headline).toContain('독살범');

    const drunkRkNight = resolveNightPhase(
      baseNightState(2, players, { p4: ['p3'], p2: ['p4'] }),
      () => 0.1,
    );
    expect(drunkRkNight.pendingNightResults.p4![0]!.headline).not.toContain('독살범');
  });

  it('장의사는 낮에 처형된 주정뱅이를 주정뱅이로 정확히 확인하고, 사망한 스파이도 마도서를 본다', () => {
    const players = [
      buildPlayer(0, 'undertaker'),
      buildPlayer(1, 'drunk', { perceivedRole: 'chef', alive: false }),
      buildPlayer(2, 'spy', { alive: false }),
      buildPlayer(3, 'imp'),
      buildPlayer(4, 'empath'),
      buildPlayer(5, 'monk'),
      buildPlayer(6, 'slayer'),
    ];
    const state = {
      ...baseNightState(2, players),
      executedTodayPlayerId: 'p2',
    };
    const next = resolveNightPhase(state, () => 0.9);
    expect(next.pendingNightResults.p1![0]!.headline).toContain('주정뱅이');

    const privs = projectPrivateStates(next);
    expect(privs.p3!.spyGrimoire).not.toBeNull();
  });

  it('주정뱅이 점쟁이는 무고한 2인 조회 시 매번 예로 반전되지 않고 현실적 오정보를 받는다', () => {
    const players = [
      buildPlayer(0, 'drunk', { perceivedRole: 'fortune_teller' }),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'chef'),
      buildPlayer(3, 'empath'),
      buildPlayer(4, 'monk'),
      buildPlayer(5, 'poisoner'),
      buildPlayer(6, 'slayer'),
    ];
    // 무고한 2명(p3, p4) 조회 + rng=0.5 (>= 0.35) -> 아니오 (매번 예로 들통나지 않음)
    const innocentRead = resolveNightPhase(
      baseNightState(1, players, { p1: ['p3', 'p4'] }),
      () => 0.5,
    );
    expect(innocentRead.pendingNightResults.p1![0]!.headline).toContain('아니오');

    // 실제 임프(p2) 조회 + rng=0.5 (>= 0.2) -> 아니오 (악마 은폐)
    const demonRead = resolveNightPhase(
      baseNightState(1, players, { p1: ['p2', 'p3'] }),
      () => 0.5,
    );
    expect(demonRead.pendingNightResults.p1![0]!.headline).toContain('아니오');
  });

  it('진홍빛 여인이 없는 4인 상태에서 시장 튕기기가 유일한 악마를 우발적으로 죽이지 않는다', () => {
    const players = [
      buildPlayer(0, 'mayor'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'empath'),
      buildPlayer(3, 'chef'),
    ];
    const next = resolveNightPhase(
      baseNightState(2, players, { p2: ['p1'] }),
      () => 0.05,
    );
    expect(next.players.find((p) => p.id === 'p1')!.alive).toBe(true);
    expect(next.players.find((p) => p.id === 'p2')!.alive).toBe(true);
    expect(next.killedLastNightIds).toEqual(['p3']);
  });

  it('수도승이 임프를 보호한 밤에 임프가 자결(스타패스)하면 살해와 승계가 모두 무산된다', () => {
    const players = [
      buildPlayer(0, 'monk'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'poisoner'),
      buildPlayer(3, 'empath'),
      buildPlayer(4, 'chef'),
    ];
    const next = resolveNightPhase(
      baseNightState(2, players, { p1: ['p2'], p2: ['p2'] }),
      () => 0.5,
    );
    expect(next.killedLastNightIds).toEqual([]);
    expect(next.players.find((p) => p.id === 'p2')!.alive).toBe(true);
    expect(next.players.find((p) => p.id === 'p3')!.trueRole).toBe('poisoner');
  });

  it('독살범이 사망한 스파이를 중독시키면 마도서가 차단되고, 밤에 사망한 집사는 주인 제약이 해제된다', () => {
    const players = [
      buildPlayer(0, 'poisoner'),
      buildPlayer(1, 'spy', { alive: false }),
      buildPlayer(2, 'butler'),
      buildPlayer(3, 'imp'),
      buildPlayer(4, 'empath'),
      buildPlayer(5, 'chef'),
      buildPlayer(6, 'monk'),
    ];
    const next = resolveNightPhase(
      baseNightState(2, players, {
        p1: ['p2'], // 독살범이 죽은 스파이(p2) 중독
        p3: ['p5'], // 집사(p3)가 주인 p5 지정
        p4: ['p3'], // 임프(p4)가 집사(p3) 살해
      }),
      () => 0.9,
    );
    const privs = projectPrivateStates(next);
    expect(privs.p2!.spyGrimoire).toBeNull();
    expect(next.players.find((p) => p.id === 'p3')!.alive).toBe(false);
    expect(next.players.find((p) => p.id === 'p3')!.butlerMasterId).toBeNull();
  });

  it('22종 모든 역할이 첫날 밤과 둘째 밤 프롬프트에서 정확한 대상 규칙을 가진다', () => {
    const allRoleIds = Object.keys(ROLES) as RoleId[];
    const players = allRoleIds.map((role, idx) =>
      buildPlayer(idx, role, role === 'drunk' ? { perceivedRole: 'washerwoman' } : {}),
    );

    const night1Privs = projectPrivateStates(baseNightState(1, players));
    const night2Privs = projectPrivateStates(baseNightState(2, players));

    for (const p of players) {
      const p1 = night1Privs[p.id]!.nightPrompt!;
      const p2 = night2Privs[p.id]!.nightPrompt!;
      expect(p1).not.toBeNull();
      expect(p2).not.toBeNull();

      if (p.perceivedRole === 'fortune_teller') {
        expect(p1.mode).toBe('pick_two_any');
        expect(p2.mode).toBe('pick_two_any');
        expect(p1.eligibleTargetIds).toContain(p.id);
      } else if (p.perceivedRole === 'monk') {
        expect(p1.mode).toBe('none');
        expect(p2.mode).toBe('pick_one_other');
        expect(p2.eligibleTargetIds).not.toContain(p.id);
      } else if (p.perceivedRole === 'imp') {
        expect(p1.mode).toBe('none');
        expect(p2.mode).toBe('pick_one_any');
        expect(p2.eligibleTargetIds).toContain(p.id);
      } else if (p.perceivedRole === 'ravenkeeper') {
        expect(p1.mode).toBe('none');
        expect(p2.mode).toBe('preselect_ravenkeeper');
        expect(p2.eligibleTargetIds).not.toContain(p.id);
      } else if (p.perceivedRole === 'butler') {
        expect(p1.mode).toBe('pick_one_other');
        expect(p2.mode).toBe('pick_one_other');
        expect(p1.eligibleTargetIds).not.toContain(p.id);
      } else if (p.perceivedRole === 'poisoner') {
        expect(p1.mode).toBe('pick_one_any');
        expect(p2.mode).toBe('pick_one_any');
      }
    }
  });
});
