import { useEffect, useRef, useState } from 'react';
import { useGameState } from './hooks/useGameState';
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

  const handleStartGame = (mode, difficulty = 2) => {
    setGameMode(mode);
    setAiDifficulty(difficulty);
    setShowStartScreen(false);
    game.resetGame();
  };

  const handleReset = () => {
    setShowStartScreen(true);
    setGameMode(null);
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

  if (showStartScreen) {
    return (
      <StartScreen
        onStartGame={handleStartGame}
        aiDifficulty={aiDifficulty}
        onDifficultyChange={setAiDifficulty}
        aiName={aiName}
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
          />

          <div className="relative">
            <GameBoard
              gameState={game.gameState}
              gameMode={gameMode}
              aiDifficulty={aiDifficulty}
              placeStone={game.placeStone}
              captureStone={game.captureStone}
              processTurn={game.processTurn}
              getValidMoves={game.getValidMovesForPlayer}
              showCoordinates={showCoordinates}
              highlightedPos={highlightedPos}
              aiName={aiName}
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
          />
        )}
      </div>
    </div>
  );
}

export default App;

