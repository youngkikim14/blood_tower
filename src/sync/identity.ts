import type { GrimoireState } from '@domain/types';

export interface StoredSession {
  roomCode: string;
  playerId: string;
  name: string;
  pin: string;
  isHost: boolean;
  mode: 'firebase' | 'local';
}

const SESSION_KEY = 'clocktower:session:v1';
const HOST_PREFIX = 'clocktower:host-grimoire:v1:';
const NOTES_PREFIX = 'clocktower:notes:v1:';

export function derivePlayerId(roomCode: string, name: string, pin: string): string {
  const input = `${roomCode.toUpperCase()}::${name.trim()}::${pin.trim()}`;
  let hash1 = 0x811c9dc5;
  let hash2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    hash1 ^= code;
    hash1 = Math.imul(hash1, 0x01000193);
    hash2 ^= code + i;
    hash2 = Math.imul(hash2, 0x85ebca6b);
  }
  const part1 = (hash1 >>> 0).toString(36).padStart(7, '0');
  const part2 = (hash2 >>> 0).toString(36).padStart(7, '0');
  return `p_${part1}${part2}`;
}

export function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]!;
  }
  return out;
}

export function saveSession(session: StoredSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function saveHostGrimoire(roomCode: string, state: GrimoireState): void {
  try {
    localStorage.setItem(`${HOST_PREFIX}${roomCode}`, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadHostGrimoire(roomCode: string): GrimoireState | null {
  try {
    const raw = localStorage.getItem(`${HOST_PREFIX}${roomCode}`);
    if (!raw) return null;
    return JSON.parse(raw) as GrimoireState;
  } catch {
    return null;
  }
}

export type NoteStance = '' | 'good' | 'suspect' | 'evil';

export interface PlayerNoteEntry {
  roleGuess: string;
  stance: NoteStance;
  memo: string;
}

export interface PlayerNotebook {
  freeMemo: string;
  byPlayer: Record<string, PlayerNoteEntry>;
}

export function savePlayerNotebook(
  roomCode: string,
  playerId: string,
  notebook: PlayerNotebook,
): void {
  try {
    localStorage.setItem(
      `${NOTES_PREFIX}${roomCode}:${playerId}`,
      JSON.stringify(notebook),
    );
  } catch {
    // ignore
  }
}

export function loadPlayerNotebook(
  roomCode: string,
  playerId: string,
): PlayerNotebook {
  try {
    const raw = localStorage.getItem(`${NOTES_PREFIX}${roomCode}:${playerId}`);
    if (!raw) return { freeMemo: '', byPlayer: {} };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { freeMemo: '', byPlayer: {} };
    }
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.freeMemo === 'string' &&
      obj.byPlayer &&
      typeof obj.byPlayer === 'object'
    ) {
      return {
        freeMemo: obj.freeMemo,
        byPlayer: obj.byPlayer as Record<string, PlayerNoteEntry>,
      };
    }
    // 구버전(Record<playerId, {roleGuess, memo}>) 호환 마이그레이션
    const migrated: Record<string, PlayerNoteEntry> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v === 'object') {
        const entry = v as { roleGuess?: unknown; stance?: unknown; memo?: unknown };
        const stance: NoteStance =
          entry.stance === 'good' ||
          entry.stance === 'suspect' ||
          entry.stance === 'evil'
            ? entry.stance
            : '';
        migrated[k] = {
          roleGuess: typeof entry.roleGuess === 'string' ? entry.roleGuess : '',
          stance,
          memo: typeof entry.memo === 'string' ? entry.memo : '',
        };
      }
    }
    return { freeMemo: '', byPlayer: migrated };
  } catch {
    return { freeMemo: '', byPlayer: {} };
  }
}
