import { useCallback } from 'react';
import { AIPlayer } from '../utils/ai';
import { PLAYERS } from '../constants/gameConstants';

export function useAI(gameState, gameMode, aiDifficulty, placeStone, captureStone, processTurn) {
  const makeAIMove = useCallback(() => {
    if (gameMode !== 'pve') return;
    if (gameState.currentPlayer !== PLAYERS.BLACK) return;
    if (gameState.gameOver) return;
    
    const ai = new AIPlayer(PLAYERS.BLACK, aiDifficulty);
    const move = ai.chooseMove({
      board: gameState.board,
      lockedSpaces: gameState.lockedSpaces,
      lunarPhase: gameState.lunarPhase,
      initialSetup: gameState.initialSetup,
    });
    
    if (!move || !move.pos) {
      // No valid moves - let processTurn handle it
      processTurn();
      return;
    }
    
    if (move.type === 'capture') {
      const success = captureStone(PLAYERS.BLACK, move.pos);
      if (success) {
        setTimeout(() => {
          processTurn();
        }, 800);
      } else {
        processTurn();
      }
    } else {
      // Default to 'place' if type is not specified (for initial setup)
      const result = placeStone(PLAYERS.BLACK, move.pos);
      if (result.success) {
        setTimeout(() => {
          processTurn();
        }, 300);
      } else {
        processTurn();
      }
    }
  }, [gameState, gameMode, aiDifficulty, placeStone, captureStone, processTurn]);
  
  return { makeAIMove };
}

