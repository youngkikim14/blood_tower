import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HelpGuide } from '@components/HelpGuide';
import { LobbyScreen } from '@components/LobbyScreen';
import { PlayerGameScreen } from '@components/PlayerGameScreen';
import { TownSquareRing } from '@components/TownSquareRing';
import { WaitingRoom } from '@components/WaitingRoom';
import { PLAYER_COUNT_DISTRIBUTION, ROLES, ROLE_LIST } from '@data/troubleBrewing';
import type {
  DeckPresetId,
  GrimoirePlayer,
  GrimoireState,
  PlayerActionEnvelope,
  PlayerActionPayload,
  PrivatePlayerState,
  PublicRoomState,
  RoleId,
} from '@domain/types';
import {
  applyPlayerAction,
  createInitialGrimoireState,
  projectPrivateStates,
  projectPublicState,
} from '@engine/hostController';
import { resolveNightPhase } from '@engine/nightResolver';
import { setupGamePlayers, validateCustomDeck } from '@engine/setup';
import {
  decodeConfigFromUrlParam,
  encodeConfigForUrl,
} from '@sync/firebaseConfig';
import {
  normalizeActionEnvelope,
  normalizePrivateState,
  normalizePublicState,
  stripUndefinedDeep,
} from '@sync/firebaseSafe';
import {
  clearSession,
  derivePlayerId,
  loadPlayerNotebook,
  savePlayerNotebook,
  saveSession,
} from '@sync/identity';
import { resolveInitialSessionForUrl, type ClocktowerRoomHook } from '@sync/useClocktowerRoom';

// React 19 act() 환경 플래그 설정
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulateRtdb<T>(raw: T): unknown {
  const cleaned = stripUndefinedDeep(raw);
  function check(val: unknown, path = 'root'): void {
    if (val === undefined) throw new Error(`undefined at ${path}`);
    if (val === null || typeof val !== 'object') return;
    if (Array.isArray(val)) {
      val.forEach((v, i) => check(v, `${path}[${i}]`));
      return;
    }
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      check(v, `${path}.${k}`);
    }
  }
  function strip(val: unknown): unknown {
    if (val === null || val === undefined) return undefined;
    if (typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      const a = val.map(strip).filter((x) => x !== undefined);
      return a.length === 0 ? undefined : a;
    }
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const n = strip(v);
      if (n !== undefined) o[k] = n;
    }
    return Object.keys(o).length === 0 ? undefined : o;
  }
  check(cleaned);
  return strip(cleaned) ?? {};
}

function rtdbPublic(state: GrimoireState): PublicRoomState {
  return normalizePublicState(
    simulateRtdb(projectPublicState(state)) as Partial<PublicRoomState>,
  );
}

function rtdbPrivates(state: GrimoireState): Record<string, PrivatePlayerState> {
  const projected = projectPrivateStates(state);
  const out: Record<string, PrivatePlayerState> = {};
  for (const [pid, priv] of Object.entries(projected)) {
    out[pid] = normalizePrivateState(simulateRtdb(priv) as Partial<PrivatePlayerState>);
  }
  return out;
}

