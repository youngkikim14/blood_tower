export type Team = 'good' | 'evil';

export type RoleCategory = 'townsfolk' | 'outsider' | 'minion' | 'demon';

export type RoleId =
  | 'washerwoman'
  | 'librarian'
  | 'investigator'
  | 'chef'
  | 'empath'
  | 'fortune_teller'
  | 'undertaker'
  | 'monk'
  | 'ravenkeeper'
  | 'virgin'
  | 'slayer'
  | 'soldier'
  | 'mayor'
  | 'butler'
  | 'drunk'
  | 'recluse'
  | 'saint'
  | 'poisoner'
  | 'spy'
  | 'scarlet_woman'
  | 'baron'
  | 'imp';

export type NightActionMode =
  | 'none'
  | 'pick_one_any'
  | 'pick_one_other'
  | 'pick_two_any'
  | 'preselect_ravenkeeper';

export interface RoleDefinition {
  id: RoleId;
  nameKo: string;
  nameEn: string;
  category: RoleCategory;
  team: Team;
  timingLabel: string;
  abilitySummary: string;
  abilityDetail: string;
  playTip: string;
  firstNightOrder: number | null;
  otherNightOrder: number | null;
  firstNightAction: NightActionMode;
  otherNightAction: NightActionMode;
  actionInstruction?: string;
  isActivePreference: boolean;
}

export type Phase =
  | 'lobby'
  | 'night_action'
  | 'night_result'
  | 'day_discuss'
  | 'day_nomination'
  | 'day_voting'
  | 'game_over';

export type DeckPresetId =
  | 'active_balanced'
  | 'classic_intro'
  | 'baron_chaos'
  | 'random'
  | 'custom';

export interface RoomSettings {
  presetId: DeckPresetId;
  customRoles: RoleId[];
  discussionSeconds: number;
  allowSelfNomination: boolean;
}

export interface GrimoirePlayer {
  id: string;
  name: string;
  pin: string;
  seatIndex: number;
  connected: boolean;
  trueRole: RoleId;
  perceivedRole: RoleId;
  team: Team;
  alive: boolean;
  ghostVoteUsed: boolean;
  poisoned: boolean;
  protectedByMonk: boolean;
  isRedHerring: boolean;
  virginUsed: boolean;
  slayerUsed: boolean;
  butlerMasterId: string | null;
  preselectedRavenkeeperTargetId: string | null;
  nominatedToday: boolean;
  wasNominatedToday: boolean;
}

export interface NightActionSubmission {
  playerId: string;
  nightNumber: number;
  targetIds: string[];
  noteOnly: boolean;
  submittedAt: number;
}

export interface NightInfoCard {
  title: string;
  headline: string;
  detail: string;
  referencedPlayerIds?: string[];
  referencedRoles?: RoleId[];
  isEvilAlert?: boolean;
}

export interface EvilTeamBrief {
  demonId: string | null;
  minionIds: string[];
  bluffRoles: RoleId[];
}

export interface SpyGrimoireEntry {
  playerId: string;
  name: string;
  seatIndex: number;
  trueRole: RoleId;
  perceivedRole: RoleId;
  team: Team;
  alive: boolean;
  poisoned: boolean;
  protectedByMonk: boolean;
  isRedHerring: boolean;
  ghostVoteUsed: boolean;
}

export interface NominationSession {
  nominatorId: string;
  nomineeId: string;
  votingOrder: string[];
  currentVoterIndex: number;
  votes: Record<string, 'yes' | 'no' | 'pending_butler'>;
  butlerMasterId?: string | null;
  requiredVotes: number;
  finished: boolean;
}

export interface OnTheBlockState {
  playerId: string;
  votes: number;
}

export interface GameLogEntry {
  id: string;
  day: number;
  phase: 'night' | 'day' | 'setup' | 'gameover';
  publicMessage: string;
  storytellerDetail?: string;
}

