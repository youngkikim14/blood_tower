import React, { useMemo, useState } from 'react';
import { HelpCircle, Search } from 'lucide-react';
import {
  CATEGORY_LABEL_KO,
  PLAYER_COUNT_DISTRIBUTION,
  ROLE_LIST,
  ROLES,
} from '@data/troubleBrewing';
import type { RoleCategory, RoleId } from '@domain/types';

interface HelpGuideProps {
  currentRoleId?: RoleId;
  currentPlayerCount?: number;
}

type HelpSubTab = 'rules' | 'roles' | 'order' | 'counts';
type CategoryFilter = 'all' | RoleCategory;

export function HelpGuide({
  currentRoleId,
  currentPlayerCount,
}: HelpGuideProps): React.ReactElement {
  const [subTab, setSubTab] = useState<HelpSubTab>('rules');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState<string>('');

  const filteredRoles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ROLE_LIST.filter((r) => {
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (!q) return true;
      return (
        r.nameKo.toLowerCase().includes(q) ||
        r.nameEn.toLowerCase().includes(q) ||
        r.abilitySummary.toLowerCase().includes(q) ||
        r.abilityDetail.toLowerCase().includes(q) ||
        r.playTip.toLowerCase().includes(q)
      );
    });
  }, [catFilter, query]);

  const myRole = currentRoleId ? ROLES[currentRoleId] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div className="segmented segmented-4" role="tablist" aria-label="도움말 섹션">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'rules'}
          className={`segmented-btn ${subTab === 'rules' ? 'active' : ''}`}
          onClick={() => setSubTab('rules')}
        >
          게임 룰
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'roles'}
          className={`segmented-btn ${subTab === 'roles' ? 'active' : ''}`}
          onClick={() => setSubTab('roles')}
        >
          직업 능력
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'order'}
          className={`segmented-btn ${subTab === 'order' ? 'active' : ''}`}
          onClick={() => setSubTab('order')}
        >
          밤 순서
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'counts'}
          className={`segmented-btn ${subTab === 'counts' ? 'active' : ''}`}
          onClick={() => setSubTab('counts')}
        >
          인원표
        </button>
      </div>

      {subTab === 'rules' && (
        <div className="responsive-grid">
          <section className="surface-panel brass" style={{ gridColumn: '1 / -1' }}>
            <h2 className="section-heading">사회자 없이 앱으로 진행하는 5단계</h2>
            <p className="body-text">
              <strong>① 방 생성 & QR 입장:</strong> 한 명이 방을 만들고 QR 코드를 띄우면
              나머지 친구들이 닉네임과 4자리 PIN으로 입장합니다(브라우저가 꺼져도 같은
              이름·PIN으로 즉시 복귀).
            </p>
            <p className="body-text">
              <strong>② 실제 앉은 순서 맞추기:</strong> 방장이 대기실에서 친구들 순서를 실제
              둥글게 앉은 시계방향 순서와 똑같이 맞춘 뒤 게임을 시작합니다.
            </p>
            <p className="body-text">
              <strong>③ 비밀 역할 & 밤 진행:</strong> 내 역할 탭의 가림막을 눌러 정체를
              확인하고 밤 행동을 제출합니다. 받은 밤 정보는 낮에도 내 역할 탭에서 언제든 다시
              볼 수 있습니다.
            </p>
            <p className="body-text">
              <strong>④ 낮 밀담 & 광장 투표:</strong> 서로 입으로 자유롭게 밀담·토론한 뒤,
              방장이 지목 단계를 열면 마을 광장에서 지목과 시계방향 순차 투표를 진행합니다.
            </p>
            <p className="body-text">
              <strong>⑤ 종료 및 마도서 복기:</strong> 승패가 갈리면 모든 플레이어의 실제
              역할·주정뱅이·독살 기록이 한 번에 공개됩니다.
            </p>
          </section>

          <section className="surface-panel brass">
            <h2 className="section-heading">처음 하는 사람을 위한 핵심 3가지</h2>
            <p className="body-text">
              <strong className="role-good">선한 팀(마을주민·외지인)</strong>은 낮 투표나
              처단자 능력으로 <strong>악마(임프)를 처형</strong>하면 승리하고,{' '}
              <strong className="role-evil">악한 팀(임프·하수인)</strong>은 생존자가{' '}
              <strong>2명 이하</strong>로 줄어들 때까지 버티면 승리합니다.
            </p>
            <div className="divider-line" />
            <p className="body-text">
              <strong>1. 모두가 고유 능력을 가집니다.</strong> 일반 마피아의 무능력 시민 없이
              22개 캐릭터 전원이 각자의 능력이나 승리 조건을 가집니다.
            </p>
            <p className="body-text">
              <strong>2. 죽어도 끝이 아닙니다.</strong> 사망한 뒤에도 낮 토론과 밀담에 계속
              참여하며, 남은 게임 동안 <strong>유령 투표권 1표</strong>를 결정적인 순간에
              행사할 수 있습니다.
            </p>
            <p className="body-text">
              <strong>3. 내 정보도 거짓일 수 있습니다.</strong> 독살범에게 중독되거나 자신이
              주정뱅이일 수 있으므로 서로의 증언을 교차 추리하세요.
            </p>
          </section>

          <section className="surface-panel">
            <h2 className="section-heading">하루 진행 순서</h2>
            <p className="body-text">
              <strong>1단계 · 밤 행동:</strong> 모든 플레이어가 각자 스마트폰으로 밤 행동을
              제출합니다. 밤에 능력이 없는 역할도 직감 메모를 선택해 조작 시간으로 정체가
              들키지 않습니다.
            </p>
            <p className="body-text">
              <strong>2단계 · 밤 결과 & 아침 발표:</strong> 첫날 밤에는 악팀 상견례와 악마의
              블러프 3역할이 공개되고, 둘째 밤부터 임프의 살해 여부가 아침에 공지됩니다.
            </p>
            <p className="body-text">
              <strong>3단계 · 자유 밀담 & 토론:</strong> 자리에서 일어나 2~3명씩 구석 밀담을
              나누거나 전체 토론으로 단서를 맞춥니다.
            </p>
            <p className="body-text">
              <strong>4단계 · 지목 & 시계방향 투표:</strong> 살아있는 플레이어는 하루 1회
              누군가를 지목할 수 있습니다(본인 지목 가능). 지목받은 사람 다음 자리부터
              시계방향으로 한 명씩 찬성·기권을 선택합니다.
            </p>
            <p className="body-text">
              <strong>5단계 · 처형 기준(On the Block):</strong> 살아있는 인원의 과반 이상을
              얻고 현재 최다 표를 넘어야 처형 후보가 됩니다. 동률이 나오면 처형 후보가
              해제되어 그날 아무도 처형되지 않습니다.
            </p>
          </section>

          <section className="surface-panel" style={{ gridColumn: '1 / -1' }}>
            <h2 className="section-heading">자주 헷갈리는 특수 규칙</h2>
            <div className="responsive-grid">
              <div className="role-help-card">
                <strong className="body-text">주정뱅이 vs 독살범 중독</strong>
                <p className="muted-text">
                  주정뱅이는 본인이 마을주민이라고 믿지만 게임 내내 가짜 정보를 받습니다.
                  독살범의 독은 그날 밤과 다음 날 낮 동안만 대상을 무력화합니다.
                </p>
              </div>
              <div className="role-help-card">
                <strong className="body-text">은둔자와 스파이의 오인정</strong>
                <p className="muted-text">
                  은둔자(선)는 악·하수인·악마로, 스파이(악)는 선·마을주민·외지인으로 감지될
                  수 있으며 이 능력은 사망한 뒤에도 유지됩니다.
                </p>
              </div>
              <div className="role-help-card">
                <strong className="body-text">임프 자결(스타패스) vs 진홍빛 여인</strong>
                <p className="muted-text">
                  임프가 밤에 스스로를 죽이면 살아있는 하수인이 새 임프가 되며 그날 밤 추가
                  살해는 없습니다. 낮에 악마가 죽더라도 직전 생존자가 5명 이상이고 건강한
                  진홍빛 여인이 살아있으면 즉시 승계됩니다.
                </p>
              </div>
              <div className="role-help-card">
                <strong className="body-text">집사 투표 & 처녀 · 성자 · 시장</strong>
                <p className="muted-text">
                  살아있는 집사는 주인이 찬성해야 투표할 수 있으나 죽으면 제약이 풀립니다.
                  처녀 첫 피지목(마을주민)은 지목자 즉시 처형, 성자 처형은 악팀 즉시 승리,
                  생존 3인 무처형(동률 포함)은 시장이 살아있을 때 선팀 승리입니다.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'roles' && (
        <section className="surface-panel">
          {myRole && (
            <div className="announcement-box">
              <strong className="body-text">
                내 현재 역할: {myRole.nameKo} ({myRole.nameEn}) · {myRole.timingLabel}
              </strong>
              <p className="muted-text">{myRole.playTip}</p>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '0 10px',
            }}
          >
            <Search size={16} color="#a9a296" />
            <input
              className="text-input"
              style={{ border: 'none', background: 'transparent', padding: '10px 4px' }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="직업 이름 또는 키워드 검색 (예: 독살, 처형, 보호)"
            />
          </div>

          <div className="segmented segmented-5" role="tablist" aria-label="진영 필터">
            {(
              [
                ['all', '전체'],
                ['townsfolk', '주민'],
                ['outsider', '외지인'],
                ['minion', '하수인'],
                ['demon', '악마'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={catFilter === key}
                className={`segmented-btn ${catFilter === key ? 'active' : ''}`}
                onClick={() => setCatFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="responsive-grid">
            {filteredRoles.map((r) => (
              <article key={r.id} className="role-help-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: '8px',
                  }}
                >
                  <strong
                    className={r.team === 'good' ? 'role-good' : 'role-evil'}
                    style={{ fontSize: '1rem' }}
                  >
                    {r.nameKo} ({r.nameEn})
                  </strong>
                  <span className="muted-text">
                    {CATEGORY_LABEL_KO[r.category]} · {r.timingLabel}
                  </span>
                </div>
                <p className="body-text" style={{ fontWeight: 600 }}>
                  {r.abilitySummary}
                </p>
                <p className="muted-text">{r.abilityDetail}</p>
                <p className="role-help-tip">실전 팁: {r.playTip}</p>
              </article>
            ))}
          </div>

          {filteredRoles.length === 0 && (
            <p className="muted-text" style={{ textAlign: 'center', padding: '12px 0' }}>
              검색 조건에 맞는 직업이 없습니다.
            </p>
          )}
        </section>
      )}

      {subTab === 'order' && (
        <div className="responsive-grid">
          <section className="surface-panel">
            <h2 className="section-heading">첫날 밤 행동 순서</h2>
            <p className="muted-text">
              첫날 밤에는 임프가 살해하지 않으며, 독살과 정보 수집이 순서대로 처리됩니다.
            </p>
            <p className="body-text tabular">1. 주정뱅이 위장 배정 및 악팀 상견례 (7인+)</p>
            {ROLE_LIST.filter((r) => r.firstNightOrder !== null && r.id !== 'drunk')
              .sort((a, b) => a.firstNightOrder! - b.firstNightOrder!)
              .map((r, i) => (
                <p key={r.id} className="body-text tabular">
                  {i + 2}. {r.nameKo} ({r.nameEn}) — {r.timingLabel}
                </p>
              ))}
          </section>

          <section className="surface-panel">
            <h2 className="section-heading">둘째 밤 이후 행동 순서</h2>
            <p className="muted-text">
              독살범과 수도승이 먼저 적용된 뒤 임프가 살해하며, 그 결과에 따라 까마귀지기와
              정보직이 결과를 받습니다.
            </p>
            {ROLE_LIST.filter((r) => r.otherNightOrder !== null)
              .sort((a, b) => a.otherNightOrder! - b.otherNightOrder!)
              .map((r, i) => (
                <p key={r.id} className="body-text tabular">
                  {i + 1}. {r.nameKo} ({r.nameEn}) — {r.timingLabel}
                </p>
              ))}
          </section>
        </div>
      )}

      {subTab === 'counts' && (
        <section className="surface-panel">
          <h2 className="section-heading">인원수별 기본 구성표 (남작 제외)</h2>
          <p className="muted-text">
            남작(Baron)이 게임에 들어가면 외지인 +2명, 마을주민 -2명이 적용됩니다. (예: 10인
            남작 판은 주민 5 / 외지 2 / 하수인 2 / 악마 1)
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {Object.entries(PLAYER_COUNT_DISTRIBUTION).map(([count, dist]) => {
              const num = Number(count);
              const isHighlighted =
                currentPlayerCount ? num === currentPlayerCount : num === 10;
              return (
                <div
                  key={count}
                  className="tabular"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: isHighlighted
                      ? 'rgba(200, 155, 75, 0.14)'
                      : 'transparent',
                    borderBottom: '1px solid var(--border-subtle)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  <strong>
                    {count}인 {isHighlighted ? (currentPlayerCount ? '(현재 인원)' : '(10인 추천)') : ''}
                  </strong>
                  <span>
                    마을주민 {dist.townsfolk} · 외지인 {dist.outsiders} · 하수인 {dist.minions} ·
                    악마 {dist.demons}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  currentPlayerCount?: number;
}

export function HelpModal({
  open,
  onClose,
  currentPlayerCount,
}: HelpModalProps): React.ReactElement | null {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="게임 도움말">
      <div className="modal-sheet" style={{ maxWidth: 'min(740px, 100%)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <HelpCircle size={18} color="#c89b4b" />
            <h2 className="section-heading">게임 룰 & 22종 직업 도움말</h2>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose}>
            닫기
          </button>
        </div>
        <HelpGuide currentPlayerCount={currentPlayerCount} />
      </div>
    </div>
  );
}
