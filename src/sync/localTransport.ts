import type {
  PlayerActionEnvelope,
  PrivatePlayerState,
  PublicRoomState,
} from '@domain/types';
import type { RoomTransport } from '@sync/transport';

interface MemoryRoomStore {
  publicState: PublicRoomState | null;
  privateStates: Record<string, PrivatePlayerState>;
  actions: Record<string, PlayerActionEnvelope>;
  publicSubs: Set<(state: PublicRoomState) => void>;
  privateSubs: Map<string, Set<(state: PrivatePlayerState) => void>>;
  actionSubs: Set<(action: PlayerActionEnvelope) => void>;
}

export class InMemoryRoomHub {
  private readonly rooms = new Map<string, MemoryRoomStore>();

  getOrCreateRoom(roomCode: string): MemoryRoomStore {
    let store = this.rooms.get(roomCode);
    if (!store) {
      store = {
        publicState: null,
        privateStates: {},
        actions: {},
        publicSubs: new Set(),
        privateSubs: new Map(),
        actionSubs: new Set(),
      };
      this.rooms.set(roomCode, store);
    }
    return store;
  }

  hasRoom(roomCode: string): boolean {
    const store = this.rooms.get(roomCode);
    return Boolean(store?.publicState);
  }
}

export class InMemoryTransport implements RoomTransport {
  readonly mode = 'memory' as const;
  private readonly hub: InMemoryRoomHub;
  private readonly cleanups: (() => void)[] = [];

  constructor(hub: InMemoryRoomHub) {
    this.hub = hub;
  }

  async createRoom(
    roomCode: string,
    publicState: PublicRoomState,
    privateStates: Record<string, PrivatePlayerState>,
  ): Promise<void> {
    await this.publishHostSnapshot(roomCode, publicState, privateStates);
  }

  async checkRoomExists(roomCode: string): Promise<boolean> {
    return this.hub.hasRoom(roomCode);
  }

  async publishHostSnapshot(
    roomCode: string,
    publicState: PublicRoomState,
    privateStates: Record<string, PrivatePlayerState>,
  ): Promise<void> {
    const store = this.hub.getOrCreateRoom(roomCode);
    store.publicState = publicState;
    store.privateStates = { ...privateStates };

    for (const fn of store.publicSubs) {
      fn(publicState);
    }
    for (const [playerId, priv] of Object.entries(privateStates)) {
      const subs = store.privateSubs.get(playerId);
      if (subs) {
        for (const fn of subs) {
          fn(priv);
        }
      }
    }
  }

  subscribePublic(
    roomCode: string,
    onUpdate: (state: PublicRoomState) => void,
  ): () => void {
    const store = this.hub.getOrCreateRoom(roomCode);
    store.publicSubs.add(onUpdate);
    if (store.publicState) {
      onUpdate(store.publicState);
    }
    const unsub = () => store.publicSubs.delete(onUpdate);
    this.cleanups.push(unsub);
    return unsub;
  }

  subscribePrivate(
    roomCode: string,
    playerId: string,
    onUpdate: (state: PrivatePlayerState) => void,
  ): () => void {
    const store = this.hub.getOrCreateRoom(roomCode);
    let set = store.privateSubs.get(playerId);
    if (!set) {
      set = new Set();
      store.privateSubs.set(playerId, set);
    }
    set.add(onUpdate);
    const existing = store.privateStates[playerId];
    if (existing) {
      onUpdate(existing);
    }
    const unsub = () => set!.delete(onUpdate);
    this.cleanups.push(unsub);
    return unsub;
  }

  async submitAction(roomCode: string, action: PlayerActionEnvelope): Promise<void> {
    const store = this.hub.getOrCreateRoom(roomCode);
    store.actions[action.actionId] = action;
    for (const fn of store.actionSubs) {
      fn(action);
    }
  }

  subscribeActions(
    roomCode: string,
    onAction: (action: PlayerActionEnvelope) => void,
  ): () => void {
    const store = this.hub.getOrCreateRoom(roomCode);
    store.actionSubs.add(onAction);
    for (const action of Object.values(store.actions)) {
      onAction(action);
    }
    const unsub = () => store.actionSubs.delete(onAction);
    this.cleanups.push(unsub);
    return unsub;
  }

  async clearAction(roomCode: string, actionId: string): Promise<void> {
    const store = this.hub.getOrCreateRoom(roomCode);
    delete store.actions[actionId];
  }

  subscribeConnection(onChange: (connected: boolean) => void): () => void {
    onChange(true);
    return () => undefined;
  }

  destroy(): void {
    while (this.cleanups.length > 0) {
      this.cleanups.pop()?.();
    }
  }
}

type LocalWireMessage =
  | {
      kind: 'snapshot';
      roomCode: string;
      publicState: PublicRoomState;
      privateStates: Record<string, PrivatePlayerState>;
    }
  | { kind: 'action'; roomCode: string; action: PlayerActionEnvelope }
  | { kind: 'request_sync'; roomCode: string };

const LOCAL_PUBLIC_PREFIX = 'clocktower:local:public:';
const LOCAL_PRIVATE_PREFIX = 'clocktower:local:private:';

/**
 * 단일 PC 브라우저 멀티탭 테스트용 BroadcastChannel + localStorage 동기화 트랜스포트.
 */
