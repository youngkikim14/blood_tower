import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  HelpCircle,
  LogOut,
  Play,
  Sliders,
} from 'lucide-react';
import { HelpModal } from '@components/HelpGuide';
import { QRCodeSVG } from 'qrcode.react';
import {
  CATEGORY_LABEL_KO,
  PLAYER_COUNT_DISTRIBUTION,
  ROLE_LIST,
} from '@data/troubleBrewing';
import type { DeckPresetId, PublicRoomState, RoleId } from '@domain/types';
import { validateCustomDeck } from '@engine/setup';
import {
  encodeConfigForUrl,
  isEnvFirebaseConfigured,
  loadFirebaseConfig,
} from '@sync/firebaseConfig';
import type { ClocktowerRoomHook } from '@sync/useClocktowerRoom';

interface WaitingRoomProps {
  room: ClocktowerRoomHook;
  publicState: PublicRoomState;
}

const PRESET_INFO: Record<DeckPresetId, { title: string; desc: string }> = {
  active_balanced: {
    title: '능동 능력 중심 (추천)',
    desc: '세탁부·조사관·공감인·점쟁이·장의사·수도승·처단자 등 매 턴 직접 능력을 쓰는 역할 우선 구성',
  },
  classic_intro: {
    title: '입문 표준 균형',
    desc: '처녀·까마귀지기·진홍빛 여인 등 점철되는 혼란 대표 조합 구성',
  },
  baron_chaos: {
    title: '남작 혼란 구성',
    desc: '남작(+2 외지인)을 포함해 주정뱅이·은둔자 등 추리 난이도를 높인 구성',
  },
  random: {
    title: '완전 무작위',
    desc: '인원별 진영 비율만 맞추어 22종 중에서 무작위 배정',
  },
  custom: {
    title: '직접 역할 선택',
    desc: '원하는 캐릭터를 인원수에 맞춰 직접 골라 게임 진행',
  },
};

