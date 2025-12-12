import { useState } from 'react';
import { useGameState } from './hooks/useGameState';
import StartScreen from './components/StartScreen/StartScreen';
import GameBoard from './components/GameBoard/GameBoard';
import StatusPanel from './components/StatusPanel/StatusPanel';
import GameLog from './components/GameLog/GameLog';
import GameOverModal from './components/GameOverModal/GameOverModal';
import './styles/components.css';

function App() {
  const [gameMode, setGameMode] = useState(null); // 'pvp', 'pve', 'online'
  const [aiDifficulty, setAiDifficulty] = useState(2);
  const [showStartScreen, setShowStartScreen] = useState(true);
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

  if (showStartScreen) {
    return (
      <StartScreen
        onStartGame={handleStartGame}
        aiDifficulty={aiDifficulty}
        onDifficultyChange={setAiDifficulty}
      />
    );
  }

  return (
    <div className="app-container">
      <div className="game-layout">
        <StatusPanel
          gameState={game.gameState}
          gameMode={gameMode}
          onReset={handleReset}
          onResetScores={handleResetScores}
        />
        <GameBoard
          gameState={game.gameState}
          gameMode={gameMode}
          aiDifficulty={aiDifficulty}
          placeStone={game.placeStone}
          captureStone={game.captureStone}
          processTurn={game.processTurn}
          getValidMoves={game.getValidMovesForPlayer}
        />
        <GameLog gameState={game.gameState} />
      </div>
      {game.gameState.gameOver && (
        <GameOverModal
          winner={game.gameState.winner}
          onNewGame={handleReset}
        />
      )}
    </div>
  );
}

export default App;

