import type {
  PlayerActionEnvelope,
  PrivatePlayerState,
  PublicRoomState,
} from '@domain/types';
import type { FirebaseClientConfig } from '@sync/firebaseConfig';
import {
  normalizeActionEnvelope,
  normalizePrivateState,
  normalizePublicState,
  stripUndefinedDeep,
} from '@sync/firebaseSafe';
import type { RoomTransport } from '@sync/transport';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  get,
  getDatabase,
  onChildAdded,
  onValue,
  ref,
  remove,
  set,
  update,
  type Database,
} from 'firebase/database';

function getOrCreateApp(config: FirebaseClientConfig): FirebaseApp {
  const existing = getApps().find((a) => a.name === 'clocktower');
  if (existing) return existing;
  return initializeApp(config, 'clocktower');
}

export class FirebaseTransport implements RoomTransport {
  readonly mode = 'firebase' as const;
  private readonly db: Database;
  private readonly unsubs: (() => void)[] = [];

  constructor(config: FirebaseClientConfig) {
    const app = getOrCreateApp(config);
    this.db = getDatabase(app);
  }

  async createRoom(
    roomCode: string,
    publicState: PublicRoomState,
    privateStates: Record<string, PrivatePlayerState>,
  ): Promise<void> {
    await this.publishHostSnapshot(roomCode, publicState, privateStates);
  }

  async checkRoomExists(roomCode: string): Promise<boolean> {
    const snap = await get(ref(this.db, `rooms/${roomCode}/public`));
    return snap.exists();
  }

  async publishHostSnapshot(
    roomCode: string,
    publicState: PublicRoomState,
    privateStates: Record<string, PrivatePlayerState>,
  ): Promise<void> {
    const updates: Record<string, unknown> = {
      [`rooms/${roomCode}/public`]: stripUndefinedDeep(publicState),
    };
    for (const [playerId, priv] of Object.entries(privateStates)) {
      updates[`rooms/${roomCode}/players/${playerId}/private`] =
        stripUndefinedDeep(priv);
    }
    await update(ref(this.db), updates);
  }

  subscribePublic(
    roomCode: string,
    onUpdate: (state: PublicRoomState) => void,
  ): () => void {
    const r = ref(this.db, `rooms/${roomCode}/public`);
    const unsub = onValue(r, (snap) => {
      if (snap.exists()) {
        onUpdate(normalizePublicState(snap.val() as Partial<PublicRoomState>));
      }
    });
    this.unsubs.push(unsub);
    return unsub;
  }

  subscribePrivate(
    roomCode: string,
    playerId: string,
    onUpdate: (state: PrivatePlayerState) => void,
  ): () => void {
    const r = ref(this.db, `rooms/${roomCode}/players/${playerId}/private`);
    const unsub = onValue(r, (snap) => {
      if (snap.exists()) {
        onUpdate(normalizePrivateState(snap.val() as Partial<PrivatePlayerState>));
      }
    });
    this.unsubs.push(unsub);
    return unsub;
  }

  async submitAction(roomCode: string, action: PlayerActionEnvelope): Promise<void> {
    await set(
      ref(this.db, `rooms/${roomCode}/actions/${action.actionId}`),
      stripUndefinedDeep(action),
    );
  }

  subscribeActions(
    roomCode: string,
    onAction: (action: PlayerActionEnvelope) => void,
  ): () => void {
    const r = ref(this.db, `rooms/${roomCode}/actions`);
    const seen = new Set<string>();
    const unsub = onChildAdded(r, (snap) => {
      if (!snap.exists()) return;
      const envelope = normalizeActionEnvelope(snap.val() as PlayerActionEnvelope);
      if (!envelope?.actionId || !envelope?.payload) return;
      if (seen.has(envelope.actionId)) return;
      seen.add(envelope.actionId);
      onAction(envelope);
    });
    this.unsubs.push(unsub);
    return unsub;
  }

  async clearAction(roomCode: string, actionId: string): Promise<void> {
    await remove(ref(this.db, `rooms/${roomCode}/actions/${actionId}`));
  }

  subscribeConnection(onChange: (connected: boolean) => void): () => void {
    const r = ref(this.db, '.info/connected');
    const unsub = onValue(r, (snap) => {
      onChange(Boolean(snap.val()));
    });
    this.unsubs.push(unsub);
    return unsub;
  }

  destroy(): void {
    while (this.unsubs.length > 0) {
      const fn = this.unsubs.pop();
      fn?.();
    }
  }
}
