import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  FileText,
  Gavel,
  HelpCircle,
  LogOut,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sun,
  Users,
} from 'lucide-react';
import { CATEGORY_LABEL_KO, ROLES } from '@data/troubleBrewing';
import type { PrivatePlayerState, PublicRoomState } from '@domain/types';
import { playClocktowerChime } from '@sync/chime';
import {
  loadPlayerNotebook,
  savePlayerNotebook,
  type NoteStance,
  type PlayerNotebook,
} from '@sync/identity';
import type { ClocktowerRoomHook } from '@sync/useClocktowerRoom';
import { GrimoireTable, NotesTab } from '@components/CodexAndNotes';
import { HelpGuide, type HelpSubTab } from '@components/HelpGuide';
import { TownSquareRing } from '@components/TownSquareRing';

interface PlayerGameScreenProps {
  room: ClocktowerRoomHook;
  publicState: PublicRoomState;
  privateState: PrivatePlayerState;
}

type BottomTab = 'role' | 'square' | 'help' | 'notes';

const PHASE_LABEL: Record<PublicRoomState['phase'], string> = {
  lobby: '대기실',
  night_action: '밤 · 행동 단계',
  night_result: '밤 · 정보 확인',
  day_discuss: '낮 · 밀담 및 토론',
  day_nomination: '낮 · 지목 단계',
  day_voting: '낮 · 순차 투표',
  game_over: '게임 종료',
};

