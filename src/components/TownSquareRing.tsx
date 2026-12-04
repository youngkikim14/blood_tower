import React from 'react';
import { Skull } from 'lucide-react';
import type { PublicRoomState } from '@domain/types';

interface TownSquareRingProps {
  publicState: PublicRoomState;
  myPlayerId: string;
  timerText: string | null;
  selectedPlayerId?: string | null;
  onSelectPlayer?: (playerId: string) => void;
}

export function TownSquareRing({
  publicState,
  myPlayerId,
  timerText,
  selectedPlayerId,
  onSelectPlayer,
}: TownSquareRingProps): React.ReactElement {
  const players = publicState.players;
  const n = players.length;
  const nom = publicState.activeNomination;
  const currentVoterId = nom ? nom.votingOrder[nom.currentVoterIndex] : null;
  const currentVoter = players.find((p) => p.id === currentVoterId);

  const handAngleDeg = currentVoter
    ? (currentVoter.seatIndex / Math.max(1, n)) * 360
    : 0;

  return (
    <div className="town-ring-wrap" aria-label="마을 광장 원형 좌석">
      <svg
        viewBox="0 0 200 200"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      >
        <circle
          cx="100"
          cy="100"
          r="76"
          fill="none"
          stroke="rgba(200, 155, 75, 0.2)"
          strokeWidth="1.2"
          strokeDasharray="3 4"
        />
        {currentVoter && (
          <line
            x1="100"
            y1="100"
            x2={100 + 52 * Math.sin((handAngleDeg * Math.PI) / 180)}
            y2={100 - 52 * Math.cos((handAngleDeg * Math.PI) / 180)}
            stroke="#c89b4b"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        )}
      </svg>

      <div className="town-center-hub">
        <span className="muted-text tabular" style={{ fontSize: '0.78rem' }}>
          {publicState.dayNumber}일차{' '}
          {publicState.phase.startsWith('night') ? '밤' : '낮'}
        </span>
        {timerText && (
          <strong
            className="tabular"
            style={{ fontSize: '1.25rem', color: 'var(--accent-brass-bright)' }}
          >
            {timerText}
          </strong>
        )}
        {publicState.onTheBlock ? (
          <span style={{ fontSize: '0.78rem', color: '#f28b92', fontWeight: 700 }}>
            처형후보:{' '}
            {players.find((p) => p.id === publicState.onTheBlock?.playerId)?.name} (
            {publicState.onTheBlock.votes}표)
          </span>
        ) : (
          <span className="muted-text" style={{ fontSize: '0.75rem' }}>
            처형 후보 없음
          </span>
        )}
      </div>

      {players.map((p, idx) => {
        const angle = (idx / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
        const radiusPct = n >= 11 ? 39 : 37;
        const leftPct = 50 + radiusPct * Math.cos(angle);
        const topPct = 50 + radiusPct * Math.sin(angle);

        const isActiveVoter = currentVoterId === p.id;
        const isOnBlock = publicState.onTheBlock?.playerId === p.id;
        const voteMark = nom?.votes[p.id];
        const isSelected = selectedPlayerId === p.id;

        return (
          <button
            key={p.id}
            type="button"
            className="seat-node"
            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
            onClick={() => onSelectPlayer?.(p.id)}
          >
            <div
              className={`seat-disc ${n >= 11 ? 'compact' : ''} ${
                !p.alive ? 'dead' : ''
              } ${isActiveVoter ? 'active-voter' : ''} ${
                isOnBlock ? 'on-block' : ''
              }`}
              style={
                isSelected
                  ? { outline: '2px solid #e0b768', outlineOffset: '2px' }
                  : undefined
              }
            >
              {p.alive ? (
                <span className="tabular">{idx + 1}</span>
              ) : (
                <Skull size={16} color={!p.ghostVoteUsed ? '#e0b768' : '#736d64'} />
              )}

              {voteMark && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-5px',
                    right: '-5px',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background:
                      voteMark === 'yes'
                        ? '#c89b4b'
                        : voteMark === 'pending_butler'
                          ? '#4f8fc9'
                          : '#2d313d',
                    color: voteMark === 'yes' ? '#0b0c10' : '#f1e8d8',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {voteMark === 'yes' ? '찬' : voteMark === 'pending_butler' ? '대' : '기'}
                </span>
              )}
            </div>
            <span className={`seat-name ${!p.alive ? 'dead' : ''}`}>
              {p.name}
              {p.id === myPlayerId ? '★' : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}
