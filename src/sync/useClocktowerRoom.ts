import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  GrimoireState,
  PlayerActionEnvelope,
  PlayerActionPayload,
  PrivatePlayerState,
  PublicRoomState,
} from '@domain/types';
import {
  applyPlayerAction,
  createInitialGrimoireState,
  projectPrivateStates,
  projectPublicState,
} from '@engine/hostController';
import {
  loadFirebaseConfig,
  type FirebaseClientConfig,
} from '@sync/firebaseConfig';
import { FirebaseTransport } from '@sync/firebaseTransport';
import {
  clearSession,
  derivePlayerId,
  generateRoomCode,
  loadHostGrimoire,
  loadSession,
  saveHostGrimoire,
  saveSession,
  type StoredSession,
} from '@sync/identity';
import { LocalBroadcastTransport } from '@sync/localTransport';
import type { RoomTransport } from '@sync/transport';

export interface ClocktowerRoomHook {
  session: StoredSession | null;
  publicState: PublicRoomState | null;
  privateState: PrivatePlayerState | null;
  connected: boolean;
  error: string | null;
  busy: boolean;
  syncMode: 'firebase' | 'local';
  hasFirebaseConfig: boolean;
  setSyncMode: (mode: 'firebase' | 'local') => void;
  refreshFirebaseConfig: () => void;
  createRoom: (name: string, pin: string) => Promise<void>;
  joinRoom: (roomCode: string, name: string, pin: string) => Promise<void>;
  sendAction: (payload: PlayerActionPayload) => Promise<void>;
  leaveRoom: () => Promise<void>;
  clearError: () => void;
}

