import { ROLES } from '@data/troubleBrewing';
import type {
  GrimoirePlayer,
  GrimoireState,
  NominationSession,
} from '@domain/types';
import {
  isPlayerHealthy,
  registersAsDemon,
  registersAsTownsfolk,
} from '@engine/misinfo';
import {
  checkVictoryAfterDeaths,
  clearPoisonIfPoisonerDead,
  tryPromoteScarletWoman,
} from '@engine/nightResolver';

function clonePlayers(players: readonly GrimoirePlayer[]): GrimoirePlayer[] {
  return players.map((p) => ({ ...p }));
}

function recordDayPromotionHistory(
  history: GrimoireState['nightHistory'] | undefined,
  dayNumber: number,
  playerId: string,
): GrimoireState['nightHistory'] {
  const next: GrimoireState['nightHistory'] = { ...(history ?? {}) };
  const prev = next[playerId] ?? [];
  next[playerId] = [
    ...prev,
    {
      nightNumber: dayNumber,
      cards: [
        {
          title: '악마 승계 (낮 발동)',
          headline: '당신이 새로운 임프입니다!',
          detail:
            '기존 악마가 낮에 사망해 진홍빛 여인의 능력으로 당신이 새로운 임프가 되었습니다. 오늘 밤부터 살해를 실행합니다.',
          isEvilAlert: true,
        },
      ],
    },
  ];
  return next;
}

export function startNomination(
  state: GrimoireState,
  nominatorId: string,
  nomineeId: string,
  rng: () => number = Math.random,
): GrimoireState {
  if (state.phase !== 'day_discuss' && state.phase !== 'day_nomination') {
    throw new Error('지목할 수 없는 단계입니다.');
  }
  const players = clonePlayers(state.players).sort((a, b) => a.seatIndex - b.seatIndex);
  const nominator = players.find((p) => p.id === nominatorId);
  const nominee = players.find((p) => p.id === nomineeId);

  if (!nominator || !nominee) {
    throw new Error('플레이어를 찾을 수 없습니다.');
  }
  if (!nominator.alive) {
    throw new Error('사망한 플레이어는 지목할 수 없습니다.');
  }
  if (nominator.nominatedToday) {
    throw new Error('오늘 이미 지목권을 사용했습니다.');
  }
  if (nominee.wasNominatedToday) {
    throw new Error('오늘 이미 지목당한 플레이어입니다.');
  }
  if (!state.settings.allowSelfNomination && nominator.id === nominee.id) {
    throw new Error('자기 자신을 지목할 수 없습니다.');
  }

  nominator.nominatedToday = true;
  nominee.wasNominatedToday = true;

  // 처녀(Virgin) 첫 피지목 판정 (가짜 처녀인 주정뱅이도 virginUsed만 소모하고 발동 X)
  if (nominee.perceivedRole === 'virgin' && !nominee.virginUsed) {
    nominee.virginUsed = true;
    if (
      nominee.trueRole === 'virgin' &&
      nominee.alive &&
      isPlayerHealthy(nominee) &&
      registersAsTownsfolk(nominator, rng)
    ) {
      const aliveBefore = players.filter((p) => p.alive).length;
      nominator.alive = false;
      if (nominator.trueRole === 'butler') {
        nominator.butlerMasterId = null;
      }
      clearPoisonIfPoisonerDead(players);

      let swNote = '';
      let nextHistory = state.nightHistory ?? {};
      if (ROLES[nominator.trueRole].category === 'demon') {
        const sw = tryPromoteScarletWoman(players, aliveBefore);
        if (sw) {
          swNote = ' (승계 진행)';
          nextHistory = recordDayPromotionHistory(nextHistory, state.dayNumber, sw.id);
        }
      }

      const victory = checkVictoryAfterDeaths(players);
      const msg = `처녀 능력 발동! ${nominator.name} 님이 ${nominee.name} 님을 지목해 즉시 처형당했습니다. 오늘 낮이 종료됩니다.`;
      const logs = [
        ...state.logs,
        {
          id: `day-${state.dayNumber}-virgin-${state.logs.length}-${Date.now()}`,
          day: state.dayNumber,
          phase: 'day' as const,
          publicMessage: msg,
          storytellerDetail: `${msg}${swNote}`,
        },
      ];

      if (victory) {
        return {
          ...state,
          phase: 'game_over',
          players,
          executedTodayPlayerId: nominator.id,
          activeNomination: null,
          onTheBlock: null,
          nightHistory: nextHistory,
          winner: victory.winner,
          winReason: victory.winReason,
          announcements: [msg, victory.winReason],
          logs,
          updatedAt: Date.now(),
        };
      }

      // 하루 1처형 규칙: 처녀 발동 즉시 다음 밤으로 이동
      return {
        ...state,
        phase: 'night_action',
        dayNumber: state.dayNumber + 1,
        players,
        executedTodayPlayerId: nominator.id,
        activeNomination: null,
        onTheBlock: null,
        pendingNightActions: {},
        pendingNightResults: {},
        nightHistory: nextHistory,
        nightConfirmedIds: [],
        dayTimerEndsAt: null,
        announcements: [msg, `${state.dayNumber + 1}일차 밤이 되었습니다.`],
        logs,
        updatedAt: Date.now(),
      };
    }
  }

  // 시계방향 순차 투표 순서 (피지목자 다음 좌석부터, 유령 투표권 소진자 제외)
  const n = players.length;
  const votingOrder: string[] = [];
  for (let offset = 1; offset <= n; offset++) {
    const candidate = players[(nominee.seatIndex + offset) % n]!;
    if (candidate.alive || !candidate.ghostVoteUsed) {
      votingOrder.push(candidate.id);
    }
  }

  const aliveCount = players.filter((p) => p.alive).length;
  const requiredVotes = Math.ceil(aliveCount / 2);

  const session: NominationSession = {
    nominatorId: nominator.id,
    nomineeId: nominee.id,
    votingOrder,
    currentVoterIndex: 0,
    votes: {},
    requiredVotes,
    finished: false,
  };

  return {
    ...state,
    phase: 'day_voting',
    players,
    activeNomination: session,
    announcements: [
      `${nominator.name} 님이 ${nominee.name} 님을 처형 후보로 지목했습니다. (필요 표수: ${requiredVotes}표)`,
    ],
    updatedAt: Date.now(),
  };
}

