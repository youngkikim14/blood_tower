import { describe, expect, it } from 'vitest';
import {
  PLAYER_COUNT_DISTRIBUTION,
  ROLE_LIST,
  ROLES,
  getRoleNightGuide,
} from '@data/troubleBrewing';
import type { RoleId } from '@domain/types';
import {
  createInitialGrimoireState,
  projectPrivateStates,
  projectPublicState,
} from '@engine/hostController';
import { setupGamePlayers, validateCustomDeck } from '@engine/setup';

function createSeededRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeParticipants(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `친구${idx + 1}`,
    pin: '1234',
    seatIndex: idx,
    connected: true,
  }));
}

describe('Trouble Brewing 셋업 및 인원 배분', () => {
  it('5~15인 모든 인원수에 대해 공식 진영 배분과 중복 없는 역할을 배정한다', () => {
    for (let count = 5; count <= 15; count++) {
      const dist = PLAYER_COUNT_DISTRIBUTION[count]!;
      const { players, demonBluffs } = setupGamePlayers(
        makeParticipants(count),
        {
          presetId: 'random',
          customRoles: [],
          discussionSeconds: 240,
          allowSelfNomination: false,
        },
        createSeededRng(100 + count),
      );

      expect(players).toHaveLength(count);
      const uniqueRoles = new Set(players.map((p) => p.trueRole));
      expect(uniqueRoles.size).toBe(count);

      const hasBaron = players.some((p) => p.trueRole === 'baron');
      const expectedOutsiders = hasBaron
        ? Math.min(4, dist.outsiders + 2)
        : dist.outsiders;
      const expectedTownsfolk =
        count - dist.demons - dist.minions - expectedOutsiders;

      expect(
        players.filter((p) => ROLES[p.trueRole].category === 'townsfolk').length,
      ).toBe(expectedTownsfolk);
      expect(
        players.filter((p) => ROLES[p.trueRole].category === 'outsider').length,
      ).toBe(expectedOutsiders);
      expect(
        players.filter((p) => ROLES[p.trueRole].category === 'minion').length,
      ).toBe(dist.minions);
      expect(
        players.filter((p) => ROLES[p.trueRole].category === 'demon').length,
      ).toBe(1);

      if (count >= 7) {
        expect(demonBluffs).toHaveLength(3);
      } else {
        expect(demonBluffs).toHaveLength(0);
      }
    }
  });

  it('10인 남작 조합에서 주정뱅이는 여분 마을주민으로 위장되고 악마 블러프와 겹치지 않는다', () => {
    const { players, demonBluffs } = setupGamePlayers(
      makeParticipants(10),
      {
        presetId: 'baron_chaos',
        customRoles: [],
        discussionSeconds: 240,
        allowSelfNomination: false,
      },
      createSeededRng(77),
    );

    const drunk = players.find((p) => p.trueRole === 'drunk');
    expect(drunk).toBeDefined();
    expect(drunk!.team).toBe('good');
    expect(ROLES[drunk!.perceivedRole].category).toBe('townsfolk');
    expect(players.some((p) => p.trueRole === drunk!.perceivedRole)).toBe(false);
    expect(demonBluffs).not.toContain(drunk!.perceivedRole);
    for (const bluff of demonBluffs) {
      expect(players.some((p) => p.trueRole === bluff)).toBe(false);
      expect(ROLES[bluff].team).toBe('good');
    }
  });

  it('점쟁이가 있으면 본인 외 선한 플레이어 1명이 레드 헤링으로 지정된다', () => {
    const { players } = setupGamePlayers(
      makeParticipants(10),
      {
        presetId: 'active_balanced',
        customRoles: [],
        discussionSeconds: 240,
        allowSelfNomination: false,
      },
      createSeededRng(12),
    );
    const ft = players.find((p) => p.trueRole === 'fortune_teller')!;
    const herrings = players.filter((p) => p.isRedHerring);
    expect(herrings).toHaveLength(1);
    expect(herrings[0]!.team).toBe('good');
    expect(herrings[0]!.id).not.toBe(ft.id);
  });

  it('커스텀 덱 검증기는 남작 포함 시 외지인 +2 규칙을 정확히 검사한다', () => {
    const validWithBaron: RoleId[] = [
      'washerwoman',
      'empath',
      'fortune_teller',
      'monk',
      'slayer',
      'drunk',
      'recluse',
      'poisoner',
      'baron',
      'imp',
    ];
    expect(validateCustomDeck(10, validWithBaron).valid).toBe(true);

    const invalidWithoutOutsiders: RoleId[] = [
      'washerwoman',
      'librarian',
      'investigator',
      'empath',
      'fortune_teller',
      'monk',
      'slayer',
      'poisoner',
      'baron',
      'imp',
    ];
    expect(validateCustomDeck(10, invalidWithoutOutsiders).valid).toBe(false);
  });

  it('5~6인 소규모 게임에서는 악팀 상견례(evilBrief)가 비공개로 유지된다', () => {
    const state = createInitialGrimoireState('ABCD', 'p1', '친구1', '1234');
    const { players } = setupGamePlayers(
      makeParticipants(5),
      {
        presetId: 'random',
        customRoles: [],
        discussionSeconds: 240,
        allowSelfNomination: false,
      },
      createSeededRng(5),
    );
    const activeState = { ...state, phase: 'night_action' as const, dayNumber: 1, players };
    const privs = projectPrivateStates(activeState);
    for (const p of players) {
      expect(privs[p.id]!.evilBrief).toBeNull();
    }
    expect(projectPublicState(activeState).revealGrimoire).toBeNull();
  });

  it('22종 모든 캐릭터가 도움말용 시점 라벨, 밤 조작법, 실전 팁을 포함하고 난해한 보드게임 용어를 쓰지 않는다', () => {
    const bannedTerms = [
      '레드 헤링',
      '레드헤링',
      '토큰',
      '스타패스',
      '오인정',
      '패시브',
      '메타 추리',
      'On the Block',
      '블러프',
    ];
    expect(ROLE_LIST).toHaveLength(22);
    for (const r of ROLE_LIST) {
      expect(r.timingLabel.length).toBeGreaterThan(0);
      expect(r.abilitySummary.length).toBeGreaterThan(0);
      expect(r.abilityDetail.length).toBeGreaterThan(0);
      expect(r.playTip.length).toBeGreaterThan(0);
      const nightGuide = getRoleNightGuide(r);
      expect(nightGuide.length).toBeGreaterThan(0);

      const combined = `${r.timingLabel} ${r.abilitySummary} ${r.abilityDetail} ${r.playTip} ${nightGuide}`;
      for (const term of bannedTerms) {
        expect(combined).not.toContain(term);
      }
    }
  });
});
