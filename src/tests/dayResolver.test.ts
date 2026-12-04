import { describe, expect, it } from 'vitest';
import { ROLES } from '@data/troubleBrewing';
import type { GrimoirePlayer, GrimoireState, RoleId } from '@domain/types';
import {
  castSequentialVote,
  resolveEndOfDay,
  resolveSlayerAction,
  startNomination,
} from '@engine/dayResolver';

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

function baseDayState(players: GrimoirePlayer[]): GrimoireState {
  return {
    roomCode: 'TEST',
    hostId: 'p1',
    phase: 'day_nomination',
    dayNumber: 1,
    settings: {
      presetId: 'active_balanced',
      customRoles: [],
      discussionSeconds: 240,
      allowSelfNomination: false,
    },
    players,
    demonBluffs: [],
    executedTodayPlayerId: null,
    killedLastNightIds: [],
    pendingNightActions: {},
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

describe('Trouble Brewing 낮 지목, 순차 투표, 특수 판정', () => {
  it('처녀가 첫 피지목에서 마을주민에게 지목당하면 지목자가 즉시 처형되고 밤으로 이동한다', () => {
    const players = [
      buildPlayer(0, 'virgin'),
      buildPlayer(1, 'empath'),
      buildPlayer(2, 'imp'),
      buildPlayer(3, 'poisoner'),
      buildPlayer(4, 'chef'),
    ];
    const next = startNomination(baseDayState(players), 'p2', 'p1', () => 0.9);
    expect(next.phase).toBe('night_action');
    expect(next.dayNumber).toBe(2);
    expect(next.executedTodayPlayerId).toBe('p2');
    expect(next.players.find((p) => p.id === 'p2')!.alive).toBe(false);
    expect(next.players.find((p) => p.id === 'p1')!.virginUsed).toBe(true);
  });

  it('주정뱅이가 처녀를 지목하면 발동하지 않고, 처녀의 첫 피지목 기회는 소진된다', () => {
    const players = [
      buildPlayer(0, 'virgin'),
      buildPlayer(1, 'drunk', { perceivedRole: 'chef' }),
      buildPlayer(2, 'empath'),
      buildPlayer(3, 'imp'),
      buildPlayer(4, 'poisoner'),
    ];
    const voting = startNomination(baseDayState(players), 'p2', 'p1', () => 0.9);
    expect(voting.phase).toBe('day_voting');
    expect(voting.players.find((p) => p.id === 'p1')!.virginUsed).toBe(true);
    expect(voting.players.find((p) => p.id === 'p2')!.alive).toBe(true);
  });

  it('시계방향 순차 투표, 유령 투표 1회 소모, 동률 시 On the Block 해제를 정확히 처리한다', () => {
    const players = [
      buildPlayer(0, 'chef'),
      buildPlayer(1, 'empath'),
      buildPlayer(2, 'imp'),
      buildPlayer(3, 'poisoner', { alive: false, ghostVoteUsed: false }),
      buildPlayer(4, 'monk', { alive: false, ghostVoteUsed: true }),
      buildPlayer(5, 'slayer'),
    ];
    // 생존 4명 -> 필요 표수 2표; p5는 유령표 이미 소진했으므로 투표 순서에서 제외
    let s = startNomination(baseDayState(players), 'p1', 'p2', () => 0.9);
    expect(s.activeNomination!.votingOrder).toEqual(['p3', 'p4', 'p6', 'p1', 'p2']);

    // p3(찬), p4(유령 찬), p6(기), p1(기), p2(기) -> 2표로 p2 On the Block
    s = castSequentialVote(s, 'p3', 'yes');
    s = castSequentialVote(s, 'p4', 'yes');
    s = castSequentialVote(s, 'p6', 'no');
    s = castSequentialVote(s, 'p1', 'no');
    s = castSequentialVote(s, 'p2', 'no');

    expect(s.phase).toBe('day_nomination');
    expect(s.onTheBlock).toEqual({ playerId: 'p2', votes: 2 });
    expect(s.players.find((p) => p.id === 'p4')!.ghostVoteUsed).toBe(true);

    // 두 번째 지목에서 p3가 지목되어 똑같이 2표 득표 -> 동률이므로 On the Block 해제
    s = startNomination(s, 'p6', 'p3', () => 0.9);
    // p4는 이제 유령표 소진되어 투표 제외
    expect(s.activeNomination!.votingOrder).toEqual(['p6', 'p1', 'p2', 'p3']);
    s = castSequentialVote(s, 'p6', 'yes');
    s = castSequentialVote(s, 'p1', 'yes');
    s = castSequentialVote(s, 'p2', 'no');
    s = castSequentialVote(s, 'p3', 'no');
    expect(s.onTheBlock).toBeNull();
  });

  it('처녀가 자기 자신을 지목(셀프 지목)해도 마을주민이므로 즉시 처형되어 확정된다', () => {
    const players = [
      buildPlayer(0, 'virgin'),
      buildPlayer(1, 'empath'),
      buildPlayer(2, 'imp'),
      buildPlayer(3, 'poisoner'),
      buildPlayer(4, 'chef'),
    ];
    const selfState = {
      ...baseDayState(players),
      settings: { ...baseDayState(players).settings, allowSelfNomination: true },
    };
    const next = startNomination(selfState, 'p1', 'p1', () => 0.9);
    expect(next.phase).toBe('night_action');
    expect(next.executedTodayPlayerId).toBe('p1');
    expect(next.players.find((p) => p.id === 'p1')!.alive).toBe(false);
  });

  it('집사는 주인이 찬성해야 표가 확정되며, 사망 후에는 제약 없이 유령 투표를 쓴다', () => {
    const players = [
      buildPlayer(0, 'butler', { butlerMasterId: 'p3' }),
      buildPlayer(1, 'chef'),
      buildPlayer(2, 'empath'), // 주인
      buildPlayer(3, 'imp'),
      buildPlayer(4, 'poisoner'),
    ];
    // p1(집사)이 p2 지목 (순서: p3(주인), p4, p5, p1(집사), p2)
    let s = startNomination(baseDayState(players), 'p1', 'p2', () => 0.9);
    s = castSequentialVote(s, 'p3', 'no'); // 주인 기권
    s = castSequentialVote(s, 'p4', 'yes');
    s = castSequentialVote(s, 'p5', 'yes');
    s = castSequentialVote(s, 'p1', 'yes'); // 집사가 찬성 시도해도 주인이 기권했으므로 강제 기권
    expect(s.activeNomination!.votes.p1).toBe('no');

    // 사망한 집사는 주인 기권해도 유령표 행사 가능
    const deadButlerPlayers = [
      buildPlayer(0, 'butler', {
        alive: false,
        ghostVoteUsed: false,
        butlerMasterId: 'p3',
      }),
      buildPlayer(1, 'chef'),
      buildPlayer(2, 'empath'),
      buildPlayer(3, 'imp'),
      buildPlayer(4, 'poisoner'),
    ];
    let s2 = startNomination(baseDayState(deadButlerPlayers), 'p2', 'p3', () => 0.9);
    // 순서: p4, p5, p1(죽은 집사), p2, p3(주인)
    s2 = castSequentialVote(s2, 'p4', 'yes');
    s2 = castSequentialVote(s2, 'p5', 'no');
    s2 = castSequentialVote(s2, 'p1', 'yes');
    expect(s2.activeNomination!.votes.p1).toBe('yes');
  });

  it('처단자 사격 시 5인 이상 & 진홍빛 여인이 살아있으면 승계되고, 4인 이하이면 선팀 승리한다', () => {
    const fivePlayers = [
      buildPlayer(0, 'slayer'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'scarlet_woman'),
      buildPlayer(3, 'chef'),
      buildPlayer(4, 'empath'),
    ];
    const cont = resolveSlayerAction(baseDayState(fivePlayers), 'p1', 'p2', () => 0.9);
    expect(cont.phase).toBe('day_nomination');
    expect(cont.players.find((p) => p.id === 'p2')!.alive).toBe(false);
    expect(cont.players.find((p) => p.id === 'p3')!.trueRole).toBe('imp');

    const fourPlayers = fivePlayers.slice(0, 4);
    const win = resolveSlayerAction(baseDayState(fourPlayers), 'p1', 'p2', () => 0.9);
    expect(win.phase).toBe('game_over');
    expect(win.winner).toBe('good');
  });

  it('성자가 처형되면 악팀이 즉시 승리하고, 생존 3인 상태에서 처형 없이 끝나면 건강한 시장이 선팀 승리시킨다', () => {
    const saintPlayers = [
      buildPlayer(0, 'saint'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'chef'),
      buildPlayer(3, 'empath'),
      buildPlayer(4, 'monk'),
    ];
    const evilWin = resolveEndOfDay({
      ...baseDayState(saintPlayers),
      onTheBlock: { playerId: 'p1', votes: 3 },
    });
    expect(evilWin.phase).toBe('game_over');
    expect(evilWin.winner).toBe('evil');

    const mayorThree = [
      buildPlayer(0, 'mayor'),
      buildPlayer(1, 'imp'),
      buildPlayer(2, 'empath'),
    ];
    const goodWin = resolveEndOfDay({
      ...baseDayState(mayorThree),
      onTheBlock: null,
    });
    expect(goodWin.phase).toBe('game_over');
    expect(goodWin.winner).toBe('good');
  });
});
