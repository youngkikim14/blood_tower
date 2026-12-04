import type {
  PlayerActionEnvelope,
  PrivatePlayerState,
  PublicRoomState,
} from '@domain/types';

export interface RoomTransport {
  readonly mode: 'firebase' | 'local' | 'memory';
  createRoom(
    roomCode: string,
    publicState: PublicRoomState,
    privateStates: Record<string, PrivatePlayerState>,
  ): Promise<void>;
  checkRoomExists(roomCode: string): Promise<boolean>;
  publishHostSnapshot(
    roomCode: string,
    publicState: PublicRoomState,
    privateStates: Record<string, PrivatePlayerState>,
  ): Promise<void>;
  subscribePublic(
    roomCode: string,
    onUpdate: (state: PublicRoomState) => void,
  ): () => void;
  subscribePrivate(
    roomCode: string,
    playerId: string,
    onUpdate: (state: PrivatePlayerState) => void,
  ): () => void;
  submitAction(roomCode: string, action: PlayerActionEnvelope): Promise<void>;
  subscribeActions(
    roomCode: string,
    onAction: (action: PlayerActionEnvelope) => void,
  ): () => void;
  clearAction(roomCode: string, actionId: string): Promise<void>;
  subscribeConnection?(onChange: (connected: boolean) => void): () => void;
  destroy(): void;
}