function isButlerBlockedFromYes(
  voter: GrimoirePlayer,
  players: readonly GrimoirePlayer[],
  session: NominationSession,
): 'allowed' | 'blocked' | 'wait_for_master' {
  if (
    !voter.alive ||
    voter.trueRole !== 'butler' ||
    !isPlayerHealthy(voter) ||
    !voter.butlerMasterId
  ) {
    return 'allowed';
  }
  const master = players.find((p) => p.id === voter.butlerMasterId);
  if (!master) return 'allowed';
  if (!session.votingOrder.includes(master.id)) {
    return 'blocked';
  }
  const masterVote = session.votes[master.id];
  if (masterVote === 'yes') return 'allowed';
  if (masterVote === 'no') return 'blocked';
  return 'wait_for_master';
}

export function castSequentialVote(
  state: GrimoireState,
  voterId: string,
  choice: 'yes' | 'no',
): GrimoireState {
  if (state.phase !== 'day_voting' || !state.activeNomination) {
    throw new Error('현재 투표가 진행 중이 아닙니다.');
  }

  const session: NominationSession = {
    ...state.activeNomination,
    votes: { ...state.activeNomination.votes },
  };
  const expectedVoterId = session.votingOrder[session.currentVoterIndex];
  if (expectedVoterId !== voterId) {
    throw new Error('아직 당신의 투표 차례가 아닙니다.');
  }

  const players = clonePlayers(state.players);
  const voter = players.find((p) => p.id === voterId);
  if (!voter) {
    throw new Error('투표자를 찾을 수 없습니다.');
  }

  if (choice === 'yes') {
    const butlerCheck = isButlerBlockedFromYes(voter, players, session);
    if (butlerCheck === 'blocked') {
      session.votes[voterId] = 'no';
    } else if (butlerCheck === 'wait_for_master') {
      session.votes[voterId] = 'pending_butler';
      session.butlerMasterId = voter.butlerMasterId;
    } else {
      session.votes[voterId] = 'yes';
    }
  } else {
    session.votes[voterId] = 'no';
  }

  // 이 투표자가 집사의 주인이었다면 대기 중이던 집사 표를 즉시 확정
  for (const [pendingId, val] of Object.entries(session.votes)) {
    if (val === 'pending_butler') {
      const butler = players.find((p) => p.id === pendingId);
      if (butler?.butlerMasterId === voterId) {
        session.votes[pendingId] = session.votes[voterId] === 'yes' ? 'yes' : 'no';
      }
    }
  }

  session.currentVoterIndex += 1;

  if (session.currentVoterIndex < session.votingOrder.length) {
    return {
      ...state,
      players,
      activeNomination: session,
      updatedAt: Date.now(),
    };
  }

  // 투표 종료: 잔여 보류 정리 & 유령 토큰 소모
  for (const [pid, val] of Object.entries(session.votes)) {
    if (val === 'pending_butler') {
      session.votes[pid] = 'no';
    }
  }

  let yesCount = 0;
  for (const pid of session.votingOrder) {
    if (session.votes[pid] === 'yes') {
      yesCount++;
      const p = players.find((pl) => pl.id === pid);
      if (p && !p.alive) {
        p.ghostVoteUsed = true;
      }
    }
  }

  const nominee = players.find((p) => p.id === session.nomineeId)!;
  let nextOnTheBlock = state.onTheBlock;
  let statusNote = '';

  if (yesCount >= session.requiredVotes) {
    if (!state.onTheBlock) {
      nextOnTheBlock = { playerId: nominee.id, votes: yesCount };
      statusNote = `${nominee.name} 님이 처형 예정 후보(${yesCount}표)가 되었습니다.`;
    } else if (yesCount > state.onTheBlock.votes) {
      nextOnTheBlock = { playerId: nominee.id, votes: yesCount };
      statusNote = `${nominee.name} 님이 최다 득표(${yesCount}표)로 새로운 처형 예정 후보가 되었습니다.`;
    } else if (yesCount === state.onTheBlock.votes) {
      nextOnTheBlock = null;
      statusNote = `기존 후보와 동률(${yesCount}표)이 되어 처형 예정 후보가 취소되었습니다.`;
    } else {
      statusNote = `기존 처형 예정 후보(${state.onTheBlock.votes}표)를 넘지 못했습니다.`;
    }
  } else {
    statusNote = `과반(${session.requiredVotes}표) 미달로 처형 예정 후보가 되지 않았습니다.`;
  }

  const summary = `${nominee.name} 투표 종료 (찬성 ${yesCount}표): ${statusNote}`;

  return {
    ...state,
    phase: 'day_nomination',
    players,
    activeNomination: null,
    onTheBlock: nextOnTheBlock,
    announcements: [summary],
    logs: [
      ...state.logs,
      {
        id: `day-${state.dayNumber}-vote-${state.logs.length}-${Date.now()}`,
        day: state.dayNumber,
        phase: 'day',
        publicMessage: summary,
      },
    ],
    updatedAt: Date.now(),
  };
}

