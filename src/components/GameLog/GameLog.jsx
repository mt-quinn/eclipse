import { useRef, useEffect } from 'react';
import { posToDisplayFormat } from '../../utils/boardUtils';
import './GameLog.css';

function GameLog({ gameState }) {
  const logRef = useRef(null);
  const entriesRef = useRef([]);

  useEffect(() => {
    // Auto-scroll to bottom
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [gameState.moveHistory]);

  // Generate log entries from game state
  useEffect(() => {
    // This would be populated by game actions
    // For now, we'll show basic status
  }, [gameState]);

  const formatMessage = (entry) => {
    if (entry.includes('R') && entry.includes('S')) {
      // Has coordinates - could highlight them
      return entry;
    }
    return entry;
  };

  return (
    <div className="game-log-container glass">
      <div className="game-log-header">
        <h3 className="game-log-title">Game Log</h3>
      </div>
      <div className="game-log-content" ref={logRef}>
        {gameState.moveHistory.length === 0 && (
          <div className="log-entry">Game started. {gameState.currentPlayer === 'white' ? 'White' : 'Black'} plays first.</div>
        )}
        {gameState.moveHistory.map((move, index) => {
          const playerName = move.player === 'white' ? 'White' : 'Black';
          const coord = posToDisplayFormat(move.positions[0]);
          
          let message = '';
          let className = `log-entry ${move.player}-move`;
          
          if (move.type === 'place') {
            message = `${playerName} placed a stone at ${coord}`;
          } else if (move.type === 'capture') {
            message = `${playerName} captured stone at ${coord}`;
            className += ' capture';
          }
          
          return (
            <div key={index} className={className}>
              {message}
            </div>
          );
        })}
        {gameState.lunarPhase !== null && gameState.turnCount > 0 && (
          <div className="log-entry lunar-phase">
            Lunar Phase rotated to sector {gameState.lunarPhase + 1}
          </div>
        )}
      </div>
    </div>
  );
}

export default GameLog;