export class LocalBroadcastTransport implements RoomTransport {
  readonly mode = 'local' as const;
  private readonly channel: BroadcastChannel | null;
  private readonly publicSubs = new Map<string, Set<(s: PublicRoomState) => void>>();
  private readonly privateSubs = new Map<
    string,
    Set<(s: PrivatePlayerState) => void>
  >();
  private readonly actionSubs = new Map<
    string,
    Set<(a: PlayerActionEnvelope) => void>
  >();
  private readonly seenActionIds = new Set<string>();

  constructor() {
    this.channel =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel('clocktower-local-sync')
        : null;

    if (this.channel) {
      this.channel.onmessage = (event: MessageEvent<LocalWireMessage>) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.kind === 'snapshot') {
          this.dispatchPublic(msg.roomCode, msg.publicState);
          for (const [pid, priv] of Object.entries(msg.privateStates)) {
            this.dispatchPrivate(msg.roomCode, pid, priv);
          }
        } else if (msg.kind === 'action') {
          if (this.seenActionIds.has(msg.action.actionId)) return;
          this.seenActionIds.add(msg.action.actionId);
          const subs = this.actionSubs.get(msg.roomCode);
          if (subs) {
            for (const fn of subs) fn(msg.action);
          }
        }
      };
    }
  }

  private dispatchPublic(roomCode: string, state: PublicRoomState): void {
    const subs = this.publicSubs.get(roomCode);
    if (subs) {
      for (const fn of subs) fn(state);
    }
  }

  private dispatchPrivate(
    roomCode: string,
    playerId: string,
    state: PrivatePlayerState,
  ): void {
    const key = `${roomCode}:${playerId}`;
    const subs = this.privateSubs.get(key);
    if (subs) {
      for (const fn of subs) fn(state);
    }
  }

  async createRoom(
    roomCode: string,
    publicState: PublicRoomState,
    privateStates: Record<string, PrivatePlayerState>,
  ): Promise<void> {
    await this.publishHostSnapshot(roomCode, publicState, privateStates);
  }

  async checkRoomExists(roomCode: string): Promise<boolean> {
    return Boolean(localStorage.getItem(`${LOCAL_PUBLIC_PREFIX}${roomCode}`));
  }

  async publishHostSnapshot(
    roomCode: string,
    publicState: PublicRoomState,
    privateStates: Record<string, PrivatePlayerState>,
  ): Promise<void> {
    try {
      localStorage.setItem(
        `${LOCAL_PUBLIC_PREFIX}${roomCode}`,
        JSON.stringify(publicState),
      );
      for (const [pid, priv] of Object.entries(privateStates)) {
        localStorage.setItem(
          `${LOCAL_PRIVATE_PREFIX}${roomCode}:${pid}`,
          JSON.stringify(priv),
        );
      }
    } catch {
      // ignore
    }

    this.dispatchPublic(roomCode, publicState);
    for (const [pid, priv] of Object.entries(privateStates)) {
      this.dispatchPrivate(roomCode, pid, priv);
    }
    this.channel?.postMessage({
      kind: 'snapshot',
      roomCode,
      publicState,
      privateStates,
    } satisfies LocalWireMessage);
  }

  subscribePublic(
    roomCode: string,
    onUpdate: (state: PublicRoomState) => void,
  ): () => void {
    let set = this.publicSubs.get(roomCode);
    if (!set) {
      set = new Set();
      this.publicSubs.set(roomCode, set);
    }
    set.add(onUpdate);
    try {
      const raw = localStorage.getItem(`${LOCAL_PUBLIC_PREFIX}${roomCode}`);
      if (raw) onUpdate(JSON.parse(raw) as PublicRoomState);
    } catch {
      // ignore
    }
    return () => set!.delete(onUpdate);
  }

  subscribePrivate(
    roomCode: string,
    playerId: string,
    onUpdate: (state: PrivatePlayerState) => void,
  ): () => void {
    const key = `${roomCode}:${playerId}`;
    let set = this.privateSubs.get(key);
    if (!set) {
      set = new Set();
      this.privateSubs.set(key, set);
    }
    set.add(onUpdate);
    try {
      const raw = localStorage.getItem(`${LOCAL_PRIVATE_PREFIX}${roomCode}:${playerId}`);
      if (raw) onUpdate(JSON.parse(raw) as PrivatePlayerState);
    } catch {
      // ignore
    }
    return () => set!.delete(onUpdate);
  }

  async submitAction(roomCode: string, action: PlayerActionEnvelope): Promise<void> {
    if (!this.seenActionIds.has(action.actionId)) {
      this.seenActionIds.add(action.actionId);
      const subs = this.actionSubs.get(roomCode);
      if (subs) {
        for (const fn of subs) fn(action);
      }
    }
    this.channel?.postMessage({
      kind: 'action',
      roomCode,
      action,
    } satisfies LocalWireMessage);
  }

  subscribeActions(
    roomCode: string,
    onAction: (action: PlayerActionEnvelope) => void,
  ): () => void {
    let set = this.actionSubs.get(roomCode);
    if (!set) {
      set = new Set();
      this.actionSubs.set(roomCode, set);
    }
    set.add(onAction);
    return () => set!.delete(onAction);
  }

  async clearAction(): Promise<void> {
    // no-op for broadcast channel
  }

  subscribeConnection(onChange: (connected: boolean) => void): () => void {
    onChange(true);
    return () => undefined;
  }

  destroy(): void {
    this.channel?.close();
    this.publicSubs.clear();
    this.privateSubs.clear();
    this.actionSubs.clear();
  }
}