export function WaitingRoom({
  room,
  publicState,
}: WaitingRoomProps): React.ReactElement {
  const isHost = room.session?.playerId === publicState.hostId;
  const [copied, setCopied] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [draftCustom, setDraftCustom] = useState<RoleId[]>(
    publicState.settings.customRoles,
  );

  const playerCount = publicState.players.length;
  const dist = PLAYER_COUNT_DISTRIBUTION[playerCount];

  const inviteUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    params.set('room', publicState.roomCode);
    if (room.syncMode === 'local') {
      params.set('mode', 'local');
    } else if (!isEnvFirebaseConfigured()) {
      const cfg = loadFirebaseConfig();
      if (cfg) {
        params.set('fb', encodeConfigForUrl(cfg));
      }
    }
    return `${base}?${params.toString()}`;
  }, [publicState.roomCode, room.syncMode]);

  const handleCopyInvite = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
      } else {
        throw new Error('clipboard unavailable');
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = inviteUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        // ignore clipboard fallback errors
      }
    }
  };

  const handleMoveSeat = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= publicState.players.length) return;
    const ids = publicState.players.map((p) => p.id);
    const tmp = ids[index]!;
    ids[index] = ids[targetIdx]!;
    ids[targetIdx] = tmp;
    void room.sendAction({
      type: 'reorder_seats',
      playerId: room.session!.playerId,
      orderedIds: ids,
    });
  };

  const customValidation = useMemo(
    () => validateCustomDeck(playerCount, draftCustom),
    [playerCount, draftCustom],
  );
  const savedCustomValidation = useMemo(
    () => validateCustomDeck(playerCount, publicState.settings.customRoles),
    [playerCount, publicState.settings.customRoles],
  );

  const canStart =
    isHost &&
    playerCount >= 5 &&
    playerCount <= 15 &&
    (publicState.settings.presetId !== 'custom' || savedCustomValidation.valid);

  const toggleCustomRole = (roleId: RoleId) => {
    setDraftCustom((prev) =>
      prev.includes(roleId)
        ? prev.filter((id) => id !== roleId)
        : [...prev, roleId],
    );
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div>
          <h1 className="top-bar-title">대기실 · 방 코드 {publicState.roomCode}</h1>
          <span className="top-bar-sub">
            현재 {playerCount}명 입장 {isHost ? '(당신은 방장)' : ''}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowHelpModal(true)}
          >
            <HelpCircle size={14} />
            도움말
          </button>
          <button type="button" className="btn-ghost" onClick={() => void room.leaveRoom()}>
            <LogOut size={14} />
            나가기
          </button>
        </div>
      </header>

      <main className="main-scroll" style={{ paddingBottom: '32px' }}>
        {room.error && (
          <div className="error-banner" role="alert">
            <span>{room.error}</span>
            <button type="button" className="btn-ghost" onClick={room.clearError}>
              닫기
            </button>
          </div>
        )}

        {!isHost &&
          room.session &&
          !publicState.players.some((p) => p.id === room.session!.playerId) && (
            <div className="announcement-box" role="status">
              <strong className="body-text">방장에게 입장 등록을 요청하는 중입니다...</strong>
              <span className="muted-text">
                몇 초가 지나도 목록에 내 이름이 뜨지 않으면 아래 버튼을 눌러 다시 요청하세요.
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  void room.sendAction({
                    type: 'join',
                    playerId: room.session!.playerId,
                    name: room.session!.name,
                    pin: room.session!.pin,
                  })
                }
              >
                입장 다시 요청하기
              </button>
            </div>
          )}

        <div className="responsive-grid">
        <section className="surface-panel brass" style={{ alignItems: 'center', textAlign: 'center' }}>
          <h2 className="section-heading">친구 초대 QR 코드</h2>
          <div
            style={{
              background: '#ffffff',
              padding: '10px',
              borderRadius: '12px',
              display: 'inline-flex',
            }}
          >
            <QRCodeSVG value={inviteUrl} size={148} />
          </div>
          <p className="muted-text">
            방 코드 <strong style={{ color: '#f1e8d8' }}>{publicState.roomCode}</strong>로
            입장하거나 QR을 스캔하세요.
          </p>
          <button type="button" className="btn-secondary" onClick={() => void handleCopyInvite()}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? '초대 링크 복사됨' : '초대 링크 복사'}
          </button>
        </section>

        <section className="surface-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="section-heading">시계방향 착석 순서 ({playerCount}/15명)</h2>
          </div>
          <p className="muted-text">
            요리사·공감인 계산과 시계방향 투표 순서가 실제 자리와 일치하도록 순서를 맞춰 주세요.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {publicState.players.map((p, idx) => (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '10px 12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="tabular muted-text" style={{ width: '22px' }}>
                    {idx + 1}.
                  </span>
                  <span className="body-text" style={{ fontWeight: 600 }}>
                    {p.name}
                    {p.id === publicState.hostId ? ' (방장)' : ''}
                    {p.id === room.session?.playerId ? ' · 나' : ''}
                  </span>
                </div>
                {isHost && (
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={idx === 0}
                      aria-label={`${p.name} 위로 이동`}
                      onClick={() => handleMoveSeat(idx, -1)}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={idx === publicState.players.length - 1}
                      aria-label={`${p.name} 아래로 이동`}
                      onClick={() => handleMoveSeat(idx, 1)}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="surface-panel" style={{ gridColumn: '1 / -1' }}>
          <h2 className="section-heading">인원 구성 및 덱 설정</h2>
          {dist ? (
            <p className="body-text tabular">
              {playerCount}인 표준 구성: 마을주민 {dist.townsfolk} · 외지인 {dist.outsiders} ·
              하수인 {dist.minions} · 악마 {dist.demons}
            </p>
          ) : (
            <p className="muted-text">
              현재 {playerCount}명입니다. 최소 5명 이상 입장하면 게임을 시작할 수 있습니다(7~15인 권장).
            </p>
          )}

          {isHost ? (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="deck-preset">
                  캐릭터 덱 구성 방식
                </label>
                <select
                  id="deck-preset"
                  className="select-input"
                  value={publicState.settings.presetId}
                  onChange={(e) => {
                    const nextPreset = e.target.value as DeckPresetId;
                    void room.sendAction({
                      type: 'update_settings',
                      playerId: room.session!.playerId,
                      settings: { presetId: nextPreset },
                    });
                    if (nextPreset === 'custom') {
                      setDraftCustom(publicState.settings.customRoles);
                      setShowCustomModal(true);
                    }
                  }}
                >
                  {(Object.keys(PRESET_INFO) as DeckPresetId[]).map((id) => (
                    <option key={id} value={id}>
                      {PRESET_INFO[id].title}
                    </option>
                  ))}
                </select>
                <p className="muted-text">
                  {PRESET_INFO[publicState.settings.presetId].desc}
                </p>
              </div>

              {publicState.settings.presetId === 'custom' && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setDraftCustom(publicState.settings.customRoles);
                    setShowCustomModal(true);
                  }}
                >
                  <Sliders size={16} />
                  커스텀 역할 선택 ({publicState.settings.customRoles.length}/{playerCount})
                </button>
              )}

              <div className="field-group">
                <label className="field-label" htmlFor="discuss-time">
                  낮 토론 기본 타이머
                </label>
                <select
                  id="discuss-time"
                  className="select-input"
                  value={publicState.settings.discussionSeconds}
                  onChange={(e) =>
                    void room.sendAction({
                      type: 'update_settings',
                      playerId: room.session!.playerId,
                      settings: { discussionSeconds: Number(e.target.value) },
                    })
                  }
                >
                  <option value={180}>3분</option>
                  <option value={240}>4분</option>
                  <option value={300}>5분</option>
                  <option value={420}>7분</option>
                  <option value={600}>10분 (10인 권장)</option>
                  <option value={900}>15분</option>
                  <option value={1200}>20분</option>
                </select>
              </div>

              {publicState.settings.presetId === 'custom' &&
                playerCount >= 5 &&
                !savedCustomValidation.valid && (
                  <div className="error-banner" role="alert">
                    <span>{savedCustomValidation.reason}</span>
                  </div>
                )}

              <button
                type="button"
                className="btn-primary"
                disabled={!canStart}
                onClick={() =>
                  void room.sendAction({
                    type: 'start_game',
                    playerId: room.session!.playerId,
                  })
                }
              >
                <Play size={18} />
                {playerCount < 5
                  ? `최소 5명 필요 (현재 ${playerCount}명)`
                  : publicState.settings.presetId === 'custom' &&
                      !savedCustomValidation.valid
                    ? '커스텀 역할 구성을 먼저 맞춰주세요'
                    : '역할 배정 및 게임 시작'}
              </button>
            </>
          ) : (
            <p className="muted-text">
              현재 선택된 덱: {PRESET_INFO[publicState.settings.presetId].title}. 방장이 시작하기를
              기다리는 중입니다.
            </p>
          )}
        </section>
        </div>
      </main>

      <HelpModal
        open={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        currentPlayerCount={playerCount}
      />

      {showCustomModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="커스텀 덱 구성">
          <div className="modal-sheet">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="section-heading">
                직접 역할 선택 ({draftCustom.length}/{playerCount})
              </h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowCustomModal(false)}
              >
                닫기
              </button>
            </div>

            {!customValidation.valid && (
              <div className="error-banner">{customValidation.reason}</div>
            )}

            {(['townsfolk', 'outsider', 'minion', 'demon'] as const).map((cat) => (
              <div key={cat} className="field-group">
                <span className="field-label">{CATEGORY_LABEL_KO[cat]}</span>
                <div className="target-list">
                  {ROLE_LIST.filter((r) => r.category === cat).map((role) => {
                    const selected = draftCustom.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        className={`target-btn ${selected ? 'selected' : ''}`}
                        onClick={() => toggleCustomRole(role.id)}
                      >
                        <span>{role.nameKo}</span>
                        {selected && <Check size={14} color="#c89b4b" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <button
              type="button"
              className="btn-primary"
              disabled={!customValidation.valid}
              onClick={() => {
                void room.sendAction({
                  type: 'update_settings',
                  playerId: room.session!.playerId,
                  settings: { presetId: 'custom', customRoles: draftCustom },
                });
                setShowCustomModal(false);
              }}
            >
              이 조합으로 저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
