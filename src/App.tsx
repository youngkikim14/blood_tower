import React from 'react';
import { LobbyScreen } from '@components/LobbyScreen';
import { PlayerGameScreen } from '@components/PlayerGameScreen';
import { WaitingRoom } from '@components/WaitingRoom';
import { useClocktowerRoom } from '@sync/useClocktowerRoom';

export function App(): React.ReactElement {
  const room = useClocktowerRoom();

  if (!room.session) {
    return <LobbyScreen room={room} />;
  }

  if (!room.publicState) {
    return (
      <div className="app-shell">
        <main className="lobby-scroll" style={{ justifyContent: 'center', textAlign: 'center' }}>
          <h1 className="section-heading">마을에 연결하는 중...</h1>
          <p className="muted-text">
            방 코드 {room.session.roomCode} · {room.session.name}
          </p>
          {room.error && <div className="error-banner">{room.error}</div>}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void room.leaveRoom()}
          >
            로비로 돌아가기
          </button>
        </main>
      </div>
    );
  }

  if (room.publicState.phase === 'lobby') {
    return <WaitingRoom room={room} publicState={room.publicState} />;
  }

  if (!room.privateState) {
    return (
      <div className="app-shell">
        <main className="lobby-scroll" style={{ justifyContent: 'center', textAlign: 'center' }}>
          <h1 className="section-heading">비밀 역할 데이터를 불러오는 중...</h1>
          <p className="muted-text">
            잠시 기다려도 화면이 열리지 않으면 닉네임과 PIN을 확인해 다시 입장해 주세요.
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void room.leaveRoom()}
          >
            로비로 돌아가기
          </button>
        </main>
      </div>
    );
  }

  return (
    <PlayerGameScreen
      room={room}
      publicState={room.publicState}
      privateState={room.privateState}
    />
  );
}

export default App;
