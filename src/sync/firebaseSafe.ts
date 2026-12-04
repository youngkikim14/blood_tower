import type {
  GameLogEntry,
  NightHistoryRound,
  NightInfoCard,
  NominationSession,
  PlayerActionEnvelope,
  PlayerActionPayload,
  PrivatePlayerState,
  PublicRoomState,
  RoleId,
  RoomSettings,
  SpyGrimoireEntry,
} from '@domain/types';

/**
 * Firebase Realtime Database는 객체 내부에 `undefined`가 포함되면 쓰기에 실패합니다.
 * 쓰기 전 재귀적으로 `undefined` 프로퍼티를 제거합니다.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefinedDeep(v);
    }
  }
  return out as T;
}

function asArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (val && typeof val === 'object') {
    return Object.values(val as Record<string, T>);
  }
  return [];
}

function normalizeNightInfoCard(raw: Partial<NightInfoCard>): NightInfoCard {
  return {
    title: raw.title ?? '',
    headline: raw.headline ?? '',
    detail: raw.detail ?? '',
    ...(raw.referencedPlayerIds
      ? { referencedPlayerIds: asArray(raw.referencedPlayerIds) }
      : {}),
    ...(raw.referencedRoles ? { referencedRoles: asArray(raw.referencedRoles) } : {}),
    ...(raw.isEvilAlert !== undefined ? { isEvilAlert: raw.isEvilAlert } : {}),
  };
}

function normalizeSettings(raw: Partial<RoomSettings> | undefined): RoomSettings {
  return {
    presetId: raw?.presetId ?? 'active_balanced',
    customRoles: asArray(raw?.customRoles),
    discussionSeconds: raw?.discussionSeconds ?? 600,
    allowSelfNomination: raw?.allowSelfNomination ?? true,
  };
}

function normalizeNomination(
  raw: Partial<NominationSession> | null | undefined,
): NominationSession | null {
  if (!raw || !raw.nomineeId || !raw.nominatorId) return null;
  return {
    nominatorId: raw.nominatorId,
    nomineeId: raw.nomineeId,
    votingOrder: asArray(raw.votingOrder),
    currentVoterIndex: raw.currentVoterIndex ?? 0,
    votes: raw.votes ? { ...raw.votes } : {},
    butlerMasterId: raw.butlerMasterId ?? null,
    requiredVotes: raw.requiredVotes ?? 1,
    finished: Boolean(raw.finished),
  };
}

/**
 * Firebase Realtime Database는 빈 배열(`[]`), 빈 객체(`{}`), `null`을 생략하여 반환합니다.
 * 클라이언트에서 읽을 때 누락된 필드를 안전한 기본값으로 복원합니다.
 */
export function normalizePublicState(
  raw: Partial<PublicRoomState>,
): PublicRoomState {
  const reveal = raw.revealGrimoire
    ? {
        players: asArray<SpyGrimoireEntry>(raw.revealGrimoire.players).sort(
          (a, b) => a.seatIndex - b.seatIndex,
        ),
        demonBluffs: asArray<RoleId>(raw.revealGrimoire.demonBluffs),
        logs: asArray<GameLogEntry>(raw.revealGrimoire.logs),
      }
    : null;

  return {
    roomCode: raw.roomCode ?? '',
    hostId: raw.hostId ?? '',
    phase: raw.phase ?? 'lobby',
    dayNumber: raw.dayNumber ?? 0,
    settings: normalizeSettings(raw.settings),
    players: asArray<PublicRoomState['players'][number]>(raw.players).sort(
      (a, b) => a.seatIndex - b.seatIndex,
    ),
    nightSubmittedIds: asArray(raw.nightSubmittedIds),
    nightConfirmedIds: asArray(raw.nightConfirmedIds),
    activeNomination: normalizeNomination(raw.activeNomination),
    onTheBlock: raw.onTheBlock ?? null,
    dayTimerEndsAt: raw.dayTimerEndsAt ?? null,
    winner: raw.winner ?? null,
    winReason: raw.winReason ?? null,
    announcements: asArray(raw.announcements),
    publicLogs: asArray(raw.publicLogs),
    revealGrimoire: reveal,
    updatedAt: raw.updatedAt ?? Date.now(),
  };
}

export function normalizePrivateState(
  raw: Partial<PrivatePlayerState>,
): PrivatePlayerState {
  const rawHistory = asArray<Partial<NightHistoryRound>>(raw.nightHistory);
  return {
    playerId: raw.playerId ?? '',
    perceivedRole: raw.perceivedRole ?? 'washerwoman',
    alive: raw.alive ?? true,
    ghostVoteUsed: Boolean(raw.ghostVoteUsed),
    slayerUsed: Boolean(raw.slayerUsed),
    butlerMasterId: raw.butlerMasterId ?? null,
    evilBrief: raw.evilBrief
      ? {
          demonId: raw.evilBrief.demonId ?? null,
          minionIds: asArray(raw.evilBrief.minionIds),
          bluffRoles: asArray(raw.evilBrief.bluffRoles),
        }
      : null,
    nightPrompt: raw.nightPrompt
      ? {
          nightNumber: raw.nightPrompt.nightNumber ?? 1,
          mode: raw.nightPrompt.mode ?? 'none',
          instruction: raw.nightPrompt.instruction ?? '',
          eligibleTargetIds: asArray(raw.nightPrompt.eligibleTargetIds),
          submitted: Boolean(raw.nightPrompt.submitted),
          submittedTargetIds: asArray(raw.nightPrompt.submittedTargetIds),
        }
      : null,
    nightResults: asArray<Partial<NightInfoCard>>(raw.nightResults).map(
      normalizeNightInfoCard,
    ),
    nightHistory: rawHistory.map((round) => ({
      nightNumber: round.nightNumber ?? 1,
      cards: asArray<Partial<NightInfoCard>>(round.cards).map(
        normalizeNightInfoCard,
      ),
    })),
    nightConfirmed: Boolean(raw.nightConfirmed),
    spyGrimoire: raw.spyGrimoire
      ? asArray<SpyGrimoireEntry>(raw.spyGrimoire).sort(
          (a, b) => a.seatIndex - b.seatIndex,
        )
      : null,
    updatedAt: raw.updatedAt ?? Date.now(),
  };
}

export function normalizeActionEnvelope(
  raw: PlayerActionEnvelope,
): PlayerActionEnvelope {
  if (!raw || !raw.payload) return raw;
  const payload = raw.payload as PlayerActionPayload;
  if (payload.type === 'submit_night_action') {
    return {
      ...raw,
      payload: {
        ...payload,
        targetIds: asArray(payload.targetIds),
      },
    };
  }
  if (payload.type === 'reorder_seats') {
    return {
      ...raw,
      payload: {
        ...payload,
        orderedIds: asArray(payload.orderedIds),
      },
    };
  }
  if (payload.type === 'update_settings') {
    const rawSettings = payload.settings ?? {};
    return {
      ...raw,
      payload: {
        ...payload,
        settings: {
          ...rawSettings,
          ...(rawSettings.customRoles !== undefined
            ? { customRoles: asArray(rawSettings.customRoles) }
            : {}),
        },
      },
    };
  }
  return raw;
}
