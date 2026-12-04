import { ROLES } from '@data/troubleBrewing';
import type {
  GrimoirePlayer,
  GrimoireState,
  NightActionMode,
  NightPromptState,
  PlayerActionPayload,
  PrivatePlayerState,
  PublicRoomState,
  RoomSettings,
  SpyGrimoireEntry,
} from '@domain/types';
import {
  castSequentialVote,
  resolveEndOfDay,
  resolveSlayerAction,
  startNomination,
} from '@engine/dayResolver';
import { resolveNightPhase } from '@engine/nightResolver';
import { setupGamePlayers } from '@engine/setup';

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  presetId: 'active_balanced',
  customRoles: [],
  discussionSeconds: 600,
  allowSelfNomination: true,
};

export function createInitialGrimoireState(
  roomCode: string,
  hostId: string,
  hostName: string,
  hostPin: string,
): GrimoireState {
  return {
    roomCode,
    hostId,
    phase: 'lobby',
    dayNumber: 0,
    settings: { ...DEFAULT_ROOM_SETTINGS },
    players: [
      {
        id: hostId,
        name: hostName,
        pin: hostPin,
        seatIndex: 0,
        connected: true,
        trueRole: 'washerwoman',
        perceivedRole: 'washerwoman',
        team: 'good',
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
      },
    ],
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
    announcements: ['대기실이 열렸습니다. 친구들이 모두 입장하면 좌석 순서를 맞추고 시작하세요.'],
    logs: [],
    updatedAt: Date.now(),
  };
}

function getNightPromptForPlayer(
  state: GrimoireState,
  player: GrimoirePlayer,
): NightPromptState | null {
  if (state.phase !== 'night_action') return null;

  const isFirstNight = state.dayNumber === 1;
  const roleDef = ROLES[player.perceivedRole];
  const submission = state.pendingNightActions[player.id];
  const allIds = state.players.map((p) => p.id);
  const otherIds = allIds.filter((id) => id !== player.id);

  if (!player.alive) {
    return {
      nightNumber: state.dayNumber,
      mode: 'none',
      instruction: '당신은 사망했습니다. 생존자들이 밤 행동을 마치기를 기다리는 중입니다.',
      eligibleTargetIds: [],
      submitted: true,
      submittedTargetIds: [],
    };
  }

  const activeMode: NightActionMode = isFirstNight
    ? roleDef.firstNightAction
    : roleDef.otherNightAction;

  if (activeMode === 'none') {
    return {
      nightNumber: state.dayNumber,
      mode: 'none',
      instruction:
        '오늘 밤 의심되는 친구 1명을 비밀 메모로 남기거나 바로 넘어가세요. (골라도 아무 공격이나 능력이 일어나지 않으며, 조작 시간으로 정체가 들키지 않게 모두가 거치는 단계입니다)',
      eligibleTargetIds: otherIds,
      submitted: Boolean(submission),
      submittedTargetIds: submission?.targetIds ?? [],
    };
  }

  const eligibleTargetIds =
    activeMode === 'pick_one_other' || activeMode === 'preselect_ravenkeeper'
      ? otherIds
      : allIds;

  return {
    nightNumber: state.dayNumber,
    mode: activeMode,
    instruction: roleDef.actionInstruction ?? '대상을 선택하세요.',
    eligibleTargetIds,
    submitted: Boolean(submission),
    submittedTargetIds: submission?.targetIds ?? [],
  };
}

function toSpyGrimoire(players: readonly GrimoirePlayer[]): SpyGrimoireEntry[] {
  return [...players]
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .map((p) => ({
      playerId: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      trueRole: p.trueRole,
      perceivedRole: p.perceivedRole,
      team: p.team,
      alive: p.alive,
      poisoned: p.poisoned,
      protectedByMonk: p.protectedByMonk,
      isRedHerring: p.isRedHerring,
      ghostVoteUsed: p.ghostVoteUsed,
    }));
}

