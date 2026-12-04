import React from 'react';
import { CATEGORY_LABEL_KO, ROLE_LIST, ROLES } from '@data/troubleBrewing';
import type { PublicRoomState, RoleId, SpyGrimoireEntry } from '@domain/types';

interface NotesTabProps {
  publicState: PublicRoomState;
  notes: Record<string, { roleGuess: string; memo: string }>;
  onChangeNote: (playerId: string, roleGuess: string, memo: string) => void;
}

export function NotesTab({
  publicState,
  notes,
  onChangeNote,
}: NotesTabProps): React.ReactElement {
  return (
    <section className="surface-panel">
      <h2 className="section-heading">개인 추리 메모장</h2>
      <p className="muted-text">
        내 기기에만 저장되며 다른 사람과 공유되지 않습니다.
      </p>
      <div className="responsive-grid">
        {publicState.players.map((p, idx) => {
          const cur = notes[p.id] ?? { roleGuess: '', memo: '' };
          return (
            <div
              key={p.id}
              style={{
                borderBottom: '1px solid var(--border-subtle)',
                paddingBottom: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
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
                <select
                  className="select-input"
                  style={{ width: '54%', padding: '6px 8px', fontSize: 'var(--text-sm)' }}
                  value={cur.roleGuess}
                  onChange={(e) => onChangeNote(p.id, e.target.value, cur.memo)}
                >
                  <option value="">추정 역할 선택...</option>
                  {ROLE_LIST.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nameKo} ({CATEGORY_LABEL_KO[r.category]})
                    </option>
                  ))}
                </select>
              </div>
              <input
                className="text-input"
                style={{ padding: '8px 10px', fontSize: 'var(--text-sm)' }}
                value={cur.memo}
                onChange={(e) => onChangeNote(p.id, cur.roleGuess, e.target.value)}
                placeholder="대화 내용, 의심 근거 메모..."
              />
            </div>
          );
        })}
      </div>
    </section>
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
          악마 블러프: {bluffs.map((b) => ROLES[b].nameKo).join(', ')}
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
              <div style={{ color: '#a9a296' }}>레드헤링</div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