export function resolveSlayerAction(
  state: GrimoireState,
  slayerId: string,
  targetId: string,
  rng: () => number = Math.random,
): GrimoireState {
  if (state.phase !== 'day_discuss' && state.phase !== 'day_nomination') {
    throw new Error('현재는 처단자 선언을 할 수 없는 단계입니다.');
  }
  const players = clonePlayers(state.players);
  const slayer = players.find((p) => p.id === slayerId);
  const target = players.find((p) => p.id === targetId);

  if (!slayer || !target) {
    throw new Error('대상을 찾을 수 없습니다.');
  }
  if (!slayer.alive) {
    throw new Error('사망한 플레이어는 처단자 선언을 할 수 없습니다.');
  }
  if (slayer.slayerUsed) {
    throw new Error('이미 처단자 선언 기회를 사용했습니다.');
  }

  slayer.slayerUsed = true;

  const isHit =
    slayer.trueRole === 'slayer' &&
    isPlayerHealthy(slayer) &&
    target.alive &&
    registersAsDemon(target, rng, 0.3);

  if (!isHit) {
    const msg = `처단자 공개 선언! ${slayer.name} 님이 ${target.name} 님을 지목했으나 아무 일도 일어나지 않았습니다.`;
    return {
      ...state,
      players,
      announcements: [msg],
      logs: [
        ...state.logs,
        {
          id: `day-${state.dayNumber}-slayer-miss-${state.logs.length}-${Date.now()}`,
          day: state.dayNumber,
          phase: 'day',
          publicMessage: msg,
        },
      ],
      updatedAt: Date.now(),
    };
  }

  const aliveBeforeShot = players.filter((p) => p.alive).length;
  target.alive = false;
  clearPoisonIfPoisonerDead(players);

  let swPromoted = false;
  let nextHistory = state.nightHistory ?? {};
  if (ROLES[target.trueRole].category === 'demon') {
    const sw = tryPromoteScarletWoman(players, aliveBeforeShot);
    if (sw) {
      swPromoted = true;
      nextHistory = recordDayPromotionHistory(nextHistory, state.dayNumber, sw.id);
    }
  }

  const msg = `처단자 공개 선언! ${slayer.name} 님의 사격으로 ${target.name} 님이 즉시 사망했습니다!`;
  const victory = checkVictoryAfterDeaths(players);

  const logs = [
    ...state.logs,
    {
      id: `day-${state.dayNumber}-slayer-hit-${state.logs.length}-${Date.now()}`,
      day: state.dayNumber,
      phase: 'day' as const,
      publicMessage: msg,
      storytellerDetail: swPromoted
        ? `${msg} 진홍빛 여인이 새로운 임프로 승계되었습니다.`
        : msg,
    },
  ];

  if (victory) {
    return {
      ...state,
      phase: 'game_over',
      players,
      winner: victory.winner,
      winReason: victory.winReason,
      announcements: [msg, victory.winReason],
      logs,
      updatedAt: Date.now(),
    };
  }

  return {
    ...state,
    players,
    nightHistory: nextHistory,
    announcements: [msg],
    logs,
    updatedAt: Date.now(),
  };
}