function rtdbAction(payload: PlayerActionPayload): PlayerActionPayload {
  const env: PlayerActionEnvelope = {
    actionId: `act_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    payload,
  };
  return normalizeActionEnvelope(simulateRtdb(env) as PlayerActionEnvelope).payload;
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

function runFullGameForCount(
  playerCount: number,
  presetId: DeckPresetId,
  seed: number,
): GrimoireState {
  const rng = createSeededRng(seed);
  const roomCode = `R${String(playerCount).padStart(2, '0')}${String(seed % 10)}`;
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
        customRoles: [],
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

  // 첫날 셋업 검증 (5~6인 소규모 vs 7~15인 표준)
  if (playerCount < 7) {
    expect(grimoire.demonBluffs).toHaveLength(0);
  } else {
    expect(grimoire.demonBluffs).toHaveLength(3);
    const used = new Set<RoleId>();
    for (const p of grimoire.players) {
      used.add(p.trueRole);
      used.add(p.perceivedRole);
    }
    for (const bluff of grimoire.demonBluffs) {
      expect(used.has(bluff)).toBe(false);
    }
  }

  // 5~6인 남작 판에서 유일한 마을주민이 세탁부로 배정되지 않아야 함
  const townsfolkCount = grimoire.players.filter(
    (p) => ROLES[p.trueRole].category === 'townsfolk',
  ).length;
  const hasSpy = grimoire.players.some((p) => p.trueRole === 'spy');
  if (townsfolkCount === 1 && !hasSpy) {
    expect(grimoire.players.some((p) => p.trueRole === 'washerwoman')).toBe(false);
  }

  let steps = 0;
  const spentGhosts = new Set<string>();

  while (grimoire.phase !== 'game_over' && steps < 250) {
    steps++;
    const pub = rtdbPublic(grimoire);
    const privs = rtdbPrivates(grimoire);

    expect(pub.players).toHaveLength(playerCount);
    expect(pub.revealGrimoire).toBeNull();
    if (pub.activeNomination) {
      expect(pub.activeNomination.butlerMasterId ?? null).toBeNull();
      for (const v of Object.values(pub.activeNomination.votes)) {
        expect(v).not.toBe('pending_butler');
      }
      for (const vid of pub.activeNomination.votingOrder) {
        expect(spentGhosts.has(vid)).toBe(false);
      }
    }

    for (const p of grimoire.players) {
      const priv = privs[p.id]!;
      if (p.ghostVoteUsed) spentGhosts.add(p.id);
      if (p.trueRole === 'drunk') {
        expect(priv.perceivedRole).not.toBe('drunk');
      }
      if (playerCount < 7) {
        expect(priv.evilBrief).toBeNull();
      } else if (p.team === 'evil') {
        expect(priv.evilBrief).not.toBeNull();
      } else {
        expect(priv.evilBrief).toBeNull();
      }
      if (p.trueRole !== 'spy') {
        expect(priv.spyGrimoire).toBeNull();
      }
    }

    if (grimoire.phase === 'night_action') {
      const living = grimoire.players.filter((p) => p.alive);
      for (const p of living) {
        const prompt = privs[p.id]!.nightPrompt!;
        const livingEligible = prompt.eligibleTargetIds.filter((id) =>
          grimoire.players.some((pl) => pl.id === id && pl.alive),
        );
        const pool = livingEligible.length > 0 ? livingEligible : prompt.eligibleTargetIds;
        let targetIds: string[] = [];
        if (prompt.mode === 'pick_two_any') {
          const first = pool[Math.floor(rng() * pool.length)]!;
          const rest = prompt.eligibleTargetIds.filter((id) => id !== first);
          targetIds = [first, rest[Math.floor(rng() * rest.length)]!];
        } else if (prompt.mode === 'pick_one_any') {
          const nonSelf = pool.filter((id) => id !== p.id);
          const pick = nonSelf.length > 0 ? nonSelf : pool;
          targetIds = [pick[Math.floor(rng() * pick.length)]!];
        } else if (prompt.mode !== 'none') {
          targetIds = [pool[Math.floor(rng() * pool.length)]!];
        }
        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({
            type: 'submit_night_action',
            playerId: p.id,
            targetIds,
            noteOnly: prompt.mode === 'none',
            nightNumber: grimoire.dayNumber,
          }),
          rng,
        );
      }
      continue;
    }

    if (grimoire.phase === 'night_result') {
      for (const p of grimoire.players.filter((pl) => pl.alive)) {
        if (grimoire.phase !== 'night_result') break;
        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({
            type: 'confirm_night_result',
            playerId: p.id,
            nightNumber: grimoire.dayNumber,
          }),
          rng,
        );
      }
      continue;
    }

    if (grimoire.phase === 'day_discuss') {
      grimoire = applyPlayerAction(
        grimoire,
        rtdbAction({
          type: 'start_nomination_phase',
          playerId: hostId,
          dayNumber: grimoire.dayNumber,
        }),
        rng,
      );
      continue;
    }

    if (grimoire.phase === 'day_nomination') {
      const nominators = grimoire.players.filter((p) => p.alive && !p.nominatedToday);
      const nominees = grimoire.players.filter((p) => p.alive && !p.wasNominatedToday);
      if (nominators.length > 0 && nominees.length > 0) {
        const nominator = nominators[Math.floor(rng() * nominators.length)]!;
        const nominee = nominees[Math.floor(rng() * nominees.length)]!;
        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({
            type: 'nominate',
            playerId: nominator.id,
            nomineeId: nominee.id,
          }),
          rng,
        );
        while (grimoire.phase === 'day_voting' && grimoire.activeNomination) {
          const idx = grimoire.activeNomination.currentVoterIndex;
          const voterId = grimoire.activeNomination.votingOrder[idx]!;
          const voter = grimoire.players.find((pl) => pl.id === voterId)!;
          const vote: 'yes' | 'no' = voter.alive
            ? rng() < 0.7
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
              nomineeId: grimoire.activeNomination.nomineeId,
              voterIndex: idx,
            }),
            rng,
          );
        }
      }
      if (grimoire.phase === 'day_nomination') {
        grimoire = applyPlayerAction(
          grimoire,
          rtdbAction({
            type: 'end_day',
            playerId: hostId,
            dayNumber: grimoire.dayNumber,
          }),
          rng,
        );
      }
    }
  }

  expect(grimoire.phase).toBe('game_over');
  const finalPub = rtdbPublic(grimoire);
  expect(finalPub.revealGrimoire).not.toBeNull();
  expect(finalPub.revealGrimoire!.players).toHaveLength(playerCount);
  // 로그 ID는 모두 중복 없이 고유해야 React key 충돌이 없음
  const logIds = finalPub.revealGrimoire!.logs.map((l) => l.id);
  expect(new Set(logIds).size).toBe(logIds.length);

  return grimoire;
}

describe('최소(5인) ~ 최대(15인) 전 인원수 완주 및 경계 검증', () => {
  it('5인부터 15인까지 모든 인원수 × 4개 프리셋(88판)이 오류·데드락·보안누출 없이 완주한다', () => {
    const presets: DeckPresetId[] = [
      'active_balanced',
      'classic_intro',
      'baron_chaos',
      'random',
    ];
    for (let count = 5; count <= 15; count++) {
      for (let pIdx = 0; pIdx < presets.length; pIdx++) {
        for (let rep = 0; rep < 2; rep++) {
          const seed = count * 1000 + pIdx * 100 + rep * 13 + 7;
          const ended = runFullGameForCount(count, presets[pIdx]!, seed);
          expect(ended.winner === 'good' || ended.winner === 'evil').toBe(true);
        }
      }
    }
  }, 30000);

  it('4인 시작 및 16번째 입장은 정확히 거부되며, 5~15인 커스텀 덱 검증기가 전 인원에서 정확히 동작한다', () => {
    let state = createInitialGrimoireState('BDRY', 'p1', '친구1', '1111');
    for (let i = 2; i <= 4; i++) {
      state = applyPlayerAction(state, {
        type: 'join',
        playerId: `p${i}`,
        name: `친구${i}`,
        pin: '1111',
      });
    }
    expect(() =>
      applyPlayerAction(state, { type: 'start_game', playerId: 'p1' }),
    ).toThrow('5명에서 15명');

    for (let i = 5; i <= 15; i++) {
      state = applyPlayerAction(state, {
        type: 'join',
        playerId: `p${i}`,
        name: `친구${i}`,
        pin: '1111',
      });
    }
    expect(state.players).toHaveLength(15);

    expect(() =>
      applyPlayerAction(state, {
        type: 'join',
        playerId: 'p16',
        name: '친구16',
        pin: '1111',
      }),
    ).toThrow('최대 15명');

    // 5~15인 전 인원에서 비남작/남작 커스텀 덱 검증 확인
    const allT = ROLE_LIST.filter((r) => r.category === 'townsfolk').map((r) => r.id);
    const allO = ROLE_LIST.filter((r) => r.category === 'outsider').map((r) => r.id);
    const nonBaronM = ROLE_LIST.filter(
      (r) => r.category === 'minion' && r.id !== 'baron',
    ).map((r) => r.id);

    for (let n = 5; n <= 15; n++) {
      const dist = PLAYER_COUNT_DISTRIBUTION[n]!;
      const validNoBaron: RoleId[] = [
        ...allT.slice(0, dist.townsfolk),
        ...allO.slice(0, dist.outsiders),
        ...nonBaronM.slice(0, dist.minions),
        'imp',
      ];
      expect(validateCustomDeck(n, validNoBaron).valid).toBe(true);

      const baronO = Math.min(4, dist.outsiders + 2);
      const baronT = n - 1 - dist.minions - baronO;
      const validBaron: RoleId[] = [
        ...allT.slice(0, baronT),
        ...allO.slice(0, baronO),
        'baron',
        ...nonBaronM.slice(0, dist.minions - 1),
        'imp',
      ];
      expect(validateCustomDeck(n, validBaron).valid).toBe(true);
    }
  });

  it('5~6인 남작 커스텀 덱에서 세탁부가 유일한 마을주민일 때도 건강한 세탁부에게 거짓 쌍 대신 정직한 0명 안내를 준다', () => {
    const players = [
      makePlayer(0, 'washerwoman'),
      makePlayer(1, 'butler'),
      makePlayer(2, 'saint'),
      makePlayer(3, 'baron'),
      makePlayer(4, 'imp'),
    ];
    const night1: GrimoireState = {
      ...createInitialGrimoireState('WW5B', 'p1', '친구1', '1234'),
      phase: 'night_action',
      dayNumber: 1,
      players,
    };
    const next = resolveNightPhase(night1, () => 0.5);
    const wwCard = next.pendingNightResults.p1!.find((c) => c.title.includes('세탁부'))!;
    expect(wwCard).toBeDefined();
    expect(wwCard.headline).toContain('0명');
    expect(wwCard.referencedPlayerIds).toBeUndefined();
  });

  it('15인 최대 인원(남작 포함·미포함, 주정뱅이 포함) 셋업 시 여분 마을주민과 블러프 3개가 절대 고갈되지 않는다', () => {
    const participants = Array.from({ length: 15 }, (_, idx) => ({
      id: `p${idx + 1}`,
      name: `친구${idx + 1}`,
      pin: '1234',
      seatIndex: idx,
      connected: true,
    }));
    for (let s = 1; s <= 30; s++) {
      for (const presetId of ['active_balanced', 'baron_chaos', 'random'] as const) {
        const res = setupGamePlayers(
          participants,
          {
            presetId,
            customRoles: [],
            discussionSeconds: 600,
            allowSelfNomination: true,
          },
          createSeededRng(s * 53),
        );
        expect(res.players).toHaveLength(15);
        expect(res.demonBluffs).toHaveLength(3);
      }
    }
  });
});

describe('메모장·세션 복구·URL 초대·전반적 UI 컴포넌트 통합 검증', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('개인 메모 저장/불러오기/구버전 마이그레이션/방·유저 격리/손상 복구가 모두 정상 동작한다', () => {
    savePlayerNotebook('ROOM1', 'p1', {
      freeMemo: '1일차: 민수 세탁부 주장',
      byPlayer: {
        p2: { roleGuess: 'empath', stance: 'good', memo: '양옆 0명' },
        p3: { roleGuess: 'imp', stance: 'evil', memo: '거짓말 의심' },
      },
    });
    savePlayerNotebook('ROOM2', 'p1', {
      freeMemo: '다른 방 메모',
      byPlayer: {},
    });

    const loaded1 = loadPlayerNotebook('ROOM1', 'p1');
    expect(loaded1.freeMemo).toBe('1일차: 민수 세탁부 주장');
    expect(loaded1.byPlayer.p2?.stance).toBe('good');
    expect(loaded1.byPlayer.p3?.roleGuess).toBe('imp');
    expect(loadPlayerNotebook('ROOM2', 'p1').freeMemo).toBe('다른 방 메모');
    expect(loadPlayerNotebook('ROOM1', 'p2').freeMemo).toBe('');

    // 구버전 포맷 마이그레이션
    localStorage.setItem(
      'clocktower:notes:v1:OLD1:p1',
      JSON.stringify({ p2: { roleGuess: 'chef', memo: '0쌍 주장' } }),
    );
    const migrated = loadPlayerNotebook('OLD1', 'p1');
    expect(migrated.freeMemo).toBe('');
    expect(migrated.byPlayer.p2).toEqual({
      roleGuess: 'chef',
      stance: '',
      memo: '0쌍 주장',
    });

    // 깨진 JSON 복구
    localStorage.setItem('clocktower:notes:v1:BAD1:p1', '{broken-json');
    expect(loadPlayerNotebook('BAD1', 'p1')).toEqual({ freeMemo: '', byPlayer: {} });
  });

  it('Firebase URL 설정 인코딩/디코딩과 어제 방 세션 vs 새 QR 초대 코드 충돌 해결이 정상 동작한다', () => {
    const cfg = {
      apiKey: 'AIzaTestKey123',
      databaseURL: 'https://demo.firebasedatabase.app',
      projectId: 'demo-proj',
    };
    const encoded = encodeConfigForUrl(cfg);
    expect(decodeConfigFromUrlParam(encoded)).toEqual({
      ...cfg,
      authDomain: undefined,
      appId: undefined,
    });
    expect(decodeConfigFromUrlParam('%%%invalid%%%')).toBeNull();

    // 어제 방 ABCD 세션이 저장되어 있을 때:
    saveSession({
      roomCode: 'ABCD',
      playerId: 'p_old',
      name: '철수',
      pin: '1234',
      isHost: false,
      mode: 'firebase',
    });
    // 1) 파라미터 없는 새로고침 -> 어제 방 정상 복구
    expect(resolveInitialSessionForUrl('')?.roomCode).toBe('ABCD');
    // 2) 같은 방 QR (?room=ABCD) -> 정상 복구
    expect(resolveInitialSessionForUrl('?room=ABCD')?.roomCode).toBe('ABCD');
    // 3) 새 방 QR (?room=K7M2) -> 어제 방 무시하고 새 방 로비로 진입!
    expect(resolveInitialSessionForUrl('?room=K7M2')).toBeNull();
    clearSession();
  });

  it('PlayerGameScreen 메모 탭(자유 메모, 친구별 성향/직업/메모, 인라인 2단계 초기화) 및 밤 비밀 메모 연동이 정상 동작한다', async () => {
    let grimoire = createInitialGrimoireState('MEMO', 'p1', '방장', '1111');
    for (let i = 2; i <= 10; i++) {
      grimoire = applyPlayerAction(grimoire, {
        type: 'join',
        playerId: `p${i}`,
        name: `친구${i}`,
        pin: '1111',
      });
    }
    grimoire = applyPlayerAction(
      grimoire,
      { type: 'start_game', playerId: 'p1' },
      createSeededRng(99),
    );
    // 방장(p1)을 첫날 밤 비능력직(세탁부)로 고정해 비밀 메모 자동 기록도 검증
    const fixedPlayers = grimoire.players.map((p, idx) =>
      idx === 0
        ? { ...p, trueRole: 'washerwoman' as const, perceivedRole: 'washerwoman' as const }
        : p,
    );
    const nightState: GrimoireState = { ...grimoire, players: fixedPlayers };
    const pub = rtdbPublic(nightState);
    const priv = rtdbPrivates(nightState).p1!;

    const sentActions: PlayerActionPayload[] = [];
    const mockRoom: ClocktowerRoomHook = {
      session: {
        roomCode: 'MEMO',
        playerId: 'p1',
        name: '방장',
        pin: '1111',
        isHost: true,
        mode: 'local',
      },
      publicState: pub,
      privateState: priv,
      connected: true,
      error: null,
      busy: false,
      syncMode: 'local',
      hasFirebaseConfig: true,
      setSyncMode: vi.fn(),
      refreshFirebaseConfig: vi.fn(),
      createRoom: vi.fn(async () => undefined),
      joinRoom: vi.fn(async () => undefined),
      sendAction: vi.fn(async (payload) => {
        sentActions.push(payload);
      }),
      leaveRoom: vi.fn(async () => undefined),
      clearError: vi.fn(),
    };

    await act(async () => {
      root.render(
        <PlayerGameScreen room={mockRoom} publicState={pub} privateState={priv} />,
      );
    });

    // 1) 가림막 열기 -> 친구2 선택 -> 밤 비밀 메모 제출
    const coverBtn = container.querySelector('.secret-cover') as HTMLButtonElement;
    expect(coverBtn).not.toBeNull();
    await act(async () => {
      coverBtn.click();
    });

    const targetBtns = Array.from(
      container.querySelectorAll('.target-btn'),
    ) as HTMLButtonElement[];
    const friend2Btn = targetBtns.find((b) => b.textContent?.includes('친구2'))!;
    expect(friend2Btn).toBeDefined();
    await act(async () => {
      friend2Btn.click();
    });

    const submitNightBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('비밀 메모 남기고 밤 제출'),
    ) as HTMLButtonElement;
    expect(submitNightBtn).toBeDefined();
    await act(async () => {
      submitNightBtn.click();
    });
    expect(sentActions).toHaveLength(1);
    expect(sentActions[0]!.type).toBe('submit_night_action');

    // localStorage에 "1밤 주목" 자동 저장되었는지 확인
    expect(loadPlayerNotebook('MEMO', 'p1').byPlayer.p2?.memo).toContain('1밤 주목');

    // 2) 하단 "메모" 탭으로 이동
    const notesNavBtn = Array.from(container.querySelectorAll('.nav-tab')).find((b) =>
      b.textContent?.includes('메모'),
    ) as HTMLButtonElement;
    await act(async () => {
      notesNavBtn.click();
    });

    // 자유 메모장 입력
    const freeTextarea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(freeTextarea).not.toBeNull();
    const nativeSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      nativeSetter.call(freeTextarea, '영희가 공감인 0이라고 주장');
      freeTextarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(loadPlayerNotebook('MEMO', 'p1').freeMemo).toBe('영희가 공감인 0이라고 주장');

    // 친구별 카드에서 성향('의심') 클릭 + 추정 역할 선택
    const suspectBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === '의심',
    ) as HTMLButtonElement;
    await act(async () => {
      suspectBtn.click();
    });
    expect(loadPlayerNotebook('MEMO', 'p1').byPlayer.p1?.stance).toBe('suspect');

    // 3) 인라인 2단계 초기화 (window.confirm 없이 취소 -> 유지, 확정 -> 삭제)
    const resetTrigger = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('초기화'),
    ) as HTMLButtonElement;
    await act(async () => {
      resetTrigger.click();
    });
    const cancelReset = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === '취소',
    ) as HTMLButtonElement;
    expect(cancelReset).toBeDefined();
    await act(async () => {
      cancelReset.click();
    });
    expect(loadPlayerNotebook('MEMO', 'p1').freeMemo).toBe('영희가 공감인 0이라고 주장');

    // 다시 초기화 -> 정말 모두 지우기
    const resetTrigger2 = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('초기화'),
    ) as HTMLButtonElement;
    await act(async () => {
      resetTrigger2.click();
    });
    const confirmReset = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('정말'),
    ) as HTMLButtonElement;
    await act(async () => {
      confirmReset.click();
    });
    expect(loadPlayerNotebook('MEMO', 'p1')).toEqual({ freeMemo: '', byPlayer: {} });

    // 4) 방장 강제 진행 2단계 확인 동작 검증
    const forceTrigger = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('현재 단계 강제 다음 진행'),
    ) as HTMLButtonElement;
    await act(async () => {
      forceTrigger.click();
    });
    // 1번째 탭에서는 아직 전송되지 않아야 함!
    expect(sentActions).toHaveLength(1);
    const forceConfirm = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('정말 강제 진행하기'),
    ) as HTMLButtonElement;
    await act(async () => {
      forceConfirm.click();
    });
    expect(sentActions).toHaveLength(2);
    expect(sentActions[1]!.type).toBe('host_force_advance');
  });

  it('WaitingRoom 커스텀 덱 인원 불일치 안내, TownSquareRing 5인/15인 렌더링, HelpGuide 4탭·검색·점쟁이 설명, LobbyScreen URL 입력이 정상 동작한다', async () => {
    // 1) HelpGuide 4탭 + 검색 + 점쟁이 설명 검증
    await act(async () => {
      root.render(<HelpGuide currentRoleId="fortune_teller" currentPlayerCount={10} />);
    });
    expect(container.textContent).toContain('하수인은');

    const rolesTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) =>
      b.textContent?.includes('직업 22종'),
    ) as HTMLButtonElement;
    await act(async () => {
      rolesTab.click();
    });
    expect(container.querySelectorAll('article.role-help-card')).toHaveLength(22);

    const searchInput = container.querySelector('input') as HTMLInputElement;
    const setInput = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      setInput.call(searchInput, '점쟁이');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.querySelectorAll('article.role-help-card').length).toBeGreaterThanOrEqual(
      1,
    );
    expect(container.textContent).toContain('철수');

    // 2) TownSquareRing 5인(최소) 및 15인(최대) 렌더링 검증
    let st15 = createInitialGrimoireState('MX15', 'p1', '친구1', '1111');
    for (let i = 2; i <= 15; i++) {
      st15 = applyPlayerAction(st15, {
        type: 'join',
        playerId: `p${i}`,
        name: `친구${i}`,
        pin: '1111',
      });
    }
    const pub15 = rtdbPublic(st15);
    await act(async () => {
      root.render(
        <TownSquareRing publicState={pub15} myPlayerId="p1" timerText="10:00" />,
      );
    });
    expect(container.querySelectorAll('.seat-node')).toHaveLength(15);
    expect(container.querySelectorAll('.seat-node.compact')).toHaveLength(15);

    // 3) WaitingRoom에서 커스텀 덱 인원 불일치 시 비활성화 이유 배너가 보여야 함
    const badCustomPub: PublicRoomState = {
      ...pub15,
      settings: {
        presetId: 'custom',
        customRoles: ['washerwoman', 'empath', 'chef', 'poisoner', 'imp'], // 5개인데 15명 입장!
        discussionSeconds: 1200,
        allowSelfNomination: true,
      },
    };
    const waitingMockRoom: ClocktowerRoomHook = {
      session: {
        roomCode: 'MX15',
        playerId: 'p1',
        name: '친구1',
        pin: '1111',
        isHost: true,
        mode: 'local',
      },
      publicState: badCustomPub,
      privateState: null,
      connected: true,
      error: null,
      busy: false,
      syncMode: 'local',
      hasFirebaseConfig: true,
      setSyncMode: vi.fn(),
      refreshFirebaseConfig: vi.fn(),
      createRoom: vi.fn(async () => undefined),
      joinRoom: vi.fn(async () => undefined),
      sendAction: vi.fn(async () => undefined),
      leaveRoom: vi.fn(async () => undefined),
      clearError: vi.fn(),
    };
    await act(async () => {
      root.render(<WaitingRoom room={waitingMockRoom} publicState={badCustomPub} />);
    });
    expect(container.textContent).toContain('선택된 역할 수(5)가 참가자 수(15)와 다릅니다');

    // 4) LobbyScreen ?room=K7M2 자동 입력 확인
    window.history.replaceState({}, '', '/?room=k7m2');
    await act(async () => {
      root.render(<LobbyScreen room={waitingMockRoom} />);
    });
    const codeInput = container.querySelector('#room-code') as HTMLInputElement;
    expect(codeInput?.value).toBe('K7M2');
  });

  it('낮 지목(이미 피지목 좌석 클릭 무시), 처단자 모달 페이즈 전환 자동 닫힘, 스파이 역할표 모달, 게임 종료 화면이 정상 동작한다', async () => {
    const players = [
      makePlayer(0, 'spy'),
      makePlayer(1, 'washerwoman', { wasNominatedToday: true }),
      makePlayer(2, 'empath'),
      makePlayer(3, 'chef'),
      makePlayer(4, 'imp'),
    ];
    const dayNomState: GrimoireState = {
      ...createInitialGrimoireState('UIEX', 'p1', '친구1', '1111'),
      phase: 'day_nomination',
      dayNumber: 1,
      players,
    };
    const pubNom = rtdbPublic(dayNomState);
    const privNom = rtdbPrivates(dayNomState).p1!;

    const sent: PlayerActionPayload[] = [];
    const baseRoom: ClocktowerRoomHook = {
      session: {
        roomCode: 'UIEX',
        playerId: 'p1',
        name: '친구1',
        pin: '1111',
        isHost: true,
        mode: 'local',
      },
      publicState: pubNom,
      privateState: privNom,
      connected: true,
      error: null,
      busy: false,
      syncMode: 'local',
      hasFirebaseConfig: true,
      setSyncMode: vi.fn(),
      refreshFirebaseConfig: vi.fn(),
      createRoom: vi.fn(async () => undefined),
      joinRoom: vi.fn(async () => undefined),
      sendAction: vi.fn(async (p) => {
        sent.push(p);
      }),
      leaveRoom: vi.fn(async () => undefined),
      clearError: vi.fn(),
    };

    await act(async () => {
      root.render(
        <PlayerGameScreen room={baseRoom} publicState={pubNom} privateState={privNom} />,
      );
    });

    // 1) 스파이 전체 역할표 모달 열기/닫기 (정체 보기 먼저 탭)
    const cover = container.querySelector('.secret-cover') as HTMLButtonElement;
    await act(async () => {
      cover.click();
    });
    const spyBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('지난밤 전체 역할표 다시 보기'),
    ) as HTMLButtonElement;
    expect(spyBtn).toBeDefined();
    await act(async () => {
      spyBtn.click();
    });
    expect(container.querySelector('[aria-label="스파이 전체 역할표"]')).not.toBeNull();
    const closeSpy = Array.from(
      container.querySelectorAll('[aria-label="스파이 전체 역할표"] button'),
    ).find((b) => b.textContent === '닫기') as HTMLButtonElement;
    await act(async () => {
      closeSpy.click();
    });
    expect(container.querySelector('[aria-label="스파이 전체 역할표"]')).toBeNull();

    // 2) 마을 광장 탭 이동 -> 이미 피지목된 친구2 클릭은 무시, 친구3 클릭은 선택됨
    const squareTab = Array.from(container.querySelectorAll('.nav-tab')).find((b) =>
      b.textContent?.includes('마을 광장'),
    ) as HTMLButtonElement;
    await act(async () => {
      squareTab.click();
    });

    const seatBtns = Array.from(container.querySelectorAll('.seat-node')) as HTMLButtonElement[];
    const seat2 = seatBtns.find((b) => b.textContent?.includes('친구2'))!;
    const seat3 = seatBtns.find((b) => b.textContent?.includes('친구3'))!;
    const nomBtn = () =>
      Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('선택한 플레이어 지목하기'),
      ) as HTMLButtonElement;

    await act(async () => {
      seat2.click();
    });
    expect(nomBtn().disabled).toBe(true); // 이미 피지목된 친구2는 선택 불가!

    await act(async () => {
      seat3.click();
    });
    expect(nomBtn().disabled).toBe(false); // 친구3은 정상 선택됨!

    // 3) 처단자 모달 열었다가 페이즈가 game_over로 전환되면 모달이 자동으로 닫혀야 함
    const slayerOpenBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('처단자 공개 선언'),
    ) as HTMLButtonElement;
    await act(async () => {
      slayerOpenBtn.click();
    });
    expect(container.querySelector('[aria-label="처단자 공개 선언"]')).not.toBeNull();

    const overState: GrimoireState = {
      ...dayNomState,
      phase: 'game_over',
      winner: 'good',
      winReason: '악마가 처형되어 선한 팀이 승리했습니다!',
    };
    const pubOver = rtdbPublic(overState);
    const privOver = rtdbPrivates(overState).p1!;
    await act(async () => {
      root.render(
        <PlayerGameScreen
          room={{ ...baseRoom, publicState: pubOver, privateState: privOver }}
          publicState={pubOver}
          privateState={privOver}
        />,
      );
    });
    expect(container.querySelector('[aria-label="처단자 공개 선언"]')).toBeNull();
    expect(container.textContent).toContain('선한 팀(마을주민) 승리!');
    expect(container.textContent).toContain('전체 역할표 공개');

    // 4) 상단 바 '나가기' 버튼 -> 확인 모달 -> 방 나가기 실행 검증
    const topLeaveBtn = Array.from(container.querySelectorAll('header button')).find((b) =>
      b.textContent?.includes('나가기'),
    ) as HTMLButtonElement;
    expect(topLeaveBtn).toBeDefined();
    await act(async () => {
      topLeaveBtn.click();
    });
    const leaveDialog = container.querySelector('[aria-label="방 나가기 확인"]');
    expect(leaveDialog).not.toBeNull();
    const confirmLeaveBtn = Array.from(leaveDialog!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('방 나가기'),
    ) as HTMLButtonElement;
    await act(async () => {
      confirmLeaveBtn.click();
    });
    expect(baseRoom.leaveRoom).toHaveBeenCalledTimes(1);
  });
});
