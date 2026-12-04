import { describe, expect, it } from 'vitest';
import type { PrivatePlayerState, PublicRoomState } from '@domain/types';
import {
  applyPlayerAction,
  createInitialGrimoireState,
  projectPrivateStates,
  projectPublicState,
} from '@engine/hostController';
import { derivePlayerId } from '@sync/identity';
import { InMemoryRoomHub, InMemoryTransport } from '@sync/localTransport';

describe('10인 사회자 없는 전체 게임 E2E 시뮬레이션', () => {
  it('방 생성 -> 10명 입장 -> 좌석 정렬 -> 첫날 밤 -> 낮 지목/순차 투표 -> 처형/종료 복기까지 완주한다', async () => {
    const hub = new InMemoryRoomHub();
    const hostTransport = new InMemoryTransport(hub);
    const guestTransports = Array.from({ length: 9 }, () => new InMemoryTransport(hub));

    const roomCode = 'K7M2';
    const hostId = derivePlayerId(roomCode, '플레이어1', '1111');
    let grimoire = createInitialGrimoireState(roomCode, hostId, '플레이어1', '1111');

    let latestPublic: PublicRoomState | null = null;
    const latestPrivates: Record<string, PrivatePlayerState> = {};

    hostTransport.subscribePublic(roomCode, (st) => {
      latestPublic = st;
    });
    hostTransport.subscribePrivate(roomCode, hostId, (priv) => {
      latestPrivates[hostId] = priv;
    });

    await hostTransport.createRoom(
      roomCode,
      projectPublicState(grimoire),
      projectPrivateStates(grimoire),
    );

    const guestIds: string[] = [];
    for (let i = 0; i < 9; i++) {
      const name = `플레이어${i + 2}`;
      const pid = derivePlayerId(roomCode, name, '1111');
      guestIds.push(pid);
      guestTransports[i]!.subscribePrivate(roomCode, pid, (priv) => {
        latestPrivates[pid] = priv;
      });
      grimoire = applyPlayerAction(grimoire, {
        type: 'join',
        playerId: pid,
        name,
        pin: '1111',
      });
    }

    await hostTransport.publishHostSnapshot(
      roomCode,
      projectPublicState(grimoire),
      projectPrivateStates(grimoire),
    );

    expect(latestPublic!.players).toHaveLength(10);
    // 방장 본인 화면 상태에 다른 사람 역할이 절대 노출되지 않아야 함
    expect(latestPublic!.revealGrimoire).toBeNull();

    // 게임 시작
    grimoire = applyPlayerAction(grimoire, { type: 'start_game', playerId: hostId });
    await hostTransport.publishHostSnapshot(
      roomCode,
      projectPublicState(grimoire),
      projectPrivateStates(grimoire),
    );
    expect(latestPublic!.phase).toBe('night_action');

    // 전원 첫날 밤 행동 제출
    for (const p of grimoire.players) {
      const priv = latestPrivates[p.id]!;
      const prompt = priv.nightPrompt!;
      let targetIds: string[] = [];
      if (prompt.mode === 'pick_two_any') {
        targetIds = prompt.eligibleTargetIds.slice(0, 2);
      } else if (prompt.mode !== 'none') {
        targetIds = [prompt.eligibleTargetIds[0]!];
      }
      grimoire = applyPlayerAction(grimoire, {
        type: 'submit_night_action',
        playerId: p.id,
        targetIds,
        noteOnly: prompt.mode === 'none',
      });
    }

    await hostTransport.publishHostSnapshot(
      roomCode,
      projectPublicState(grimoire),
      projectPrivateStates(grimoire),
    );
    expect(latestPublic!.phase).toBe('night_result');

    // 전원 밤 결과 확인 완료 -> 1일차 낮 토론 전환
    for (const p of grimoire.players) {
      grimoire = applyPlayerAction(grimoire, {
        type: 'confirm_night_result',
        playerId: p.id,
      });
    }
    expect(grimoire.phase).toBe('day_discuss');

    // 지목 시작 -> 임프를 직접 찾아 처단자 또는 투표로 처형하여 선팀 승리까지 검증
    grimoire = applyPlayerAction(grimoire, {
      type: 'start_nomination_phase',
      playerId: hostId,
    });
    expect(grimoire.phase).toBe('day_nomination');

    const imp = grimoire.players.find((p) => p.trueRole === 'imp')!;
    const nominator = grimoire.players.find((p) => p.team === 'good')!;

    grimoire = applyPlayerAction(grimoire, {
      type: 'nominate',
      playerId: nominator.id,
      nomineeId: imp.id,
    });
    expect(grimoire.phase).toBe('day_voting');

    // 전원 순차 찬성 투표 (임프 처형 후보 등록)
    while (grimoire.phase === 'day_voting' && grimoire.activeNomination) {
      const voterId =
        grimoire.activeNomination.votingOrder[
          grimoire.activeNomination.currentVoterIndex
        ]!;
      grimoire = applyPlayerAction(grimoire, {
        type: 'cast_vote',
        playerId: voterId,
        vote: 'yes',
      });
    }
    expect(grimoire.onTheBlock?.playerId).toBe(imp.id);

    // 낮 마감 (처형 실행; 10인이므로 진홍빛 여인/없음 여부에 따라 밤2 또는 선팀 승리)
    grimoire = applyPlayerAction(grimoire, {
      type: 'end_day',
      playerId: hostId,
    });

    const hasSw = grimoire.players.some(
      (p) => p.id !== imp.id && p.trueRole === 'imp',
    );
    if (hasSw) {
      expect(grimoire.phase).toBe('night_action');
      expect(grimoire.dayNumber).toBe(2);
    } else {
      expect(grimoire.phase).toBe('game_over');
      expect(grimoire.winner).toBe('good');
      const finalPub = projectPublicState(grimoire);
      expect(finalPub.revealGrimoire).not.toBeNull();
      expect(finalPub.revealGrimoire!.players).toHaveLength(10);
    }

    hostTransport.destroy();
    guestTransports.forEach((t) => t.destroy());
  });
});