function sanitizePublicNomination(
  nom: GrimoireState['activeNomination'],
): PublicRoomState['activeNomination'] {
  if (!nom) return null;
  const maskedVotes: Record<string, 'yes' | 'no'> = {};
  for (const [pid, vote] of Object.entries(nom.votes)) {
    maskedVotes[pid] = vote === 'pending_butler' ? 'yes' : vote;
  }
  return {
    nominatorId: nom.nominatorId,
    nomineeId: nom.nomineeId,
    votingOrder: [...nom.votingOrder],
    currentVoterIndex: nom.currentVoterIndex,
    votes: maskedVotes,
    butlerMasterId: null,
    requiredVotes: nom.requiredVotes,
    finished: nom.finished,
  };
}

export function projectPublicState(state: GrimoireState): PublicRoomState {
  const ordered = [...state.players].sort((a, b) => a.seatIndex - b.seatIndex);
  return {
    roomCode: state.roomCode,
    hostId: state.hostId,
    phase: state.phase,
    dayNumber: state.dayNumber,
    settings: state.settings,
    players: ordered.map((p) => ({
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      alive: p.alive,
      ghostVoteUsed: p.ghostVoteUsed,
      connected: p.connected,
      nominatedToday: p.nominatedToday,
      wasNominatedToday: p.wasNominatedToday,
      slayerClaimed: p.slayerUsed,
    })),
    nightSubmittedIds: Object.keys(state.pendingNightActions),
    nightConfirmedIds: [...state.nightConfirmedIds],
    activeNomination: sanitizePublicNomination(state.activeNomination),
    onTheBlock: state.onTheBlock,
    dayTimerEndsAt: state.dayTimerEndsAt,
    winner: state.winner,
    winReason: state.winReason,
    announcements: [...state.announcements],
    publicLogs: state.logs.map((l) => ({
      id: l.id,
      day: l.day,
      phase: l.phase,
      message: l.publicMessage,
    })),
    revealGrimoire:
      state.phase === 'game_over'
        ? {
            players: toSpyGrimoire(ordered),
            demonBluffs: [...state.demonBluffs],
            logs: [...state.logs],
          }
        : null,
    updatedAt: state.updatedAt,
  };
}

export function projectPrivateStates(
  state: GrimoireState,
): Record<string, PrivatePlayerState> {
  const map: Record<string, PrivatePlayerState> = {};
  const demon =
    state.players.find(
      (p) => p.alive && ROLES[p.trueRole].category === 'demon',
    ) ?? state.players.find((p) => ROLES[p.trueRole].category === 'demon');
  const minions = state.players.filter((p) => ROLES[p.trueRole].category === 'minion');
  const standardEvilKnown = state.players.length >= 7;

  for (const p of state.players) {
    let evilBrief: PrivatePlayerState['evilBrief'] = null;
    if (state.phase !== 'lobby' && p.team === 'evil' && standardEvilKnown) {
      evilBrief = {
        demonId: demon?.id ?? null,
        minionIds: minions.map((m) => m.id),
        bluffRoles: ROLES[p.trueRole].category === 'demon' ? [...state.demonBluffs] : [],
      };
    }

    const canSeeSpyGrimoire =
      state.phase !== 'lobby' &&
      p.trueRole === 'spy' &&
      !p.poisoned &&
      state.phase !== 'night_action';

    map[p.id] = {
      playerId: p.id,
      perceivedRole: p.perceivedRole,
      alive: p.alive,
      ghostVoteUsed: p.ghostVoteUsed,
      slayerUsed: p.slayerUsed,
      butlerMasterId: p.butlerMasterId,
      evilBrief,
      nightPrompt: getNightPromptForPlayer(state, p),
      nightResults:
        state.phase === 'night_result' ? [...(state.pendingNightResults[p.id] ?? [])] : [],
      nightHistory: [...(state.nightHistory?.[p.id] ?? [])],
      nightConfirmed: state.nightConfirmedIds.includes(p.id),
      spyGrimoire: canSeeSpyGrimoire ? toSpyGrimoire(state.players) : null,
      updatedAt: state.updatedAt,
    };
  }
  return map;
}

function areAllLivingSubmitted(state: GrimoireState): boolean {
  const living = state.players.filter((p) => p.alive);
  return living.every((p) => Boolean(state.pendingNightActions[p.id]));
}

function areAllLivingConfirmed(state: GrimoireState): boolean {
  const living = state.players.filter((p) => p.alive);
  return living.every((p) => state.nightConfirmedIds.includes(p.id));
}

