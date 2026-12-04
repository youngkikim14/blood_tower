import React, { useState } from 'react';
import { Flame, HelpCircle, Users } from 'lucide-react';
import { HelpModal } from '@components/HelpGuide';
import type { ClocktowerRoomHook } from '@sync/useClocktowerRoom';

interface LobbyScreenProps {
  room: ClocktowerRoomHook;
}

export function LobbyScreen({ room }: LobbyScreenProps): React.ReactElement {
  const urlParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const urlRoom =
    urlParams
      ?.get('room')
      ?.trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) ?? '';

  const [tab, setTab] = useState<'create' | 'join'>(urlRoom ? 'join' : 'create');
  const [roomCode, setRoomCode] = useState<string>(urlRoom);
  const [name, setName] = useState<string>('');
  const [pin, setPin] = useState<string>('');
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'create') {
      await room.createRoom(name, pin);
    } else {
      await room.joinRoom(roomCode, name, pin);
    }
  };

  return (
    <div className="app-shell">
      <main className="lobby-scroll">
        <header className="brand-header">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <h1 className="brand-title">시계탑에 흐른 피</h1>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setShowHelpModal(true)}
            >
              <HelpCircle size={15} />
              도움말
            </button>
          </div>
          <p className="brand-desc">
            사회자 없이 각자의 스마트폰만으로 즐기는 점철되는 혼란(Trouble Brewing)
          </p>
        </header>

        {room.error && (
          <div className="error-banner" role="alert">
            <span>{room.error}</span>
            <button type="button" className="btn-ghost" onClick={room.clearError}>
              닫기
            </button>
          </div>
        )}

        <div className="responsive-grid">
          <section className="surface-panel brass">
            <div className="segmented" role="tablist" aria-label="입장 방식 선택">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'create'}
                className={`segmented-btn ${tab === 'create' ? 'active' : ''}`}
                onClick={() => {
                  setTab('create');
                  room.clearError();
                }}
              >
                새 방 만들기
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'join'}
                className={`segmented-btn ${tab === 'join' ? 'active' : ''}`}
                onClick={() => {
                  setTab('join');
                  room.clearError();
                }}
              >
                방 코드로 입장
              </button>
            </div>

            <form onSubmit={handleSubmit} className="field-group" style={{ gap: '12px' }}>
              {tab === 'join' && (
                <div className="field-group">
                  <label className="field-label" htmlFor="room-code">
                    4자리 방 코드
                  </label>
                  <input
                    id="room-code"
                    className="text-input tabular"
                    value={roomCode}
                    onChange={(e) =>
                      setRoomCode(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, '')
                          .slice(0, 4),
                      )
                    }
                    placeholder="예: K7M2"
                    maxLength={4}
                    autoComplete="off"
                  />
                </div>
              )}

              <div className="field-group">
                <label className="field-label" htmlFor="player-name">
                  닉네임 (실명 추천)
                </label>
                <input
                  id="player-name"
                  className="text-input"
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 12))}
                  placeholder="친구들이 알아볼 이름"
                  maxLength={12}
                  autoComplete="off"
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="player-pin">
                  재입장용 숫자 4자리 PIN
                </label>
                <input
                  id="player-pin"
                  className="text-input tabular"
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="예: 1234 (브라우저 꺼져도 복구 가능)"
                  maxLength={4}
                />
              </div>

              <button type="submit" className="btn-primary" disabled={room.busy}>
                {tab === 'create' ? <Flame size={18} /> : <Users size={18} />}
                {room.busy
                  ? '연결 중...'
                  : tab === 'create'
                    ? '방 열고 방장 되기'
                    : '마을에 입장하기'}
              </button>
            </form>
          </section>

          <section className="surface-panel">
            <h2 className="section-heading">사회자 없이 플레이하는 핵심 규칙</h2>
            <p className="muted-text">
              1. 7~15인(10인 최적화)이 각자 스마트폰으로 비밀 역할과 밤 결과를 확인합니다.
            </p>
            <p className="muted-text">
              2. 밤마다 능력이 없는 역할도 비밀 메모를 선택해 조작 시간으로 정체가 들키지
              않습니다.
            </p>
            <p className="muted-text">
              3. 대화·밀담은 직접 말로 나누고, 지목·시계방향 투표·유령 투표권·처형 판정은 앱이
              자동 처리합니다.
            </p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowHelpModal(true)}
            >
              <HelpCircle size={16} />
              게임 룰 및 22종 직업 능력 미리 보기
            </button>
          </section>
        </div>
      </main>

      <HelpModal open={showHelpModal} onClose={() => setShowHelpModal(false)} />
    </div>
  );
}
