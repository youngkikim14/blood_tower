import React, { useEffect, useState } from 'react';
import { Flame, HelpCircle, KeyRound, Radio, Settings2, Users } from 'lucide-react';
import { HelpModal } from '@components/HelpGuide';
import {
  clearFirebaseConfig,
  isEnvFirebaseConfigured,
  loadFirebaseConfig,
  saveFirebaseConfig,
  type FirebaseClientConfig,
} from '@sync/firebaseConfig';
import type { ClocktowerRoomHook } from '@sync/useClocktowerRoom';

interface LobbyScreenProps {
  room: ClocktowerRoomHook;
}

export function LobbyScreen({ room }: LobbyScreenProps): React.ReactElement {
  const urlParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const urlRoom = urlParams?.get('room')?.toUpperCase() ?? '';

  const [tab, setTab] = useState<'create' | 'join'>(urlRoom ? 'join' : 'create');
  const [roomCode, setRoomCode] = useState<string>(urlRoom);
  const [name, setName] = useState<string>('');
  const [pin, setPin] = useState<string>('');
  const [showFbModal, setShowFbModal] = useState<boolean>(false);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);

  const [cfgJson, setCfgJson] = useState<string>('');
  const [apiKey, setApiKey] = useState<string>('');
  const [databaseURL, setDatabaseURL] = useState<string>('');
  const [projectId, setProjectId] = useState<string>('');
  const [cfgError, setCfgError] = useState<string | null>(null);

  useEffect(() => {
    const existing = loadFirebaseConfig();
    if (existing) {
      setApiKey(existing.apiKey);
      setDatabaseURL(existing.databaseURL);
      setProjectId(existing.projectId);
    }
  }, [showFbModal]);

  const handleApplyJson = () => {
    setCfgError(null);
    try {
      // JS 객체 리터럴 형태(따옴표 없는 키)를 붙여넣어도 최대한 파싱 지원
      const cleaned = cfgJson
        .replace(/const\s+\w+\s*=\s*/, '')
        .replace(/;\s*$/, '')
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
        .replace(/'/g, '"');
      const parsed = JSON.parse(cleaned) as Partial<FirebaseClientConfig>;
      if (!parsed.apiKey || !parsed.databaseURL || !parsed.projectId) {
        setCfgError('apiKey, databaseURL, projectId가 모두 포함되어야 합니다.');
        return;
      }
      saveFirebaseConfig({
        apiKey: parsed.apiKey,
        authDomain: parsed.authDomain,
        databaseURL: parsed.databaseURL,
        projectId: parsed.projectId,
        appId: parsed.appId,
      });
      room.refreshFirebaseConfig();
      setShowFbModal(false);
    } catch {
      setCfgError('올바른 JSON/객체 형식이 아닙니다. 아래 개별 입력칸을 이용해 주세요.');
    }
  };

  const handleSaveFields = (e: React.FormEvent) => {
    e.preventDefault();
    setCfgError(null);
    if (!apiKey.trim() || !databaseURL.trim() || !projectId.trim()) {
      setCfgError('세 가지 필수 값을 모두 입력하세요.');
      return;
    }
    saveFirebaseConfig({
      apiKey: apiKey.trim(),
      databaseURL: databaseURL.trim().replace(/\/$/, ''),
      projectId: projectId.trim(),
    });
    room.refreshFirebaseConfig();
    setShowFbModal(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (room.syncMode === 'firebase' && !room.hasFirebaseConfig) {
      setShowFbModal(true);
      return;
    }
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
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase().slice(0, 4))}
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <section className="surface-panel">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Radio size={16} color="#c89b4b" />
              <span className="body-text" style={{ fontWeight: 600 }}>
                동기화 모드
              </span>
            </div>
            {room.syncMode === 'firebase' && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowFbModal(true)}
              >
                <Settings2 size={14} />
                {room.hasFirebaseConfig ? 'Firebase 설정됨' : 'Firebase 설정 필요'}
              </button>
            )}
          </div>

          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${room.syncMode === 'firebase' ? 'active' : ''}`}
              onClick={() => room.setSyncMode('firebase')}
            >
              실전 (Firebase)
            </button>
            <button
              type="button"
              className={`segmented-btn ${room.syncMode === 'local' ? 'active' : ''}`}
              onClick={() => room.setSyncMode('local')}
            >
              로컬 테스트
            </button>
          </div>

          <p className="muted-text">
            {room.syncMode === 'firebase'
              ? room.hasFirebaseConfig
                ? 'Firebase Realtime Database에 연결 준비가 완료되었습니다. LTE/5G에서도 안정적으로 동작합니다.'
                : '방장 기기에서 Firebase 설정을 1회 입력하면, 생성되는 QR 코드에 설정이 자동 포함되어 친구들은 별도 입력 없이 바로 입장합니다.'
              : '동일 브라우저에서 여러 탭을 열어 서버 없이 10인 테스트를 진행할 수 있는 모드입니다.'}
          </p>
        </section>

        <section className="surface-panel">
          <h2 className="section-heading">사회자 없이 플레이하는 핵심 규칙</h2>
          <p className="muted-text">
            1. 7~15인(10인 최적화)이 각자 스마트폰으로 비밀 역할과 밤 결과를 확인합니다.
          </p>
          <p className="muted-text">
            2. 밤마다 능력이 없는 역할도 직감 메모를 선택해 조작 시간으로 정체가 들키지 않습니다.
          </p>
          <p className="muted-text">
            3. 대화·밀담은 직접 말로 나누고, 지목·시계방향 투표·유령 투표권·처형 판정은 앱이 자동 처리합니다.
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
        </div>
      </main>

      <HelpModal open={showHelpModal} onClose={() => setShowHelpModal(false)} />

      {showFbModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Firebase 연결 설정"
        >
          <div className="modal-sheet">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <h2 className="section-heading">Firebase Realtime DB 설정</h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowFbModal(false)}
              >
                닫기
              </button>
            </div>

            <p className="muted-text">
              Firebase 콘솔(무료 Spark 플랜) → 프로젝트 생성 → Realtime Database(테스트 모드 또는
              읽기/쓰기 허용) 생성 후 웹 앱 설정(`firebaseConfig`)을 붙여넣으세요.
            </p>

            {cfgError && <div className="error-banner">{cfgError}</div>}

            <div className="field-group">
              <label className="field-label" htmlFor="fb-json">
                방법 1: firebaseConfig 코드 통째로 붙여넣기
              </label>
              <textarea
                id="fb-json"
                rows={4}
                className="textarea-input"
                value={cfgJson}
                onChange={(e) => setCfgJson(e.target.value)}
                placeholder='{ apiKey: "...", databaseURL: "https://...-default-rtdb.firebaseio.com", projectId: "..." }'
              />
              <button type="button" className="btn-secondary" onClick={handleApplyJson}>
                <KeyRound size={16} />
                붙여넣은 설정 적용
              </button>
            </div>

            <div className="divider-line" />

            <form onSubmit={handleSaveFields} className="field-group" style={{ gap: '10px' }}>
              <span className="field-label">방법 2: 주요 항목 직접 입력</span>
              <input
                className="text-input"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="apiKey (예: AIzaSy...)"
              />
              <input
                className="text-input"
                value={databaseURL}
                onChange={(e) => setDatabaseURL(e.target.value)}
                placeholder="databaseURL (예: https://my-app-default-rtdb.asia-southeast1.firebasedatabase.app)"
              />
              <input
                className="text-input"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                placeholder="projectId (예: my-clocktower-app)"
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="submit" className="btn-primary">
                  저장하고 사용하기
                </button>
                {!isEnvFirebaseConfigured() && room.hasFirebaseConfig && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      clearFirebaseConfig();
                      room.refreshFirebaseConfig();
                      setApiKey('');
                      setDatabaseURL('');
                      setProjectId('');
                    }}
                  >
                    초기화
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