export function PlayerGameScreen({
  room,
  publicState,
  privateState,
}: PlayerGameScreenProps): React.ReactElement {
  const myId = room.session!.playerId;
  const isHost = myId === publicState.hostId;
  const me = publicState.players.find((p) => p.id === myId);

  const [tab, setTab] = useState<BottomTab>('role');
  const [helpNav, setHelpNav] = useState<{ subTab: HelpSubTab; nonce: number }>({
    subTab: 'rules',
    nonce: 0,
  });
  const [revealed, setRevealed] = useState<boolean>(false);
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [nomineeChoice, setNomineeChoice] = useState<string>('');
  const [showSlayerModal, setShowSlayerModal] = useState<boolean>(false);
  const [slayerTarget, setSlayerTarget] = useState<string>('');
  const [showSpyModal, setShowSpyModal] = useState<boolean>(false);
  const [showLeaveModal, setShowLeaveModal] = useState<boolean>(false);
  const [submittingNight, setSubmittingNight] = useState<boolean>(false);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [confirmForceAdvance, setConfirmForceAdvance] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [notebook, setNotebook] = useState<PlayerNotebook>(() =>
    loadPlayerNotebook(publicState.roomCode, myId),
  );

  const prevPhaseRef = useRef<string>(publicState.phase);
  const prevVoterRef = useRef<string | null>(null);
  const timerBellFiredRef = useRef<boolean>(false);

  // 페이즈 전환 시 비밀 가림막 자동 복원 & 선택 초기화 & 알림음
  useEffect(() => {
    if (prevPhaseRef.current !== publicState.phase) {
      setShowSlayerModal(false);
      setActionBusy(false);
      setConfirmForceAdvance(false);
      if (
        publicState.phase === 'night_action' ||
        publicState.phase === 'night_result'
      ) {
        setRevealed(false);
        setSelectedTargets([]);
        setSubmittingNight(false);
        setTab('role');
      }
      if (
        publicState.phase === 'night_action' ||
        publicState.phase === 'game_over'
      ) {
        setShowSpyModal(false);
      }
      if (
        publicState.phase === 'night_result' ||
        publicState.phase === 'day_discuss'
      ) {
        playClocktowerChime('dawn');
      }
      if (publicState.phase === 'day_discuss' || publicState.phase === 'day_voting') {
        setTab('square');
      }
      if (publicState.phase === 'day_nomination') {
        setNomineeChoice('');
      }
      timerBellFiredRef.current = false;
      prevPhaseRef.current = publicState.phase;
    }
  }, [publicState.phase]);

  // 순차 투표에서 내 차례가 되면 진동 + 알림음
  const activeVoterId = publicState.activeNomination
    ? publicState.activeNomination.votingOrder[
        publicState.activeNomination.currentVoterIndex
      ] ?? null
    : null;

  useEffect(() => {
    if (activeVoterId === myId && prevVoterRef.current !== myId) {
      playClocktowerChime('turn');
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(120);
      }
    }
    prevVoterRef.current = activeVoterId;
  }, [activeVoterId, myId]);

  // 낮 토론 타이머 카운트다운 (진입 즉시 현재 시각 동기화해 잘못된 초기 잔여시간 방지)
  useEffect(() => {
    if (!publicState.dayTimerEndsAt || publicState.phase !== 'day_discuss') return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (
        publicState.dayTimerEndsAt &&
        now >= publicState.dayTimerEndsAt &&
        !timerBellFiredRef.current
      ) {
        timerBellFiredRef.current = true;
        playClocktowerChime('bell');
      }
    }, 500);
    return () => clearInterval(interval);
  }, [publicState.dayTimerEndsAt, publicState.phase]);

  const timerText = useMemo(() => {
    if (!publicState.dayTimerEndsAt || publicState.phase !== 'day_discuss') {
      return null;
    }
    const diffSec = Math.max(0, Math.ceil((publicState.dayTimerEndsAt - nowMs) / 1000));
    const min = Math.floor(diffSec / 60);
    const sec = diffSec % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }, [publicState.dayTimerEndsAt, publicState.phase, nowMs]);

  // 방 코드 또는 플레이어 변경 시 해당 방 전용 메모장 재동기화
  useEffect(() => {
    setNotebook(loadPlayerNotebook(publicState.roomCode, myId));
  }, [publicState.roomCode, myId]);

  const handleFreeMemoChange = (text: string) => {
    setNotebook((prev) => {
      const next: PlayerNotebook = { ...prev, freeMemo: text };
      savePlayerNotebook(publicState.roomCode, myId, next);
      return next;
    });
  };

  const handlePlayerNoteChange = (
    playerId: string,
    roleGuess: string,
    stance: NoteStance,
    memo: string,
  ) => {
    setNotebook((prev) => {
      const next: PlayerNotebook = {
        ...prev,
        byPlayer: {
          ...prev.byPlayer,
          [playerId]: { roleGuess, stance, memo },
        },
      };
      savePlayerNotebook(publicState.roomCode, myId, next);
      return next;
    });
  };

  const handleClearNotebook = () => {
    const empty: PlayerNotebook = { freeMemo: '', byPlayer: {} };
    setNotebook(empty);
    savePlayerNotebook(publicState.roomCode, myId, empty);
  };

  const roleDef = ROLES[privateState.perceivedRole];
  const livingPlayers = publicState.players.filter((p) => p.alive);
  const livingSubmittedCount = publicState.nightSubmittedIds.filter((id) =>
    livingPlayers.some((p) => p.id === id),
  ).length;
  const livingConfirmedCount = publicState.nightConfirmedIds.filter((id) =>
    livingPlayers.some((p) => p.id === id),
  ).length;
  const playerById = new Map(publicState.players.map((p) => [p.id, p]));

  // 집사 투표 가능 여부 계산
  const butlerMaster = privateState.butlerMasterId
    ? playerById.get(privateState.butlerMasterId)
    : undefined;
  const butlerStatus = useMemo<'ok' | 'blocked' | 'pending'>(() => {
    if (
      !privateState.alive ||
      privateState.perceivedRole !== 'butler' ||
      !privateState.butlerMasterId ||
      !publicState.activeNomination
    ) {
      return 'ok';
    }
    const nom = publicState.activeNomination;
    if (!nom.votingOrder.includes(privateState.butlerMasterId)) return 'blocked';
    const mVote = nom.votes[privateState.butlerMasterId];
    if (mVote === 'yes') return 'ok';
    if (mVote === 'no') return 'blocked';
    return 'pending';
  }, [privateState, publicState.activeNomination]);

  const handleToggleNightTarget = (targetId: string, maxSelect: number) => {
    setSelectedTargets((prev) => {
      if (prev.includes(targetId)) {
        return prev.filter((id) => id !== targetId);
      }
      if (maxSelect === 1) return [targetId];
      if (prev.length >= maxSelect) {
        return [...prev.slice(1), targetId];
      }
      return [...prev, targetId];
    });
  };

  const runGuardedAction = async (
    payload: Parameters<ClocktowerRoomHook['sendAction']>[0],
  ) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await room.sendAction(payload);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitNight = async (noteOnlySkip = false) => {
    const prompt = privateState.nightPrompt;
    if (!prompt || prompt.submitted || submittingNight) return;
    setSubmittingNight(true);

    try {
      if (prompt.mode === 'none' && selectedTargets.length === 1 && !noteOnlySkip) {
        const targetId = selectedTargets[0]!;
        const tag = `${publicState.dayNumber}밤 주목`;
        setNotebook((prevBook) => {
          const prevEntry = prevBook.byPlayer[targetId] ?? {
            roleGuess: '',
            stance: '' as NoteStance,
            memo: '',
          };
          if (prevEntry.memo.includes(tag)) return prevBook;
          const nextMemo = prevEntry.memo ? `${prevEntry.memo} / ${tag}` : tag;
          const nextBook: PlayerNotebook = {
            ...prevBook,
            byPlayer: {
              ...prevBook.byPlayer,
              [targetId]: { ...prevEntry, memo: nextMemo },
            },
          };
          savePlayerNotebook(publicState.roomCode, myId, nextBook);
          return nextBook;
        });
      }

      await room.sendAction({
        type: 'submit_night_action',
        playerId: myId,
        targetIds: noteOnlySkip ? [] : selectedTargets,
        noteOnly: prompt.mode === 'none',
        nightNumber: publicState.dayNumber,
      });
    } finally {
      setSubmittingNight(false);
    }
  };

  const requiredNightCount = useMemo(() => {
    const mode = privateState.nightPrompt?.mode;
    if (!mode || mode === 'none') return 0;
    if (mode === 'pick_two_any') return 2;
    return 1;
  }, [privateState.nightPrompt?.mode]);

  const canSubmitNight =
    requiredNightCount === 0 || selectedTargets.length === requiredNightCount;

  const isNightPhase =
    publicState.phase === 'night_action' || publicState.phase === 'night_result';

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div style={{ minWidth: 0 }}>
          <h1 className="top-bar-title">
            {publicState.dayNumber > 0
              ? `${publicState.dayNumber}일차 · ${PHASE_LABEL[publicState.phase]}`
              : PHASE_LABEL[publicState.phase]}
          </h1>
          <span className="top-bar-sub tabular">
            방 {publicState.roomCode} · {me?.name} ·{' '}
            {privateState.alive
              ? '생존'
              : privateState.ghostVoteUsed
                ? '사망 (유령표 소진)'
                : '사망 (유령표 1회)'}
            {!room.connected ? ' · 재연결 중' : ''}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {isNightPhase ? (
            <Moon size={18} color="#84bdf2" />
          ) : (
            <Sun size={18} color="#e0b768" />
          )}
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowLeaveModal(true)}
          >
            <LogOut size={14} />
            나가기
          </button>
        </div>
      </header>

      <main className="main-scroll">
        {room.error && (
          <div className="error-banner" role="alert">
            <span>{room.error}</span>
            <button type="button" className="btn-ghost" onClick={room.clearError}>
              닫기
            </button>
          </div>
        )}

        {publicState.announcements.length > 0 && (
          <div className="announcement-box" aria-live="polite">
            {publicState.announcements.map((msg, i) => (
              <p key={i} className="body-text" style={{ fontWeight: i === 0 ? 600 : 400 }}>
                {msg}
              </p>
            ))}
          </div>
        )}

        {publicState.phase === 'game_over' && publicState.revealGrimoire && (
          <section className="surface-panel crimson">
            <h2 className="section-heading">
              {publicState.winner === 'good'
                ? '선한 팀(마을주민) 승리!'
                : '악한 팀(악마와 하수인) 승리!'}
            </h2>
            <p className="body-text">{publicState.winReason}</p>
            <div className="divider-line" />
            <h3 className="section-heading" style={{ fontSize: '1rem' }}>
              전체 역할표 공개
            </h3>
            <GrimoireTable
              entries={publicState.revealGrimoire.players}
              bluffs={publicState.revealGrimoire.demonBluffs}
            />

            <div className="divider-line" />
            <h3 className="section-heading" style={{ fontSize: '1rem' }}>
              스토리텔러 사건 기록
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {publicState.revealGrimoire.logs.map((log) => (
                <p key={log.id} className="muted-text">
                  [{log.day}일차] {log.storytellerDetail ?? log.publicMessage}
                </p>
              ))}
            </div>

            {isHost ? (
              <>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    void room.sendAction({ type: 'reset_to_lobby', playerId: myId })
                  }
                >
                  <RotateCcw size={16} />
                  대기실로 돌아가 새 판 시작
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void room.leaveRoom()}
                >
                  <LogOut size={16} />
                  방 나가기
                </button>
              </>
            ) : (
              <>
                <p className="muted-text">
                  방장이 새 판을 열면 자동으로 대기실로 이동합니다.
                </p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void room.leaveRoom()}
                >
                  <LogOut size={16} />
                  방 나가기
                </button>
              </>
            )}
          </section>
        )}

        {tab === 'role' && publicState.phase !== 'game_over' && (
          <>
            <section className="surface-panel brass">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <h2 className="section-heading">내 비밀 역할 & 밤 진행</h2>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setRevealed((r) => !r)}
                >
                  {revealed ? <EyeOff size={15} /> : <Eye size={15} />}
                  {revealed ? '가리기' : '정체 보기'}
                </button>
              </div>

              {!revealed ? (
                <button
                  type="button"
                  className="secret-cover"
                  onClick={() => setRevealed(true)}
                >
                  <Eye size={24} color="#c89b4b" />
                  <strong className="body-text">
                    {publicState.phase === 'night_action' &&
                    privateState.alive &&
                    privateState.nightPrompt &&
                    !privateState.nightPrompt.submitted
                      ? `${publicState.dayNumber}일차 밤 행동을 제출할 차례입니다!`
                      : publicState.phase === 'night_result' &&
                          ((privateState.alive && !privateState.nightConfirmed) ||
                            (!privateState.alive &&
                              (Boolean(privateState.spyGrimoire) ||
                                privateState.nightResults.some(
                                  (c) => !c.title.includes('밤 기록'),
                                ))))
                        ? `${publicState.dayNumber}일차 밤 결과가 도착했습니다!`
                        : '주변 시선 보호를 위해 역할이 가려져 있습니다'}
                  </strong>
                  <span className="muted-text">
                    이 영역을 탭하여 내 역할과 밤 행동을 확인하세요
                  </span>
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <strong
                      className={roleDef.team === 'good' ? 'role-good' : 'role-evil'}
                      style={{ fontSize: '1.3rem', fontFamily: 'var(--font-display)' }}
                    >
                      {roleDef.nameKo} ({roleDef.nameEn})
                    </strong>
                    <p className="muted-text" style={{ marginTop: '2px' }}>
                      {CATEGORY_LABEL_KO[roleDef.category]} ·{' '}
                      {roleDef.team === 'good' ? '선한 팀' : '악한 팀'}
                    </p>
                  </div>
                  <p className="body-text">{roleDef.abilityDetail}</p>

                  {privateState.evilBrief && (
                    <div
                      style={{
                        background: 'var(--accent-crimson-soft)',
                        border: '1px solid rgba(201, 59, 68, 0.35)',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <strong style={{ color: '#ffb4b9', fontSize: 'var(--text-sm)' }}>
                        악한 팀 비밀 공유
                      </strong>
                      <p className="muted-text" style={{ color: '#f1e8d8' }}>
                        악마:{' '}
                        {privateState.evilBrief.demonId
                          ? playerById.get(privateState.evilBrief.demonId)?.name
                          : '없음'}
                      </p>
                      <p className="muted-text" style={{ color: '#f1e8d8' }}>
                        하수인:{' '}
                        {privateState.evilBrief.minionIds
                          .map((id) => playerById.get(id)?.name)
                          .filter(Boolean)
                          .join(', ') || '없음'}
                      </p>
                      {privateState.evilBrief.bluffRoles.length > 0 && (
                        <p className="muted-text" style={{ color: '#ffd9a0' }}>
                          거짓 신분용 선한 직업 3개:{' '}
                          {privateState.evilBrief.bluffRoles
                            .map((r) => ROLES[r].nameKo)
                            .join(', ')}
                        </p>
                      )}
                    </div>
                  )}

                  {privateState.butlerMasterId && privateState.alive && (
                    <p className="muted-text" style={{ color: '#e0b768' }}>
                      오늘 낮 주인: <strong>{butlerMaster?.name}</strong> (주인이 찬성할
                      때만 찬성 투표 가능)
                    </p>
                  )}

                  {/* 밤 1단계: 전원 동시 입력 */}
                  {publicState.phase === 'night_action' && privateState.nightPrompt && (
                    <>
                      <div className="divider-line" />
                      <h3 className="section-heading" style={{ fontSize: '1rem' }}>
                        {publicState.dayNumber}일차 밤 행동
                      </h3>
                      {privateState.nightPrompt.submitted ? (
                        <div className="announcement-box">
                          <strong className="body-text">
                            {privateState.alive ? '밤 행동 제출 완료' : '사망 상태로 대기 중'}
                          </strong>
                          <span className="muted-text tabular">
                            {privateState.alive
                              ? '다른 생존자들을 기다리는 중'
                              : '생존자들의 밤 행동이 끝나기를 기다리는 중'}{' '}
                            ({livingSubmittedCount}/{livingPlayers.length}명 완료)
                          </span>
                        </div>
                      ) : (
                        <>
                          <p className="body-text">
                            {privateState.nightPrompt.instruction}
                          </p>
                          <div className="target-list">
                            {privateState.nightPrompt.eligibleTargetIds.map((tid) => {
                              const target = playerById.get(tid);
                              if (!target) return null;
                              const maxPick =
                                privateState.nightPrompt!.mode === 'pick_two_any' ? 2 : 1;
                              const isSel = selectedTargets.includes(tid);
                              return (
                                <button
                                  key={tid}
                                  type="button"
                                  className={`target-btn ${isSel ? 'selected' : ''} ${
                                    !target.alive ? 'dead' : ''
                                  }`}
                                  onClick={() => handleToggleNightTarget(tid, maxPick)}
                                >
                                  <span>
                                    {target.name}
                                    {target.id === myId ? ' (나)' : ''}
                                    {!target.alive ? ' †' : ''}
                                  </span>
                                  {isSel && (
                                    <span style={{ color: '#e0b768', fontWeight: 700 }}>
                                      선택
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <button
                              type="button"
                              className="btn-primary"
                              disabled={!canSubmitNight || submittingNight}
                              onClick={() => void handleSubmitNight(false)}
                            >
                              {submittingNight
                                ? '전송 중...'
                                : privateState.nightPrompt.mode === 'none'
                                  ? selectedTargets.length === 1
                                    ? '비밀 메모 남기고 밤 제출'
                                    : '특이사항 없이 밤 넘기기'
                                  : '밤 행동 제출하기'}
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}

                  {/* 밤 2단계: 결과 확인 */}
                  {publicState.phase === 'night_result' && (
                    <>
                      <div className="divider-line" />
                      <h3 className="section-heading" style={{ fontSize: '1rem' }}>
                        {publicState.dayNumber}일차 밤 결과
                      </h3>
                      {privateState.nightResults.map((card, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: card.isEvilAlert
                              ? 'var(--accent-crimson-soft)'
                              : 'var(--bg-inset)',
                            border: '1px solid var(--border-brass)',
                            borderRadius: '10px',
                            padding: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          <strong style={{ color: '#e0b768', fontSize: 'var(--text-sm)' }}>
                            {card.title}
                          </strong>
                          <strong className="body-text">{card.headline}</strong>
                          <p className="muted-text">{card.detail}</p>
                        </div>
                      ))}

                      {privateState.spyGrimoire && (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => setShowSpyModal(true)}
                        >
                          <Eye size={16} />
                          스파이 전체 역할표 열람
                        </button>
                      )}

                      {privateState.alive ? (
                        privateState.nightConfirmed ? (
                          <p className="muted-text tabular">
                            확인 완료! 다른 생존자들을 기다리는 중 (
                            {livingConfirmedCount}/{livingPlayers.length}명)
                          </p>
                        ) : (
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={actionBusy}
                            onClick={() =>
                              void runGuardedAction({
                                type: 'confirm_night_result',
                                playerId: myId,
                                nightNumber: publicState.dayNumber,
                              })
                            }
                          >
                            {actionBusy ? '전송 중...' : '확인 완료 (아침으로 이동)'}
                          </button>
                        )
                      ) : (
                        <p className="muted-text tabular">
                          생존자 확인 대기 중 ({livingConfirmedCount}/
                          {livingPlayers.length}명)
                        </p>
                      )}
                    </>
                  )}

                  {/* 낮에도 이전 밤에 받은 내 정보/마도서 다시 보기 */}
                  {publicState.phase !== 'night_result' &&
                    privateState.spyGrimoire && (
                      <>
                        <div className="divider-line" />
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => setShowSpyModal(true)}
                        >
                          <Eye size={16} />
                          지난밤 전체 역할표 다시 보기
                        </button>
                      </>
                    )}

                  {publicState.phase !== 'night_result' &&
                    privateState.nightHistory.length > 0 && (
                      <>
                        <div className="divider-line" />
                        <h3 className="section-heading" style={{ fontSize: '1rem' }}>
                          지금까지 받은 내 비밀 기록
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {[...privateState.nightHistory]
                            .reverse()
                            .map((round, rIdx) =>
                              round.cards.map((card, cIdx) => (
                                <div
                                  key={`${round.nightNumber}-${rIdx}-${cIdx}`}
                                  style={{
                                    background: card.isEvilAlert
                                      ? 'var(--accent-crimson-soft)'
                                      : 'var(--bg-inset)',
                                    border: '1px solid var(--border-subtle)',
                                    borderRadius: '10px',
                                    padding: '10px 12px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '3px',
                                  }}
                                >
                                  <span
                                    style={{
                                      color: '#e0b768',
                                      fontSize: 'var(--text-sm)',
                                      fontWeight: 600,
                                    }}
                                  >
                                    {round.nightNumber}일차 · {card.title}
                                  </span>
                                  <strong className="body-text">{card.headline}</strong>
                                  <span className="muted-text">{card.detail}</span>
                                </div>
                              )),
                            )}
                        </div>
                      </>
                    )}
                </div>
              )}
            </section>

            {isNightPhase && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setHelpNav((prev) => ({ subTab: 'night', nonce: prev.nonce + 1 }));
                  setTab('help');
                }}
              >
                <HelpCircle size={16} />
                밤 진행이 처음이신가요? 밤 흐름 가이드 보기
              </button>
            )}

            {/* 낮 동안 내 역할 탭에서도 빠르게 지목/처단자 접근 */}
            {(publicState.phase === 'day_discuss' ||
              publicState.phase === 'day_nomination') && (
              <section className="surface-panel">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <h2 className="section-heading">낮 행동 빠른 메뉴</h2>
                  {timerText && (
                    <strong
                      className="tabular"
                      style={{ color: 'var(--accent-brass-bright)', fontSize: '1.1rem' }}
                    >
                      {timerText}
                    </strong>
                  )}
                </div>

                {isHost && publicState.phase === 'day_discuss' && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={actionBusy}
                    onClick={() =>
                      void runGuardedAction({
                        type: 'start_nomination_phase',
                        playerId: myId,
                        dayNumber: publicState.dayNumber,
                      })
                    }
                  >
                    <Gavel size={16} />
                    토론 종료 및 지목 시작
                  </button>
                )}

                {privateState.alive && !privateState.slayerUsed && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => {
                      setSlayerTarget('');
                      setShowSlayerModal(true);
                    }}
                  >
                    <Crosshair size={16} />
                    처단자 공개 선언 (가짜 선언 포함 1회)
                  </button>
                )}

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setTab('square')}
                >
                  <Users size={16} />
                  마을 광장으로 이동 (지목·투표)
                </button>
              </section>
            )}
          </>
        )}

        {tab === 'square' && publicState.phase !== 'game_over' && (
          <div className="responsive-grid">
            <section className="surface-panel brass">
              <TownSquareRing
                publicState={publicState}
                myPlayerId={myId}
                timerText={timerText}
                selectedPlayerId={nomineeChoice}
                onSelectPlayer={(pid) => {
                  if (
                    publicState.phase !== 'day_nomination' ||
                    !privateState.alive ||
                    me?.nominatedToday
                  ) {
                    return;
                  }
                  const target = playerById.get(pid);
                  if (!target || target.wasNominatedToday) return;
                  if (!publicState.settings.allowSelfNomination && pid === myId) return;
                  setNomineeChoice(pid);
                }}
              />
            </section>

            {/* 현재 순차 투표 카드 */}
            {publicState.phase === 'day_voting' && publicState.activeNomination && (
              <section className="surface-panel crimson">
                <h2 className="section-heading">
                  {playerById.get(publicState.activeNomination.nominatorId)?.name} →{' '}
                  {playerById.get(publicState.activeNomination.nomineeId)?.name} 처형 투표
                </h2>
                <p className="muted-text tabular">
                  현재 차례:{' '}
                  <strong style={{ color: '#f1e8d8' }}>
                    {activeVoterId ? playerById.get(activeVoterId)?.name : ''}
                  </strong>{' '}
                  · 필요 과반: {publicState.activeNomination.requiredVotes}표 · 현재 찬성:{' '}
                  {
                    Object.values(publicState.activeNomination.votes).filter(
                      (v) => v === 'yes',
                    ).length
                  }
                  표
                </p>

                {activeVoterId === myId ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <p className="body-text" style={{ color: '#ffd9a0', fontWeight: 700 }}>
                      당신의 투표 차례입니다!
                    </p>
                    {butlerStatus === 'blocked' && (
                      <p className="muted-text" style={{ color: '#ffb4b9' }}>
                        집사 규칙: 주인({butlerMaster?.name})이 찬성하지 않아 기권만
                        가능합니다.
                      </p>
                    )}
                    {butlerStatus === 'pending' && (
                      <p className="muted-text" style={{ color: '#84bdf2' }}>
                        집사 규칙: 주인({butlerMaster?.name})이 아직 투표 전이므로 찬성을
                        누르면 주인의 선택에 연동됩니다.
                      </p>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={butlerStatus === 'blocked' || actionBusy}
                        onClick={() =>
                          void runGuardedAction({
                            type: 'cast_vote',
                            playerId: myId,
                            vote: 'yes',
                            nomineeId: publicState.activeNomination!.nomineeId,
                            voterIndex: publicState.activeNomination!.currentVoterIndex,
                          })
                        }
                      >
                        {privateState.alive ? '찬성 (손들기)' : '유령표 사용 (찬성)'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={actionBusy}
                        onClick={() =>
                          void runGuardedAction({
                            type: 'cast_vote',
                            playerId: myId,
                            vote: 'no',
                            nomineeId: publicState.activeNomination!.nomineeId,
                            voterIndex: publicState.activeNomination!.currentVoterIndex,
                          })
                        }
                      >
                        기권
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="muted-text">
                    시계방향으로 한 명씩 투표 중입니다. 차례가 오면 진동과 함께 버튼이
                    열립니다.
                  </p>
                )}
              </section>
            )}

            {/* 낮 토론 & 지목 컨트롤 */}
            {publicState.phase === 'day_discuss' && (
              <section className="surface-panel">
                <h2 className="section-heading">자유 밀담 및 공개 토론</h2>
                <p className="muted-text">
                  서로 자유롭게 구석 밀담이나 전체 토론을 나누세요. 준비가 끝나면 방장이
                  지목 단계를 엽니다.
                </p>
                {privateState.alive && !privateState.slayerUsed && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => {
                      setSlayerTarget('');
                      setShowSlayerModal(true);
                    }}
                  >
                    <Crosshair size={16} />
                    처단자 공개 선언
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={actionBusy}
                    onClick={() =>
                      void runGuardedAction({
                        type: 'start_nomination_phase',
                        playerId: myId,
                        dayNumber: publicState.dayNumber,
                      })
                    }
                  >
                    <Gavel size={16} />
                    토론 종료 및 지목 시작
                  </button>
                )}
              </section>
            )}

            {publicState.phase === 'day_nomination' && (
              <section className="surface-panel">
                <h2 className="section-heading">처형 지목하기</h2>
                {privateState.alive ? (
                  me?.nominatedToday ? (
                    <p className="muted-text">오늘 지목권을 이미 사용했습니다.</p>
                  ) : (
                    <>
                      <p className="muted-text">
                        위 원형 광장에서 지목할 사람을 누르거나 아래에서 선택하세요. (1인 1일
                        1회)
                      </p>
                      <select
                        className="select-input"
                        value={nomineeChoice}
                        onChange={(e) => setNomineeChoice(e.target.value)}
                      >
                        <option value="">지목할 플레이어 선택...</option>
                        {publicState.players
                          .filter(
                            (p) =>
                              !p.wasNominatedToday &&
                              (publicState.settings.allowSelfNomination || p.id !== myId),
                          )
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} {!p.alive ? '(사망)' : ''}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={!nomineeChoice || actionBusy}
                        onClick={() => {
                          if (!nomineeChoice) return;
                          void runGuardedAction({
                            type: 'nominate',
                            playerId: myId,
                            nomineeId: nomineeChoice,
                          });
                        }}
                      >
                        <Gavel size={16} />
                        선택한 플레이어 지목하기
                      </button>
                    </>
                  )
                ) : (
                  <p className="muted-text">
                    사망한 상태에서는 지목할 수 없습니다(유령 투표만 1회 가능).
                  </p>
                )}

                {privateState.alive && !privateState.slayerUsed && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => {
                      setSlayerTarget('');
                      setShowSlayerModal(true);
                    }}
                  >
                    <Crosshair size={16} />
                    처단자 공개 선언
                  </button>
                )}

                {isHost && (
                  <>
                    <div className="divider-line" />
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={actionBusy}
                      onClick={() =>
                        void runGuardedAction({
                          type: 'end_day',
                          playerId: myId,
                          dayNumber: publicState.dayNumber,
                        })
                      }
                    >
                      오늘 지목 마감 및 밤으로 넘어가기
                    </button>
                  </>
                )}
              </section>
            )}
          </div>
        )}

        {tab === 'help' && (
          <HelpGuide
            currentRoleId={privateState.perceivedRole}
            currentPlayerCount={publicState.players.length}
            initialSubTab={helpNav.subTab}
            initialSubTabNonce={helpNav.nonce}
          />
        )}

        {tab === 'notes' && (
          <NotesTab
            publicState={publicState}
            notebook={notebook}
            onChangeFreeMemo={handleFreeMemoChange}
            onChangePlayerNote={handlePlayerNoteChange}
            onClearAll={handleClearNotebook}
          />
        )}

        {/* 방장 비상 관리 패널 (폰 배터리 방전 등으로 멈췄을 때 진행 스킵) */}
        {isHost && publicState.phase !== 'game_over' && (
          <section className="surface-panel" style={{ opacity: 0.9 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldAlert size={16} color="#c89b4b" />
              <strong className="body-text">방장 진행 관리</strong>
            </div>
            <p className="muted-text">
              누군가 화면을 닫거나 배터리 방전으로 멈춘 경우에만 현재 단계를 강제로
              진행하세요.
            </p>
            {!confirmForceAdvance ? (
              <button
                type="button"
                className="btn-ghost"
                disabled={actionBusy}
                onClick={() => setConfirmForceAdvance(true)}
              >
                현재 단계 강제 다음 진행
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-danger"
                  disabled={actionBusy}
                  onClick={() => {
                    setConfirmForceAdvance(false);
                    void runGuardedAction({
                      type: 'host_force_advance',
                      playerId: myId,
                    });
                  }}
                >
                  정말 강제 진행하기
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setConfirmForceAdvance(false)}
                >
                  취소
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      <nav className="bottom-nav" aria-label="하단 내비게이션">
        <button
          type="button"
          className={`nav-tab ${tab === 'role' ? 'active' : ''}`}
          onClick={() => setTab('role')}
        >
          <Eye size={18} />
          <span>내 역할</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${tab === 'square' ? 'active' : ''}`}
          onClick={() => setTab('square')}
        >
          <Compass size={18} />
          <span>마을 광장</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${tab === 'help' ? 'active' : ''}`}
          onClick={() => setTab('help')}
        >
          <HelpCircle size={18} />
          <span>도움말</span>
        </button>
        <button
          type="button"
          className={`nav-tab ${tab === 'notes' ? 'active' : ''}`}
          onClick={() => setTab('notes')}
        >
          <FileText size={18} />
          <span>메모</span>
        </button>
      </nav>

      {showSlayerModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="처단자 공개 선언">
          <div className="modal-sheet">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="section-heading">처단자 공개 사격 선언</h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowSlayerModal(false)}
              >
                취소
              </button>
            </div>
            <p className="muted-text">
              처단자가 아닌 사람도 속임수로 한 번 공개 선언해 볼 수 있습니다. 실제 건강한
              처단자가 악마를 맞히면 대상이 즉시 사망합니다.
            </p>
            <div className="target-list">
              {publicState.players
                .filter((p) => p.alive && p.id !== myId)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`target-btn ${slayerTarget === p.id ? 'selected' : ''}`}
                    onClick={() => setSlayerTarget(p.id)}
                  >
                    <span>{p.name}</span>
                  </button>
                ))}
            </div>
            <button
              type="button"
              className="btn-danger"
              disabled={!slayerTarget || actionBusy}
              onClick={() => {
                if (!slayerTarget) return;
                void runGuardedAction({
                  type: 'use_slayer',
                  playerId: myId,
                  targetId: slayerTarget,
                });
                setShowSlayerModal(false);
              }}
            >
              공개 사격 실행!
            </button>
          </div>
        </div>
      )}

      {showSpyModal && privateState.spyGrimoire && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="스파이 전체 역할표">
          <div className="modal-sheet">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="section-heading">스파이 전체 역할표</h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowSpyModal(false)}
              >
                닫기
              </button>
            </div>
            <GrimoireTable entries={privateState.spyGrimoire} />
          </div>
        </div>
      )}

      {showLeaveModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="방 나가기 확인">
          <div className="modal-sheet">
            <h2 className="section-heading">현재 방에서 나갈까요?</h2>
            <p className="muted-text">
              {isHost
                ? '방장이 나가면 이 기기에서 게임 진행이 일시 멈춥니다. 같은 방 코드·닉네임·PIN으로 다시 들어오면 이어서 진행할 수 있고, 새 방을 만들고 싶다면 바로 나가시면 됩니다.'
                : '로비 화면으로 돌아갑니다. 진행 중인 게임에 다시 합류하려면 같은 방 코드·닉네임·4자리 PIN으로 입장하세요.'}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                className="btn-danger"
                onClick={() => {
                  setShowLeaveModal(false);
                  void room.leaveRoom();
                }}
              >
                <LogOut size={16} />
                방 나가기
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowLeaveModal(false)}
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