export function applyPlayerAction(
  state: GrimoireState,
  action: PlayerActionPayload,
  rng: () => number = Math.random,
): GrimoireState {
  switch (action.type) {
    case 'join': {
      const trimmed = action.name.trim();
      if (!trimmed) throw new Error('닉네임을 입력하세요.');

      const existing = state.players.find(
        (p) =>
          p.id === action.playerId ||
          (p.name === trimmed && p.pin === action.pin),
      );
      if (existing) {
        return {
          ...state,
          players: state.players.map((p) =>
            p.id === existing.id ? { ...p, connected: true } : p,
          ),
          updatedAt: Date.now(),
        };
      }
      const sameName = state.players.find((p) => p.name === trimmed);
      if (sameName) {
        throw new Error('이미 사용 중인 닉네임입니다. 재입장이라면 PIN 번호를 확인하세요.');
      }
      if (state.phase !== 'lobby') {
        throw new Error('이미 게임이 시작되어 새 플레이어가 입장할 수 없습니다.');
      }
      if (state.players.length >= 15) {
        throw new Error('최대 15명까지만 입장할 수 있습니다.');
      }
      const nextPlayer: GrimoirePlayer = {
        id: action.playerId,
        name: trimmed,
        pin: action.pin,
        seatIndex: state.players.length,
        connected: true,
        trueRole: 'washerwoman',
        perceivedRole: 'washerwoman',
        team: 'good',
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
      return {
        ...state,
        players: [...state.players, nextPlayer],
        updatedAt: Date.now(),
      };
    }

    case 'leave_lobby': {
      if (state.phase !== 'lobby' || action.playerId === state.hostId) {
        return state;
      }
      const filtered = state.players
        .filter((p) => p.id !== action.playerId)
        .map((p, idx) => ({ ...p, seatIndex: idx }));
      return {
        ...state,
        players: filtered,
        updatedAt: Date.now(),
      };
    }

    case 'reorder_seats': {
      if (action.playerId !== state.hostId || state.phase !== 'lobby') {
        throw new Error('방장만 대기실에서 좌석을 정렬할 수 있습니다.');
      }
      const byId = new Map(state.players.map((p) => [p.id, p]));
      const reordered: GrimoirePlayer[] = [];
      action.orderedIds.forEach((id, idx) => {
        const pl = byId.get(id);
        if (pl) {
          reordered.push({ ...pl, seatIndex: idx });
        }
      });
      if (reordered.length !== state.players.length) {
        throw new Error('좌석 목록이 올바르지 않습니다.');
      }
      return {
        ...state,
        players: reordered,
        updatedAt: Date.now(),
      };
    }

    case 'update_settings': {
      if (action.playerId !== state.hostId || state.phase !== 'lobby') {
        throw new Error('방장만 설정을 변경할 수 있습니다.');
      }
      return {
        ...state,
        settings: { ...state.settings, ...action.settings },
        updatedAt: Date.now(),
      };
    }

    case 'start_game': {
      if (action.playerId !== state.hostId || state.phase !== 'lobby') {
        throw new Error('방장만 게임을 시작할 수 있습니다.');
      }
      if (state.players.length < 5 || state.players.length > 15) {
        throw new Error('게임은 5명에서 15명 사이일 때 시작할 수 있습니다.');
      }
      const { players, demonBluffs } = setupGamePlayers(
        state.players.map((p) => ({
          id: p.id,
          name: p.name,
          pin: p.pin,
          seatIndex: p.seatIndex,
          connected: p.connected,
        })),
        state.settings,
        rng,
      );
      return {
        ...state,
        phase: 'night_action',
        dayNumber: 1,
        players,
        demonBluffs,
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
        announcements: ['1일차 밤이 시작되었습니다. 자신의 역할을 확인하고 밤 행동을 진행하세요.'],
        logs: [
          {
            id: `setup-${Date.now()}`,
            day: 1,
            phase: 'setup',
            publicMessage: `${players.length}인 게임이 시작되었습니다.`,
            storytellerDetail: players
              .map(
                (p) =>
                  `${p.name}: ${ROLES[p.trueRole].nameKo}${
                    p.trueRole === 'drunk'
                      ? `(자각: ${ROLES[p.perceivedRole].nameKo})`
                      : ''
                  }`,
              )
              .join(' / '),
          },
        ],
        updatedAt: Date.now(),
      };
    }

    case 'submit_night_action': {
      if (state.phase !== 'night_action') return state;
      if (action.nightNumber !== undefined && action.nightNumber !== state.dayNumber) {
        return state;
      }
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player || !player.alive) return state;

      const prompt = getNightPromptForPlayer(state, player);
      const eligibleSet = new Set(prompt?.eligibleTargetIds ?? []);
      const uniqueValidTargets: string[] = [];
      for (const tid of action.targetIds ?? []) {
        if (eligibleSet.has(tid) && !uniqueValidTargets.includes(tid)) {
          uniqueValidTargets.push(tid);
        }
      }

      if (prompt) {
        if (prompt.mode === 'pick_two_any' && uniqueValidTargets.length < 2) {
          throw new Error('서로 다른 2명을 선택해야 합니다.');
        }
        if (
          (prompt.mode === 'pick_one_any' ||
            prompt.mode === 'pick_one_other' ||
            prompt.mode === 'preselect_ravenkeeper') &&
          uniqueValidTargets.length < 1
        ) {
          throw new Error('유효한 대상 1명을 선택해야 합니다.');
        }
      }

      const normalizedTargets =
        prompt?.mode === 'pick_two_any'
          ? uniqueValidTargets.slice(0, 2)
          : uniqueValidTargets.slice(0, 1);

      const nextState: GrimoireState = {
        ...state,
        pendingNightActions: {
          ...state.pendingNightActions,
          [action.playerId]: {
            playerId: action.playerId,
            nightNumber: state.dayNumber,
            targetIds: normalizedTargets,
            noteOnly: prompt?.mode === 'none' || action.noteOnly,
            submittedAt: Date.now(),
          },
        },
        updatedAt: Date.now(),
      };

      if (areAllLivingSubmitted(nextState)) {
        return resolveNightPhase(nextState, rng);
      }
      return nextState;
    }

    case 'confirm_night_result': {
      if (state.phase !== 'night_result') return state;
      if (action.nightNumber !== undefined && action.nightNumber !== state.dayNumber) {
        return state;
      }
      if (state.nightConfirmedIds.includes(action.playerId)) return state;

      const nextConfirmed = [...state.nightConfirmedIds, action.playerId];
      const nextState: GrimoireState = {
        ...state,
        nightConfirmedIds: nextConfirmed,
        updatedAt: Date.now(),
      };

      if (areAllLivingConfirmed(nextState)) {
        return {
          ...nextState,
          phase: 'day_discuss',
          dayTimerEndsAt: Date.now() + nextState.settings.discussionSeconds * 1000,
          updatedAt: Date.now(),
        };
      }
      return nextState;
    }

    case 'start_nomination_phase': {
      if (action.playerId !== state.hostId) {
        throw new Error('방장만 지목 단계를 열 수 있습니다.');
      }
      if (state.phase !== 'day_discuss') return state;
      if (action.dayNumber !== undefined && action.dayNumber !== state.dayNumber) {
        return state;
      }
      return {
        ...state,
        phase: 'day_nomination',
        dayTimerEndsAt: null,
        announcements: ['지목과 처형 투표 단계가 시작되었습니다.'],
        updatedAt: Date.now(),
      };
    }

    case 'nominate': {
      return startNomination(state, action.playerId, action.nomineeId, rng);
    }

    case 'cast_vote': {
      if (state.phase !== 'day_voting' || !state.activeNomination) {
        if (action.nomineeId !== undefined || action.voterIndex !== undefined) {
          return state;
        }
        return castSequentialVote(state, action.playerId, action.vote);
      }
      if (
        (action.nomineeId !== undefined &&
          action.nomineeId !== state.activeNomination.nomineeId) ||
        (action.voterIndex !== undefined &&
          action.voterIndex !== state.activeNomination.currentVoterIndex)
      ) {
        return state;
      }
      return castSequentialVote(state, action.playerId, action.vote);
    }

    case 'use_slayer': {
      return resolveSlayerAction(state, action.playerId, action.targetId, rng);
    }

    case 'end_day': {
      if (action.playerId !== state.hostId) {
        throw new Error('방장만 오늘 낮을 마감할 수 있습니다.');
      }
      if (action.dayNumber !== undefined && action.dayNumber !== state.dayNumber) {
        return state;
      }
      return resolveEndOfDay(state);
    }

    case 'host_force_advance': {
      if (action.playerId !== state.hostId) {
        throw new Error('방장 권한이 필요합니다.');
      }
      if (state.phase === 'night_action') {
        const filled = { ...state.pendingNightActions };
        const playerById = new Map(state.players.map((pl) => [pl.id, pl]));
        for (const p of state.players) {
          if (p.alive && !filled[p.id]) {
            const prompt = getNightPromptForPlayer(state, p);
            let defaultTargets: string[] = [];
            if (prompt && prompt.eligibleTargetIds.length > 0 && prompt.mode !== 'none') {
              const livingEligible = prompt.eligibleTargetIds.filter(
                (id) => playerById.get(id)?.alive,
              );
              const livingNonSelf = livingEligible.filter((id) => id !== p.id);
              const livingGoodNonSelf = livingNonSelf.filter(
                (id) => playerById.get(id)?.team === 'good',
              );

              if (prompt.mode === 'pick_two_any' && prompt.eligibleTargetIds.length >= 2) {
                const preferred =
                  livingNonSelf.length >= 2
                    ? livingNonSelf
                    : livingEligible.length >= 2
                      ? livingEligible
                      : prompt.eligibleTargetIds;
                defaultTargets = preferred.slice(0, 2);
              } else if (prompt.mode === 'pick_one_any') {
                // 임프/독살범이 0번 좌석일 때 자결·자독하거나 아군을 노리는 사고 방지
                const preferred =
                  p.team === 'evil' && livingGoodNonSelf.length > 0
                    ? livingGoodNonSelf
                    : livingNonSelf.length > 0
                      ? livingNonSelf
                      : livingEligible.length > 0
                        ? livingEligible
                        : prompt.eligibleTargetIds;
                defaultTargets = [preferred[0]!];
              } else {
                const preferred =
                  livingEligible.length > 0 ? livingEligible : prompt.eligibleTargetIds;
                defaultTargets = [preferred[0]!];
              }
            }
            filled[p.id] = {
              playerId: p.id,
              nightNumber: state.dayNumber,
              targetIds: defaultTargets,
              noteOnly: prompt?.mode === 'none',
              submittedAt: Date.now(),
            };
          }
        }
        return resolveNightPhase(
          { ...state, pendingNightActions: filled },
          rng,
        );
      }
      if (state.phase === 'night_result') {
        return {
          ...state,
          phase: 'day_discuss',
          dayTimerEndsAt: Date.now() + state.settings.discussionSeconds * 1000,
          updatedAt: Date.now(),
        };
      }
      if (state.phase === 'day_voting' && state.activeNomination) {
        const curId =
          state.activeNomination.votingOrder[state.activeNomination.currentVoterIndex];
        if (curId) {
          return castSequentialVote(state, curId, 'no');
        }
      }
      if (state.phase === 'day_discuss') {
        return {
          ...state,
          phase: 'day_nomination',
          dayTimerEndsAt: null,
          updatedAt: Date.now(),
        };
      }
      if (state.phase === 'day_nomination') {
        return resolveEndOfDay(state);
      }
      return state;
    }

    case 'reset_to_lobby': {
      if (action.playerId !== state.hostId) {
        throw new Error('방장만 새 게임을 준비할 수 있습니다.');
      }
      return {
        ...state,
        phase: 'lobby',
        dayNumber: 0,
        players: state.players
          .sort((a, b) => a.seatIndex - b.seatIndex)
          .map((p, idx) => ({
            ...p,
            seatIndex: idx,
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
          })),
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
        announcements: ['새 판을 준비 중입니다. 좌석과 덱을 확인한 뒤 시작하세요.'],
        logs: [],
        updatedAt: Date.now(),
      };
    }

    default:
      return state;
  }
}
