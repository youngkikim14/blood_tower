import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CATEGORY_LABEL_KO, ROLE_LIST, ROLES } from '@data/troubleBrewing';
import type { PublicRoomState, RoleId, SpyGrimoireEntry } from '@domain/types';
import type { NoteStance, PlayerNotebook } from '@sync/identity';

interface NotesTabProps {
  publicState: PublicRoomState;
  notebook: PlayerNotebook;
  onChangeFreeMemo: (text: string) => void;
  onChangePlayerNote: (
    playerId: string,
    roleGuess: string,
    stance: NoteStance,
    memo: string,
  ) => void;
  onClearAll: () => void;
}

const STANCE_OPTIONS: { value: NoteStance; label: string; color?: string }[] = [
  { value: '', label: '미정' },
  { value: 'good', label: '선', color: '#84bdf2' },
  { value: 'suspect', label: '의심', color: '#e0b768' },
  { value: 'evil', label: '악', color: '#f07b82' },
];

export function NotesTab({
  publicState,
  notebook,
  onChangeFreeMemo,
  onChangePlayerNote,
  onClearAll,
}: NotesTabProps): React.ReactElement {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <section className="surface-panel brass">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <h2 className="section-heading">내 자유 메모장</h2>
          {!confirmClear ? (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 size={14} />
              초기화
            </button>
          ) : (
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn-ghost"
                style={{ color: '#ffb4b9', borderColor: 'rgba(201, 59, 68, 0.5)' }}
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
              >
                정말 모두 지우기
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setConfirmClear(false)}
              >
                취소
              </button>
            </div>
          )}
        </div>
        <p className="muted-text">
          내 스마트폰에만 자동 저장되며 다른 플레이어에게 절대 보이지 않습니다.
        </p>
        <textarea
          rows={5}
          className="textarea-input"
          value={notebook.freeMemo}
          onChange={(e) => onChangeFreeMemo(e.target.value)}
          placeholder="예) 1일차: 민수(세탁부) -> 영희/철수 중 점쟁이&#10;영희(공감인 1), 지수·수진 구석 밀담&#10;악마 후보: ..."
        />
      </section>

      <section className="surface-panel">
        <h2 className="section-heading">플레이어별 추리 기록</h2>
        <p className="muted-text">
          친구마다 선/의심/악 표시, 주장한 역할, 짧은 메모를 정리해 두세요.
        </p>
        <div className="responsive-grid">
          {publicState.players.map((p, idx) => {
            const cur = notebook.byPlayer[p.id] ?? {
              roleGuess: '',
              stance: '' as NoteStance,
              memo: '',
            };
            return (
              <div
                key={p.id}
                className="role-help-card"
                style={{ gap: '8px' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <strong className="body-text">
                    {idx + 1}. {p.name} {!p.alive ? '(사망)' : ''}
                  </strong>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, auto)',
                      gap: '4px',
                    }}
                  >
                    {STANCE_OPTIONS.map((opt) => {
                      const active = cur.stance === opt.value;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            onChangePlayerNote(p.id, cur.roleGuess, opt.value, cur.memo)
                          }
                          style={{
                            border: active
                              ? `1px solid ${opt.color ?? '#c89b4b'}`
                              : '1px solid var(--border-subtle)',
                            background: active
                              ? 'rgba(200, 155, 75, 0.16)'
                              : 'var(--bg-surface)',
                            color: active
                              ? (opt.color ?? 'var(--text-primary)')
                              : 'var(--text-secondary)',
                            borderRadius: '6px',
                            padding: '4px 7px',
                            fontSize: '0.75rem',
                            fontWeight: active ? 700 : 500,
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <select
                  className="select-input"
                  style={{ padding: '7px 8px', fontSize: 'var(--text-sm)' }}
                  value={cur.roleGuess}
                  onChange={(e) =>
                    onChangePlayerNote(p.id, e.target.value, cur.stance, cur.memo)
                  }
                >
                  <option value="">추정 / 주장 역할 선택...</option>
                  {ROLE_LIST.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nameKo} ({CATEGORY_LABEL_KO[r.category]})
                    </option>
                  ))}
                </select>

                <input
                  className="text-input"
                  style={{ padding: '8px 10px', fontSize: 'var(--text-sm)' }}
                  value={cur.memo}
                  onChange={(e) =>
                    onChangePlayerNote(p.id, cur.roleGuess, cur.stance, e.target.value)
                  }
                  placeholder="대화 내용, 의심 근거, 능력 주장..."
                />
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function GrimoireTable({
  entries,
  bluffs,
}: {
  entries: SpyGrimoireEntry[];
  bluffs?: RoleId[];
}): React.ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {bluffs && bluffs.length > 0 && (
        <p className="muted-text">
          악마 거짓 신분 3직업: {bluffs.map((b) => ROLES[b].nameKo).join(', ')}
        </p>
      )}
      {entries.map((e, idx) => (
        <div
          key={e.playerId}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '8px 0',
            borderBottom: '1px solid var(--border-subtle)',
            gap: '8px',
          }}
        >
          <div>
            <strong className="body-text">
              {idx + 1}. {e.name} {!e.alive ? '(사망)' : ''}
            </strong>
            <div className="muted-text">
              {e.trueRole === 'drunk'
                ? `주정뱅이 (본인은 ${ROLES[e.perceivedRole].nameKo}로 인식)`
                : `${ROLES[e.trueRole].nameKo} (${ROLES[e.trueRole].nameEn})`}
            </div>
          </div>
          <div style={{ textAlign: 'right', fontSize: 'var(--text-sm)' }}>
            <span className={e.team === 'good' ? 'role-good' : 'role-evil'}>
              {e.team === 'good' ? '선' : '악'}
            </span>
            {e.poisoned && (
              <div style={{ color: '#e0b768' }}>중독</div>
            )}
            {e.protectedByMonk && (
              <div style={{ color: '#5ca47a' }}>수도승 보호</div>
            )}
            {e.isRedHerring && (
              <div style={{ color: '#a9a296' }}>점쟁이 가짜 신호(함정 1명)</div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