function makeActionId(playerId: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${Date.now()}_${playerId}_${rand}`;
}

export function resolveInitialSessionForUrl(search: string): StoredSession | null {
  const saved = loadSession();
  if (!saved) return null;
  const params = new URLSearchParams(search);
  const urlRoom = params
    .get('room')
    ?.trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  // 다른 방의 초대 QR/링크로 들어왔다면 이전 방 세션을 덮어쓰지 않고 새 방 입장 화면을 열어줌
  if (urlRoom && urlRoom !== saved.roomCode) {
    clearSession();
    return null;
  }
  return saved;
}

export function useClocktowerRoom(): ClocktowerRoomHook {
  const initialMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mode') === 'local'
      ? 'local'
      : 'firebase';

  const [syncMode, setSyncMode] = useState<'firebase' | 'local'>(initialMode);
  const [firebaseCfg, setFirebaseCfg] = useState<FirebaseClientConfig | null>(() =>
    loadFirebaseConfig(),
  );
  const [session, setSession] = useState<StoredSession | null>(() =>
    resolveInitialSessionForUrl(typeof window !== 'undefined' ? window.location.search : ''),
  );
  const [publicState, setPublicState] = useState<PublicRoomState | null>(null);
  const [privateState, setPrivateState] = useState<PrivatePlayerState | null>(null);
  const [connected, setConnected] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const transportRef = useRef<RoomTransport | null>(null);
  const hostGrimoireRef = useRef<GrimoireState | null>(null);
  const hostQueueRef = useRef<Promise<void>>(Promise.resolve());

  const refreshFirebaseConfig = useCallback(() => {
    setFirebaseCfg(loadFirebaseConfig());
  }, []);

  const buildTransport = useCallback(
    (mode: 'firebase' | 'local'): RoomTransport => {
      if (mode === 'local') {
        return new LocalBroadcastTransport();
      }
      const cfg = loadFirebaseConfig();
      if (!cfg) {
        throw new Error('Firebase 설정이 필요합니다.');
      }
      return new FirebaseTransport(cfg);
    },
    [],
  );

  // 방장 기기 화면 꺼짐 방지 (WakeLock API)
  useEffect(() => {
    if (!session?.isHost) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && document.visibilityState === 'visible') {
          sentinel = await nav.wakeLock.request('screen');
        }
      } catch {
        // 지원하지 않거나 거부된 경우 무시
      }
    };
    void requestWakeLock();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release();
    };
  }, [session?.isHost]);

  const enqueueHostAction = useCallback(
    (roomCode: string, payload: PlayerActionPayload, actionId?: string) => {
      hostQueueRef.current = hostQueueRef.current
        .then(async () => {
          const current = hostGrimoireRef.current;
          const transport = transportRef.current;
          if (!current || !transport) return;

          try {
            const next = applyPlayerAction(current, payload);
            hostGrimoireRef.current = next;
            saveHostGrimoire(roomCode, next);
            await transport.publishHostSnapshot(
              roomCode,
              projectPublicState(next),
              projectPrivateStates(next),
            );
          } catch (err) {
            if (payload.playerId === current.hostId) {
              setError(err instanceof Error ? err.message : '요청을 처리하지 못했습니다.');
            }
          } finally {
            if (actionId) {
              await transport.clearAction(roomCode, actionId).catch(() => undefined);
            }
          }
        })
        .catch(() => undefined);
    },
    [],
  );

  // 활성 세션 구독 및 방장 복구
  useEffect(() => {
    if (!session) {
      transportRef.current?.destroy();
      transportRef.current = null;
      setPublicState(null);
      setPrivateState(null);
      return;
    }

    let transport: RoomTransport;
    try {
      transport = buildTransport(session.mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : '연결 초기화 실패');
      return;
    }
    transportRef.current = transport;

    const unsubConn = transport.subscribeConnection?.(setConnected);
    const unsubPub = transport.subscribePublic(session.roomCode, setPublicState);
    const unsubPriv = transport.subscribePrivate(
      session.roomCode,
      session.playerId,
      setPrivateState,
    );

    let unsubActions: (() => void) | undefined;
    if (session.isHost) {
      const recovered = loadHostGrimoire(session.roomCode);
      if (recovered) {
        const normalizedRecovered: GrimoireState = {
          ...recovered,
          nightHistory: recovered.nightHistory ?? {},
          pendingNightActions: recovered.pendingNightActions ?? {},
          pendingNightResults: recovered.pendingNightResults ?? {},
          nightConfirmedIds: recovered.nightConfirmedIds ?? [],
          announcements: recovered.announcements ?? [],
          logs: recovered.logs ?? [],
        };
        hostGrimoireRef.current = normalizedRecovered;
        void transport.publishHostSnapshot(
          session.roomCode,
          projectPublicState(normalizedRecovered),
          projectPrivateStates(normalizedRecovered),
        );
      }
      unsubActions = transport.subscribeActions(session.roomCode, (envelope) => {
        enqueueHostAction(session.roomCode, envelope.payload, envelope.actionId);
      });
    }

    return () => {
      unsubConn?.();
      unsubPub();
      unsubPriv();
      unsubActions?.();
      transport.destroy();
      transportRef.current = null;
    };
  }, [session, buildTransport, enqueueHostAction]);

  const createRoom = useCallback(
    async (name: string, pin: string) => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        setError('닉네임을 입력하세요.');
        return;
      }
      if (!/^\d{4}$/.test(pin)) {
        setError('재입장용 4자리 숫자 PIN을 입력하세요.');
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const transport = buildTransport(syncMode);
        let code = generateRoomCode();
        for (let i = 0; i < 5; i++) {
          const exists = await transport.checkRoomExists(code);
          if (!exists) break;
          code = generateRoomCode();
        }
        const hostId = derivePlayerId(code, trimmedName, pin);
        const initial = createInitialGrimoireState(code, hostId, trimmedName, pin);
        hostGrimoireRef.current = initial;
        saveHostGrimoire(code, initial);

        await transport.createRoom(
          code,
          projectPublicState(initial),
          projectPrivateStates(initial),
        );
        transport.destroy();

        const nextSession: StoredSession = {
          roomCode: code,
          playerId: hostId,
          name: trimmedName,
          pin,
          isHost: true,
          mode: syncMode,
        };
        saveSession(nextSession);
        setSession(nextSession);
      } catch (err) {
        setError(err instanceof Error ? err.message : '방 생성에 실패했습니다.');
      } finally {
        setBusy(false);
      }
    },
    [syncMode, buildTransport],
  );

  const joinRoom = useCallback(
    async (rawCode: string, name: string, pin: string) => {
      const code = rawCode.trim().toUpperCase();
      const trimmedName = name.trim();
      if (!/^[A-Z0-9]{4}$/.test(code)) {
        setError('4자리 방 코드를 입력하세요.');
        return;
      }
      if (!trimmedName) {
        setError('닉네임을 입력하세요.');
        return;
      }
      if (!/^\d{4}$/.test(pin)) {
        setError('재입장용 4자리 숫자 PIN을 입력하세요.');
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const transport = buildTransport(syncMode);
        const exists = await transport.checkRoomExists(code);
        if (!exists) {
          transport.destroy();
          setError('존재하지 않는 방 코드입니다.');
          return;
        }

        // 현재 공개 상태 1회 조회하여 닉네임 중복/게임 시작/정원 여부 선검증
        const currentPublic = await new Promise<PublicRoomState | null>((resolve) => {
          const timer = setTimeout(() => resolve(null), 5000);
          const unsub = transport.subscribePublic(code, (st) => {
            clearTimeout(timer);
            unsub();
            resolve(st);
          });
        });

        const playerId = derivePlayerId(code, trimmedName, pin);
        if (currentPublic) {
          const existingSameId = currentPublic.players.find((p) => p.id === playerId);
          const existingSameName = currentPublic.players.find(
            (p) => p.name === trimmedName,
          );
          if (existingSameName && !existingSameId) {
            transport.destroy();
            setError('이미 사용 중인 닉네임이거나 PIN이 일치하지 않습니다.');
            return;
          }
          if (currentPublic.phase !== 'lobby' && !existingSameId) {
            transport.destroy();
            setError('이미 게임이 시작되었습니다. 기존 참가자라면 이름과 PIN을 정확히 입력하세요.');
            return;
          }
          if (currentPublic.players.length >= 15 && !existingSameId) {
            transport.destroy();
            setError('최대 15명까지만 입장할 수 있습니다.');
            return;
          }
        }

        const isHostRecover =
          currentPublic?.hostId === playerId && Boolean(loadHostGrimoire(code));

        if (!isHostRecover) {
          const envelope: PlayerActionEnvelope = {
            actionId: makeActionId(playerId),
            createdAt: Date.now(),
            payload: { type: 'join', playerId, name: trimmedName, pin },
          };
          await transport.submitAction(code, envelope);
        }
        transport.destroy();

        const nextSession: StoredSession = {
          roomCode: code,
          playerId,
          name: trimmedName,
          pin,
          isHost: isHostRecover,
          mode: syncMode,
        };
        saveSession(nextSession);
        setSession(nextSession);
      } catch (err) {
        setError(err instanceof Error ? err.message : '방 입장에 실패했습니다.');
      } finally {
        setBusy(false);
      }
    },
    [syncMode, buildTransport],
  );

  const sendAction = useCallback(
    async (payload: PlayerActionPayload) => {
      if (!session || !transportRef.current) return;
      setError(null);
      if (session.isHost) {
        enqueueHostAction(session.roomCode, payload);
        return;
      }
      const envelope: PlayerActionEnvelope = {
        actionId: makeActionId(session.playerId),
        createdAt: Date.now(),
        payload,
      };
      try {
        await transportRef.current.submitAction(session.roomCode, envelope);
      } catch (err) {
        setError(err instanceof Error ? err.message : '행동 전송 실패');
      }
    },
    [session, enqueueHostAction],
  );

  const leaveRoom = useCallback(async () => {
    if (session && transportRef.current && publicState?.phase === 'lobby') {
      if (!session.isHost) {
        const submitPromise = transportRef.current
          .submitAction(session.roomCode, {
            actionId: makeActionId(session.playerId),
            createdAt: Date.now(),
            payload: { type: 'leave_lobby', playerId: session.playerId },
          })
          .catch(() => undefined);
        const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, 800));
        await Promise.race([submitPromise, timeoutPromise]);
      }
    }
    clearSession();
    hostGrimoireRef.current = null;
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        const nextSearch = url.searchParams.toString();
        window.history.replaceState(
          {},
          '',
          `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`,
        );
      }
    }
    setSession(null);
    setError(null);
  }, [session, publicState?.phase]);

  const clearError = useCallback(() => setError(null), []);

  return {
    session,
    publicState,
    privateState,
    connected,
    error,
    busy,
    syncMode,
    hasFirebaseConfig: Boolean(firebaseCfg),
    setSyncMode,
    refreshFirebaseConfig,
    createRoom,
    joinRoom,
    sendAction,
    leaveRoom,
    clearError,
  };
}