export interface NightHistoryRound {
  nightNumber: number;
  cards: NightInfoCard[];
}

export interface GrimoireState {
  roomCode: string;
  hostId: string;
  phase: Phase;
  dayNumber: number;
  settings: RoomSettings;
  players: GrimoirePlayer[];
  demonBluffs: RoleId[];
  executedTodayPlayerId: string | null;
  killedLastNightIds: string[];
  pendingNightActions: Record<string, NightActionSubmission>;
  pendingNightResults: Record<string, NightInfoCard[]>;
  nightHistory: Record<string, NightHistoryRound[]>;
  nightConfirmedIds: string[];
  activeNomination: NominationSession | null;
  onTheBlock: OnTheBlockState | null;
  dayTimerEndsAt: number | null;
  winner: Team | null;
  winReason: string | null;
  announcements: string[];
  logs: GameLogEntry[];
  updatedAt: number;
}

export interface PublicPlayerView {
  id: string;
  name: string;
  seatIndex: number;
  alive: boolean;
  ghostVoteUsed: boolean;
  connected: boolean;
  nominatedToday: boolean;
  wasNominatedToday: boolean;
  slayerClaimed: boolean;
}

export interface PublicRoomState {
  roomCode: string;
  hostId: string;
  phase: Phase;
  dayNumber: number;
  settings: RoomSettings;
  players: PublicPlayerView[];
  nightSubmittedIds: string[];
  nightConfirmedIds: string[];
  activeNomination: NominationSession | null;
  onTheBlock: OnTheBlockState | null;
  dayTimerEndsAt: number | null;
  winner: Team | null;
  winReason: string | null;
  announcements: string[];
  publicLogs: { id: string; day: number; phase: string; message: string }[];
  revealGrimoire: {
    players: SpyGrimoireEntry[];
    demonBluffs: RoleId[];
    logs: GameLogEntry[];
  } | null;
  updatedAt: number;
}

export interface NightPromptState {
  nightNumber: number;
  mode: NightActionMode;
  instruction: string;
  eligibleTargetIds: string[];
  submitted: boolean;
  submittedTargetIds: string[];
}

export interface PrivatePlayerState {
  playerId: string;
  perceivedRole: RoleId;
  alive: boolean;
  ghostVoteUsed: boolean;
  slayerUsed: boolean;
  butlerMasterId: string | null;
  evilBrief: EvilTeamBrief | null;
  nightPrompt: NightPromptState | null;
  nightResults: NightInfoCard[];
  nightHistory: NightHistoryRound[];
  nightConfirmed: boolean;
  spyGrimoire: SpyGrimoireEntry[] | null;
  updatedAt: number;
}

export type PlayerActionPayload =
  | { type: 'join'; playerId: string; name: string; pin: string }
  | { type: 'leave_lobby'; playerId: string }
  | { type: 'reorder_seats'; playerId: string; orderedIds: string[] }
  | { type: 'update_settings'; playerId: string; settings: Partial<RoomSettings> }
  | { type: 'start_game'; playerId: string }
  | {
      type: 'submit_night_action';
      playerId: string;
      targetIds: string[];
      noteOnly: boolean;
      nightNumber?: number;
    }
  | { type: 'confirm_night_result'; playerId: string; nightNumber?: number }
  | { type: 'start_nomination_phase'; playerId: string; dayNumber?: number }
  | { type: 'nominate'; playerId: string; nomineeId: string }
  | {
      type: 'cast_vote';
      playerId: string;
      vote: 'yes' | 'no';
      nomineeId?: string;
      voterIndex?: number;
    }
  | { type: 'use_slayer'; playerId: string; targetId: string }
  | { type: 'end_day'; playerId: string; dayNumber?: number }
  | { type: 'host_force_advance'; playerId: string }
  | { type: 'reset_to_lobby'; playerId: string };

export interface PlayerActionEnvelope {
  actionId: string;
  createdAt: number;
  payload: PlayerActionPayload;
}
