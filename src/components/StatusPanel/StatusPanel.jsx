import { getChargedStones } from '../../utils/gameLogic';
import { PLAYERS } from '../../constants/gameConstants';
import './StatusPanel.css';

function StatusPanel({ gameState, gameMode, onReset, onResetScores }) {
  const whiteCharged = getChargedStones(gameState.board, PLAYERS.WHITE).length;
  const blackCharged = getChargedStones(gameState.board, PLAYERS.BLACK).length;
  
  const currentPlayerName = gameState.currentPlayer === PLAYERS.WHITE ? 'White' : 'Black';
  const phaseDisplay = gameState.lunarPhase !== null ? gameState.lunarPhase + 1 : 'Not set';

  return (
    <div className="status-panel glass">
      <div className="status-info">
        <div className={`status-item player-${gameState.currentPlayer}`}>
          {currentPlayerName}'s Turn
        </div>
        <div className="status-item">
          Turn: {gameState.turnCount}
        </div>
        <div className="status-item text-lunar">
          Phase: {phaseDisplay}
        </div>
      </div>
      <div className="status-charged">
        <div className="charged-indicator">
          <span className="text-white">W:</span>
          <span className="charged-count">{whiteCharged}</span>
        </div>
        <div className="charged-indicator">
          <span className="text-black">B:</span>
          <span className="charged-count">{blackCharged}</span>
        </div>
      </div>
      <div className="status-scores">
        <div className="score-mini">
          <span className="text-white">{gameState.scores.white}</span>
          <span className="text-black">{gameState.scores.black}</span>
          <span className="text-lunar">{gameState.scores.draws}</span>
        </div>
      </div>
      <div className="status-actions">
        <button className="btn btn-sm" onClick={onReset}>
          Reset
        </button>
        {onResetScores && (
          <button className="btn btn-sm" onClick={onResetScores} title="Reset Scores">
            🗑️
          </button>
        )}
      </div>
    </div>
  );
}

export default StatusPanel;

