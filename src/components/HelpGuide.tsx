import React, { useEffect, useMemo, useState } from 'react';
import { HelpCircle, Moon, Search, Sun } from 'lucide-react';
import {
  CATEGORY_LABEL_KO,
  PLAYER_COUNT_DISTRIBUTION,
  ROLE_LIST,
  ROLES,
  getRoleNightGuide,
} from '@data/troubleBrewing';
import type { RoleCategory, RoleId } from '@domain/types';

export type HelpSubTab = 'rules' | 'night' | 'roles' | 'counts';
type CategoryFilter = 'all' | RoleCategory;

interface HelpGuideProps {
  currentRoleId?: RoleId;
  currentPlayerCount?: number;
  initialSubTab?: HelpSubTab;
  initialSubTabNonce?: number;
}

export function HelpGuide({
  currentRoleId,
  currentPlayerCount,
  initialSubTab = 'rules',
  initialSubTabNonce = 0,
}: HelpGuideProps): React.ReactElement {
  const [subTab, setSubTab] = useState<HelpSubTab>(initialSubTab);
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState<string>('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, initialSubTabNonce]);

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
        r.playTip.toLowerCase().includes(q) ||
        getRoleNightGuide(r).toLowerCase().includes(q)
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
          입문 룰
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'night'}
          className={`segmented-btn ${subTab === 'night' ? 'active' : ''}`}
          onClick={() => setSubTab('night')}
        >
          밤 진행
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'roles'}
          className={`segmented-btn ${subTab === 'roles' ? 'active' : ''}`}
          onClick={() => setSubTab('roles')}
        >
          직업 22종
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
            <div className="step-flow">
              <div className="step-row">
                <span className="step-num">1</span>
                <div>
                  <strong className="body-text">방 생성 &amp; QR 코드 입장</strong>
                  <p className="muted-text">
                    한 명이 방을 만들고 QR 코드를 띄우면 나머지 친구들이 닉네임과 숫자 4자리
                    PIN으로 입장합니다. (폰이 꺼져도 같은 이름·PIN으로 즉시 복귀 가능)
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">2</span>
                <div>
                  <strong className="body-text">실제 앉은 시계방향 순서 맞추기</strong>
                  <p className="muted-text">
                    방장이 대기실에서 참가자 순서를 실제 방에 둥글게 앉은 시계방향 순서와 똑같이
                    맞춘 뒤 게임을 시작합니다.
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">3</span>
                <div>
                  <strong className="body-text">밤 진행 (가림막 열기 → 제출 → 결과 확인)</strong>
                  <p className="muted-text">
                    밤에는 전원이 동시에 각자 스마트폰으로 행동을 제출하고, 자동 계산된 결과를
                    확인한 뒤 낮으로 넘어갑니다. (자세한 밤 사용법은 위 &quot;밤 진행&quot; 탭 참고)
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">4</span>
                <div>
                  <strong className="body-text">낮 자유 밀담 · 지목 · 시계방향 투표</strong>
                  <p className="muted-text">
                    자리에서 일어나 직접 말로 2~3명씩 귓속말 밀담과 전체 토론을 나눈 뒤, 방장이
                    지목 단계를 열면 마을 광장에서 지목과 순차 투표를 진행합니다.
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">5</span>
                <div>
                  <strong className="body-text">게임 종료 &amp; 전체 역할표 공개</strong>
                  <p className="muted-text">
                    악마가 처형되거나 생존자가 2명 이하가 되면 즉시 승패가 결정되고, 모든
                    친구의 진짜 직업·주정뱅이·독살 내역이 한 번에 공개됩니다.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="surface-panel brass">
            <h2 className="section-heading">마피아와 다른 핵심 3가지</h2>
            <p className="body-text">
              <strong className="role-good">선한 팀(마을주민·외지인)</strong>은 낮 투표나
              처단자 능력으로 <strong>악마(임프)를 처형</strong>하면 승리하고,{' '}
              <strong className="role-evil">악한 팀(임프·하수인)</strong>은 생존자가{' '}
              <strong>2명 이하</strong>로 줄어들 때까지 버티면 승리합니다.
            </p>
            <div className="divider-line" />
            <p className="body-text">
              <strong>1. 모두가 고유 능력을 가집니다.</strong> 무능력 시민 없이 22개 캐릭터
              전원이 각자 역할에 맞는 능력 또는 특수 승리·패배 조건을 가집니다.
            </p>
            <p className="body-text">
              <strong>2. 죽어도 끝이 아닙니다.</strong> 밤에 살해당하거나 처형당해도 계속
              대화와 밀담에 참여하며, 남은 게임 중 가장 중요한 순간에{' '}
              <strong>유령 투표권 1표</strong>를 쓸 수 있습니다.
            </p>
            <p className="body-text">
              <strong>3. 내 정보도 거짓일 수 있습니다.</strong> 독살범에게 중독되거나 자신이
              주정뱅이일 수 있으므로, 여러 사람의 정보를 서로 비교해 모순을 찾아내세요.
            </p>
          </section>

          <section className="surface-panel">
            <h2 className="section-heading">10인 게임 1일차 실제 예시</h2>
            <div className="step-flow">
              <div className="step-row">
                <span className="step-num">밤</span>
                <div>
                  <strong className="body-text">1일차 밤 (살해 없음, 단서·상견례)</strong>
                  <p className="muted-text">
                    민수(세탁부)에게는 앱이 자동으로 &quot;영희 또는 철수 중 1명이
                    [점쟁이]&quot;라고 알려주었고, 수진(임프)은 하수인 2명이 누구인지와 정체를
                    속일 <strong>거짓 신분 3직업</strong>(시장·성자·군인)을 받았습니다.
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">낮</span>
                <div>
                  <strong className="body-text">자유 밀담과 거짓 연기</strong>
                  <p className="muted-text">
                    민수가 영희와 구석 밀담으로 &quot;너 점쟁이지?&quot; 확인하며 신뢰를 쌓고,
                    수진(임프)은 게임에 없는 &quot;군인&quot;인 척 태연하게 연기합니다.
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">표</span>
                <div>
                  <strong className="body-text">과반과 동률(처형 예정 후보) 규칙</strong>
                  <p className="muted-text">
                    생존 10명 기준 과반은 <strong>5표</strong>입니다. A가 6표를 받으면 처형 예정
                    후보가 되지만, 이어서 B도 똑같이 <strong>6표(동률)</strong>를 받으면 후보가
                    취소되어 그날 아무도 처형되지 않습니다. (7표를 얻어야 교체)
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">2밤</span>
                <div>
                  <strong className="body-text">둘째 밤부터 본격적인 살해</strong>
                  <p className="muted-text">
                    이제 임프가 매 밤 1명을 지목해 죽입니다. 수도승이 지킨 대상이나 군인을
                    공격하면 다음 날 아침 &quot;아무도 사망하지 않았습니다&quot;가 뜹니다.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="surface-panel" style={{ gridColumn: '1 / -1' }}>
            <h2 className="section-heading">처음 하면 가장 많이 헷갈리는 규칙 4가지</h2>
            <div className="responsive-grid">
              <div className="role-help-card">
                <strong className="body-text">
                  세탁부·사서·조사관의 &quot;2명 중 1명&quot; 뜻
                </strong>
                <p className="muted-text">
                  내가 고르는 게 아니라 앱이 자동으로 <strong>진짜 그 직업인 1명</strong>과{' '}
                  <strong>아무나 섞은 1명</strong>을 묶어 보여줍니다. 예를 들어 &quot;철수 또는
                  영희 중 1명이 [점쟁이]&quot;라면 둘 중 한 명만 진짜 점쟁이이고, 나머지 한
                  명은 선한 편일 수도 악한 편일 수도 있습니다.
                </p>
              </div>
              <div className="role-help-card">
                <strong className="body-text">점쟁이의 &quot;2명 묶음 점술 &amp; 고정 함정 1명&quot;</strong>
                <p className="muted-text">
                  매일 밤 2명을 고르면 둘 각각이 아니라 <strong>2명을 통틀어 답 1개(예/아니오)</strong>만
                  받습니다. <strong>하수인은 반응하지 않고 오직 악마(임프)만 &quot;예&quot;</strong>가
                  뜨지만, 게임 시작 때 점쟁이 외 선한 사람 중 <strong>딱 1명이 게임 끝까지 고정 함정</strong>으로
                  정해져 그 사람이 섞여도 &quot;예&quot;가 뜹니다. 따라서 &quot;아니오&quot;는 둘 다
                  악마가 아니라는 확정 증거이며, &quot;철수+영희&quot;에서 &quot;예&quot;가 나왔다면 다음
                  밤 &quot;철수+민수&quot;로 1명만 바꿔 다시 점쳐 가려내세요.
                </p>
              </div>
              <div className="role-help-card">
                <strong className="body-text">주정뱅이 vs 독살범 중독 &amp; 잘못 감지</strong>
                <p className="muted-text">
                  주정뱅이는 본인이 마을주민이라고 믿지만 게임 내내 거짓 정보를 받고, 독살범의
                  독은 그날 밤과 내일 낮만 능력을 고장 냅니다. 또 은둔자는 악한 편으로, 스파이는
                  선한 편으로 잘못 감지될 수 있습니다(죽은 뒤에도 동일).
                </p>
              </div>
              <div className="role-help-card">
                <strong className="body-text">임프 자결 승계 &amp; 집사·처녀·성자·시장</strong>
                <p className="muted-text">
                  임프가 밤에 본인을 찍어 자결하면 살아있는 하수인이 새 임프가 됩니다(당일 추가
                  살해 없음). 낮에 악마가 죽더라도 직전 생존자 5명 이상+진홍빛 여인 생존 시
                  승계됩니다. 살아있는 집사는 주인이 찬성해야 투표 가능하며, 처녀 첫 지목(마을주민)은
                  지목자 즉시 처형, 성자 처형은 악팀 승리, 3인 무처형(동률 포함)은 시장 승리입니다.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'night' && (
        <div className="responsive-grid">
          <section className="surface-panel brass" style={{ gridColumn: '1 / -1' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Moon size={18} color="#84bdf2" />
              <h2 className="section-heading">밤이 흘러가는 4단계 (전원 동시 진행)</h2>
            </div>
            <p className="muted-text">
              사회자가 한 명씩 깨우지 않는 대신, 모든 친구가 스마트폰으로 아래 4단계를 똑같이
              밟으며 밤을 진행합니다.
            </p>
            <div className="step-flow">
              <div className="step-row">
                <span className="step-num">1</span>
                <div>
                  <strong className="body-text">가림막 탭하여 내 화면 확인</strong>
                  <p className="muted-text">
                    밤이 되면 옆 사람이 훔쳐보지 못하도록 화면이 가려져 있습니다. 본인만 볼 수
                    있게 폰을 들고 가림막을 탭해 여세요.
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">2</span>
                <div>
                  <strong className="body-text">밤 1단계 · 전원 동시 행동 제출</strong>
                  <p className="muted-text">
                    생존자 전원이 각자의 선택(능력 대상 지목 또는 비밀 메모 선택)을 제출합니다.
                    화면에 &quot;몇 명 완료&quot; 카운트만 표시되며, 전원 제출이 끝나면 다음
                    단계로 넘어갑니다.
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">3</span>
                <div>
                  <strong className="body-text">엔진이 공식 밤 순서대로 자동 판정</strong>
                  <p className="muted-text">
                    전원이 제출하는 순간 앱이 공식 순서(독살범 → 수도승 → 임프 → 까마귀지기 →
                    정보직 → 스파이)대로 중독·보호·사망·단서를 자동 계산합니다.
                  </p>
                </div>
              </div>
              <div className="step-row">
                <span className="step-num">4</span>
                <div>
                  <strong className="body-text">밤 2단계 · 결과 카드 확인 후 아침 기상</strong>
                  <p className="muted-text">
                    정보를 받는 역할은 단서 카드를, 그 외 역할은 &quot;평온한 밤&quot; 카드를
                    확인한 뒤 <strong>확인 완료</strong>를 누릅니다. 생존자 전원이 확인하면
                    아침 사망자 공지와 함께 낮이 밝습니다!
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="surface-panel" style={{ gridColumn: '1 / -1' }}>
            <h2 className="section-heading">내 직업 유형별 밤 화면 사용법</h2>
            <div className="responsive-grid">
              <div className="role-help-card">
                <strong className="role-good">유형 A · 내가 직접 대상을 고르는 직업</strong>
                <p className="muted-text">
                  <strong>점쟁이(2명), 독살범(1명), 집사(주인 1명)</strong>는 첫날 밤부터,{' '}
                  <strong>수도승(1명), 임프(1명), 까마귀지기(1명)</strong>는 둘째 밤부터 밤
                  1단계 화면에서 플레이어를 직접 눌러 제출합니다.
                </p>
                <p className="role-help-tip">
                  까마귀지기는 밤에 죽었을 때만 따로 고르면 들통나므로, 둘째 밤부터 &quot;만약
                  오늘 밤 살해당하면 정체를 볼 1명&quot;을 미리 찍어두게 됩니다.
                </p>
              </div>

              <div className="role-help-card">
                <strong className="role-good">유형 B · 앱이 자동으로 단서를 주는 직업</strong>
                <p className="muted-text">
                  <strong>세탁부·사서·조사관·요리사</strong>(첫날 밤)와{' '}
                  <strong>공감인·장의사·스파이</strong>(매 밤)는 밤 1단계에서 대상을 고르는
                  능력이 없습니다. 1단계에서 &quot;비밀 메모&quot;를 제출하면 2단계 화면에 단서
                  카드(또는 스파이 전체 역할표 버튼)가 자동으로 뜹니다.
                </p>
              </div>

              <div className="role-help-card">
                <strong className="role-good">유형 C · 낮이나 조건부로 자동 발동하는 직업</strong>
                <p className="muted-text">
                  <strong>처녀·처단자·군인·시장·성자·은둔자·진홍빛 여인·남작</strong>도 밤
                  1단계에 &quot;비밀 메모&quot; 선택 화면이 똑같이 뜹니다. 이는 누가 밤
                  능력자인지 조작 시간으로 들키지 않기 위한 보호 장치입니다.
                </p>
              </div>

              <div className="role-help-card">
                <strong style={{ color: '#ffd9a0' }}>
                  오해 주의! &quot;비밀 메모 선택&quot;은 공격이 아닙니다
                </strong>
                <p className="muted-text">
                  비밀 메모 화면에서 친구를 선택해도 그 친구가 죽거나 중독되지 않습니다! 내 개인
                  메모장에 &quot;N밤 주목&quot; 기록만 남으며, 아무도 고르지 않고 바로
                  &quot;특이사항 없이 밤 넘기기&quot;를 눌러도 됩니다.
                </p>
              </div>
            </div>
          </section>

          <section className="surface-panel brass" style={{ gridColumn: '1 / -1' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sun size={18} color="#e0b768" />
              <h2 className="section-heading">첫날 밤 vs 둘째 밤 이후 차이</h2>
            </div>
            <div className="compare-table">
              <div className="role-help-card">
                <strong className="body-text">첫날 밤 (1일차 밤)</strong>
                <p className="muted-text">• 임프의 살해가 일어나지 않습니다 (전원 생존 상태로 낮 시작).</p>
                <p className="muted-text">• 7인 이상일 때 악마와 하수인이 서로 누군지 알게 됩니다.</p>
                <p className="muted-text">
                  • 악마에게 정체를 숨길 <strong>거짓 신분용 선한 직업 3개</strong>가 주어집니다.
                </p>
                <p className="muted-text">• 세탁부·사서·조사관·요리사 첫날 단서가 도착합니다.</p>
              </div>
              <div className="role-help-card">
                <strong className="body-text">둘째 밤 이후 (2일차 밤~)</strong>
                <p className="muted-text">• 수도승이 1명을 보호하고, 임프가 1명을 골라 살해합니다.</p>
                <p className="muted-text">• 임프가 본인을 찍어 자결하면 하수인 1명이 새 임프가 됩니다.</p>
                <p className="muted-text">• 낮에 처형자가 있었다면 장의사가 그 사람의 직업을 봅니다.</p>
                <p className="muted-text">• 까마귀지기가 오늘 밤 죽었다면 사전 지정한 1명을 확인합니다.</p>
              </div>
            </div>
          </section>

          <section className="surface-panel">
            <h2 className="section-heading">첫날 밤 처리 순서</h2>
            <p className="muted-text">
              독살범이 먼저 중독을 건 뒤 정보직 결과가 계산되므로, 첫날 밤 중독되면 첫날 단서도
              거짓으로 나옵니다.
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
            <h2 className="section-heading">둘째 밤 이후 처리 순서 &amp; 에티켓</h2>
            <p className="muted-text">
              죽은 플레이어는 밤에 입력하지 않아도 자동 대기 처리되어 게임을 지연시키지 않지만,
              죽은 스파이는 2단계에서 전체 역할표를 계속 볼 수 있습니다.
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

      {subTab === 'roles' && (
        <section className="surface-panel">
          {myRole && (
            <div className="announcement-box">
              <strong className="body-text">
                내 현재 역할: {myRole.nameKo} ({myRole.nameEn}) · {myRole.timingLabel}
              </strong>
              <p className="muted-text">
                <strong>밤 조작법:</strong> {getRoleNightGuide(myRole)}
              </p>
              <p className="muted-text">
                <strong>실전 팁:</strong> {myRole.playTip}
              </p>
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
                <p className="muted-text" style={{ color: '#84bdf2' }}>
                  밤 조작법: {getRoleNightGuide(r)}
                </p>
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

      {subTab === 'counts' && (
        <section className="surface-panel">
          <h2 className="section-heading">인원수별 기본 구성표 (남작 제외)</h2>
          <p className="muted-text">
            남작(Baron)이 게임에 들어가면 외지인 +2명, 마을주민 -2명이 적용됩니다. (예: 10인
            남작 판은 주민 5 / 외지 2 / 하수인 2 / 악마 1)
          </p>
          <p className="muted-text">
            7인 이상부터 첫날 밤 악팀 상견례와 거짓 신분 3직업이 제공되며, 5~6인은 소규모
            규칙으로 악팀도 서로를 모른 채 시작합니다.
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
                    {count}인{' '}
                    {isHighlighted
                      ? currentPlayerCount
                        ? '(현재 인원)'
                        : '(10인 추천)'
                      : ''}
                  </strong>
                  <span>
                    마을주민 {dist.townsfolk} · 외지인 {dist.outsiders} · 하수인{' '}
                    {dist.minions} · 악마 {dist.demons}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="divider-line" />
          <p className="muted-text">
            도중에 브라우저가 닫혔다면 처음 입력한 <strong>방 코드 + 닉네임 + 4자리 PIN</strong>
            으로 재입장하면 내 역할과 유령 투표권이 그대로 복구됩니다. 특정 폰 배터리 방전으로
            대기 중일 때는 방장 하단의 <strong>강제 다음 진행</strong>으로 넘길 수 있습니다.
          </p>
        </section>
      )}
    </div>
  );
}

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  currentPlayerCount?: number;
  initialSubTab?: HelpSubTab;
}

export function HelpModal({
  open,
  onClose,
  currentPlayerCount,
  initialSubTab = 'rules',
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
            <h2 className="section-heading">게임 룰 &amp; 밤 진행 · 22종 도움말</h2>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose}>
            닫기
          </button>
        </div>
        <HelpGuide
          currentPlayerCount={currentPlayerCount}
          initialSubTab={initialSubTab}
        />
      </div>
    </div>
  );
}
