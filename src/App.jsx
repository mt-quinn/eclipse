import { useEffect, useRef, useState } from 'react';
import { useGameState } from './hooks/useGameState';
import { useOnlineRoom } from './hooks/useOnlineRoom';
import { decodeGameState, encodeGameState } from './utils/onlineCodec';
import StartScreen from './components/StartScreen/StartScreen';
import GameBoard from './components/GameBoard/GameBoard';
import StatusPanel from './components/StatusPanel/StatusPanel';
import GameLog from './components/GameLog/GameLog';
import GameOverModal from './components/GameOverModal/GameOverModal';
// import './styles/components.css'; // Removed in favor of Tailwind

function App() {
  const [gameMode, setGameMode] = useState(null); // 'pvp', 'pve', 'online'
  const [aiDifficulty, setAiDifficulty] = useState(2);
  const [aiName, setAiName] = useState(() => {
    try {
      return localStorage.getItem('eclipse.aiName') || 'AI';
    } catch {
      return 'AI';
    }
  });
  const [showStartScreen, setShowStartScreen] = useState(true);
  const [showCoordinates, setShowCoordinates] = useState(false);
  const [highlightedPos, setHighlightedPos] = useState(null);
  const [showGameOverModal, setShowGameOverModal] = useState(false);
  const [showPlayAgainCorner, setShowPlayAgainCorner] = useState(false);
  const prevGameOverRef = useRef(false);
  const game = useGameState();
  const suppressOnlineSendRef = useRef(false);

  const [onlineRoomCode, setOnlineRoomCode] = useState(null);
  const [onlineIntent, setOnlineIntent] = useState('join'); // 'host'|'join'
  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('eclipse.playerName') || '';
    } catch {
      return '';
    }
  });
  const [partykitHostOverride, setPartykitHostOverride] = useState(() => {
    try {
      return (localStorage.getItem('eclipse.partykitHost') || '').trim();
    } catch {
      return '';
    }
  });
  const envHost = (import.meta.env.VITE_PARTYKIT_HOST || '').trim();
  const onlineHost = envHost || partykitHostOverride;
  const online = useOnlineRoom({
    host: onlineHost,
    roomCode: gameMode === 'online' ? onlineRoomCode : null,
    playerName,
    intent: gameMode === 'online' ? onlineIntent : 'join',
    enabled: gameMode === 'online' && !!onlineRoomCode,
  });
  const onlineVersionRef = useRef(0);
  const lastAppliedVersionRef = useRef(-1);
  const pendingOnlineSendRef = useRef(false);

  const handleStartGame = (mode, payload = 2) => {
    setGameMode(mode);
    if (mode === 'pve') {
      const difficulty = typeof payload === 'number' ? payload : 2;
      setAiDifficulty(difficulty);
      setShowStartScreen(false);
      game.resetGame();
      return;
    }
    if (mode === 'online') {
      const next = payload || {};
      setOnlineRoomCode(next.roomCode);
      setPlayerName(next.name || '');
      setOnlineIntent(next.intent || 'join');
      setShowStartScreen(false);
      game.resetGame();
      return;
    }
    // pvp and others
    setAiDifficulty(2);
    setShowStartScreen(false);
    game.resetGame();
  };

  const handleReset = () => {
    setShowStartScreen(true);
    setGameMode(null);
    setOnlineRoomCode(null);
    game.resetGame();
  };

  const handleResetScores = () => {
    game.updateState({
      scores: {
        white: 0,
        black: 0,
        draws: 0,
      },
    });
  };

  // Show the game-over panel when gameOver flips to true (but allow dismissing without changing game state).
  useEffect(() => {
    const prev = prevGameOverRef.current;
    const next = !!game.gameState.gameOver;
    if (!prev && next) {
      setShowGameOverModal(true);
      setShowPlayAgainCorner(false);
    }
    if (prev && !next) {
      setShowGameOverModal(false);
      setShowPlayAgainCorner(false);
    }
    prevGameOverRef.current = next;
  }, [game.gameState.gameOver]);

  useEffect(() => {
    try {
      localStorage.setItem('eclipse.aiName', aiName || 'AI');
    } catch {
      // ignore
    }
  }, [aiName]);

  const handlePlayAgain = () => {
    setShowGameOverModal(false);
    setShowPlayAgainCorner(false);
    game.resetGame(); // preserves scores, stays in the current mode
  };

  const handleDismissGameOver = () => {
    setShowGameOverModal(false);
    // If the game is still over, offer a corner "Play Again" affordance.
    if (game.gameState.gameOver) setShowPlayAgainCorner(true);
  };

  // Apply incoming online snapshots
  useEffect(() => {
    if (gameMode !== 'online') return;
    const snap = online.snapshot;
    if (!snap || typeof snap.version !== 'number' || !snap.state) return;
    if (snap.version <= lastAppliedVersionRef.current) return;
    lastAppliedVersionRef.current = snap.version;
    onlineVersionRef.current = Math.max(onlineVersionRef.current, snap.version);
    suppressOnlineSendRef.current = true;
    try {
      game.setFullState(decodeGameState(snap.state));
    } finally {
      suppressOnlineSendRef.current = false;
    }
  }, [gameMode, online.snapshot, game]);

  // If we're the first player and the room has no snapshot yet, publish an initial snapshot once connected.
  useEffect(() => {
    if (gameMode !== 'online') return;
    if (!online.connected) return;
    if (online.snapshot) return;
    if (online.role.seat !== 'white') return; // first seat publishes initial state
    // Send immediately so joiners always get a snapshot (avoid relying on local moves).
    online.sendSnapshot({ baseVersion: onlineVersionRef.current, state: encodeGameState(game.getState()) });
  }, [gameMode, online.connected, online.role.seat, online.snapshot, online, game]);

  // Send snapshot after state updates have actually applied (prevents stale-state sends).
  useEffect(() => {
    if (gameMode !== 'online') return;
    if (!online.connected) return;
    if (suppressOnlineSendRef.current) return;
    if (!pendingOnlineSendRef.current) return;
    if (online.role.seat !== 'white' && online.role.seat !== 'black') return;

    pendingOnlineSendRef.current = false;
    online.sendSnapshot({ baseVersion: onlineVersionRef.current, state: encodeGameState(game.gameState) });
  }, [gameMode, online.connected, online.role.seat, online, game.gameState]);

  const onlinePlaceStone = (player, pos) => {
    const res = game.placeStone(player, pos);
    if (gameMode === 'online' && res?.success) pendingOnlineSendRef.current = true;
    return res;
  };

  const onlineCaptureStone = (player, pos) => {
    const ok = game.captureStone(player, pos);
    if (gameMode === 'online' && ok) pendingOnlineSendRef.current = true;
    return ok;
  };

  const onlineProcessTurn = () => {
    game.processTurn();
    if (gameMode !== 'online') return;
    if (suppressOnlineSendRef.current) return;
    if (online.role.seat !== 'white' && online.role.seat !== 'black') return;
    pendingOnlineSendRef.current = true;
  };

  const blackLabel = gameMode === 'pve' ? ((aiName || 'AI').trim().slice(0, 10) || 'AI') : 'Black';

  if (showStartScreen) {
    return (
      <StartScreen
        onStartGame={handleStartGame}
        aiDifficulty={aiDifficulty}
        onDifficultyChange={setAiDifficulty}
        aiName={aiName}
        onlineHost={onlineHost}
        envOnlineHost={envHost}
        onSetOnlineHost={(h) => {
          const next = (h || '').trim();
          setPartykitHostOverride(next);
          try {
            localStorage.setItem('eclipse.partykitHost', next);
          } catch {
            // ignore
          }
        }}
      />
    );
  }

  return (
    <div className="w-full h-screen bg-eclipse-bg flex items-center justify-center overflow-hidden relative">
      <div className="w-full h-full max-w-lg md:max-h-[850px] md:aspect-[9/16] flex flex-col relative md:rounded-3xl md:shadow-2xl md:border md:border-white/5 overflow-hidden bg-eclipse-bg">

        {/* Main Game Layout */}
        <div className="flex flex-col w-full h-full p-2 gap-2 relative z-10">

          <StatusPanel
            gameState={game.gameState}
            onReset={handleReset}
            onResetScores={handleResetScores}
            aiName={aiName}
            onAiNameChange={setAiName}
            blackLabel={blackLabel}
          />

          <div className="relative">
            <GameBoard
              gameState={game.gameState}
              gameMode={gameMode}
              aiDifficulty={aiDifficulty}
              placeStone={gameMode === 'online' ? onlinePlaceStone : game.placeStone}
              captureStone={gameMode === 'online' ? onlineCaptureStone : game.captureStone}
              processTurn={gameMode === 'online' ? onlineProcessTurn : game.processTurn}
              getValidMoves={game.getValidMovesForPlayer}
              showCoordinates={showCoordinates}
              highlightedPos={highlightedPos}
              aiName={aiName}
              onlineSeat={gameMode === 'online' ? online.role.seat : null}
            />

            {game.gameState.gameOver && !showGameOverModal && showPlayAgainCorner && (
              <div className="absolute right-3 bottom-3 z-30">
                <button
                  className="px-4 py-2.5 bg-eclipse-card hover:bg-white/10 border border-white/10 rounded-xl text-[11px] font-bold uppercase tracking-wide text-white transition-all active:scale-95 shadow-lg whitespace-nowrap"
                  onClick={handlePlayAgain}
                >
                  Play Again
                </button>
              </div>
            )}
          </div>

          <GameLog
            gameState={game.gameState}
            onCoordinateHighlight={setHighlightedPos}
            showCoordinates={showCoordinates}
            onShowCoordinatesChange={setShowCoordinates}
            blackLabel={blackLabel}
            onlineInfo={gameMode === 'online' ? {
              roomCode: onlineRoomCode,
                clientId: online.clientId,
              seat: online.role.seat,
              roster: online.roster,
              connected: online.connected,
              debug: online.debug,
            } : null}
          />
        </div>

        {/* Background Elements if needed */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[40%] bg-eclipse-accent/20 blur-[100px] rounded-full" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[40%] bg-eclipse-highlight/10 blur-[100px] rounded-full" />
        </div>

        {game.gameState.gameOver && (
          <GameOverModal
            winner={game.gameState.winner}
            open={showGameOverModal}
            onClose={handleDismissGameOver}
            onPlayAgain={handlePlayAgain}
            blackLabel={blackLabel}
          />
        )}

        {/* online HUD moved into the board area to avoid clipping on mobile */}
      </div>
    </div>
  );
}

export default App;