export function resolveEndOfDay(state: GrimoireState): GrimoireState {
  if (state.phase !== 'day_discuss' && state.phase !== 'day_nomination') {
    throw new Error('투표 진행 중에는 낮을 종료할 수 없습니다.');
  }
  const players = clonePlayers(state.players);
  const logs = [...state.logs];
  let nextHistory = state.nightHistory ?? {};
  let executedTodayPlayerId: string | null = null;
  let headlineMsg = '';

  if (state.onTheBlock) {
    const victim = players.find((p) => p.id === state.onTheBlock!.playerId);
    if (victim && !victim.alive) {
      // 이미 사망한 플레이어에 대한 처형은 장의사("처형으로 사망") 트리거 대상이 아님
      executedTodayPlayerId = null;
      headlineMsg = `${victim.name} 님이 처형 확정되었습니다 (이미 사망 상태).`;
      logs.push({
        id: `day-${state.dayNumber}-exec-dead-${logs.length}-${Date.now()}`,
        day: state.dayNumber,
        phase: 'day',
        publicMessage: headlineMsg,
      });
    } else if (victim && victim.alive) {
      const aliveBefore = players.filter((p) => p.alive).length;
      victim.alive = false;
      if (victim.trueRole === 'butler') {
        victim.butlerMasterId = null;
      }
      executedTodayPlayerId = victim.id;
      clearPoisonIfPoisonerDead(players);
      headlineMsg = `${victim.name} 님이 마을의 투표로 처형되었습니다.`;

      // 성자(Saint) 처형 -> 즉시 악팀 승리
      if (victim.trueRole === 'saint' && isPlayerHealthy(victim)) {
        const winReason = '성자가 처형되어 악한 팀이 즉시 승리했습니다!';
        return {
          ...state,
          phase: 'game_over',
          players,
          executedTodayPlayerId,
          onTheBlock: null,
          winner: 'evil',
          winReason,
          announcements: [headlineMsg, winReason],
          logs: [
            ...logs,
            {
              id: `day-${state.dayNumber}-saint-${logs.length}-${Date.now()}`,
              day: state.dayNumber,
              phase: 'gameover',
              publicMessage: `${headlineMsg} ${winReason}`,
            },
          ],
          updatedAt: Date.now(),
        };
      }

      let swNote = '';
      if (ROLES[victim.trueRole].category === 'demon') {
        const sw = tryPromoteScarletWoman(players, aliveBefore);
        if (sw) {
          swNote = ` 진홍빛 여인(${sw.name})이 새 임프로 승계되었습니다.`;
          nextHistory = recordDayPromotionHistory(nextHistory, state.dayNumber, sw.id);
        }
      }

      logs.push({
        id: `day-${state.dayNumber}-exec-${logs.length}-${Date.now()}`,
        day: state.dayNumber,
        phase: 'day',
        publicMessage: headlineMsg,
        storytellerDetail: `${headlineMsg}${swNote}`,
      });

      const victory = checkVictoryAfterDeaths(players);
      if (victory) {
        return {
          ...state,
          phase: 'game_over',
          players,
          executedTodayPlayerId,
          onTheBlock: null,
          winner: victory.winner,
          winReason: victory.winReason,
          announcements: [headlineMsg, victory.winReason],
          logs,
          updatedAt: Date.now(),
        };
      }
    }
  } else {
    headlineMsg = '오늘 처형된 플레이어 없이 해가 저물었습니다.';
    logs.push({
      id: `day-${state.dayNumber}-noexec-${logs.length}-${Date.now()}`,
      day: state.dayNumber,
      phase: 'day',
      publicMessage: headlineMsg,
    });

    // 시장 3인 생존 무처형 승리 체크
    const alivePlayers = players.filter((p) => p.alive);
    const healthyMayor = alivePlayers.find(
      (p) => p.trueRole === 'mayor' && isPlayerHealthy(p),
    );
    if (alivePlayers.length === 3 && healthyMayor) {
      const winReason =
        '생존자 3명 상태에서 처형 없이 하루가 끝나 시장의 능력으로 선한 팀이 승리했습니다!';
      return {
        ...state,
        phase: 'game_over',
        players,
        executedTodayPlayerId: null,
        onTheBlock: null,
        winner: 'good',
        winReason,
        announcements: [headlineMsg, winReason],
        logs: [
          ...logs,
          {
            id: `day-${state.dayNumber}-mayor-${logs.length}-${Date.now()}`,
            day: state.dayNumber,
            phase: 'gameover',
            publicMessage: winReason,
          },
        ],
        updatedAt: Date.now(),
      };
    }
  }

  // 다음 밤으로 이동
  return {
    ...state,
    phase: 'night_action',
    dayNumber: state.dayNumber + 1,
    players,
    executedTodayPlayerId,
    onTheBlock: null,
    activeNomination: null,
    pendingNightActions: {},
    pendingNightResults: {},
    nightHistory: nextHistory,
    nightConfirmedIds: [],
    dayTimerEndsAt: null,
    announcements: [headlineMsg, `${state.dayNumber + 1}일차 밤이 시작됩니다.`],
    logs,
    updatedAt: Date.now(),
  };
}
