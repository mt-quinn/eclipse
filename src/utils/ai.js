import { GAME_RULES, PLAYERS, AI_DIFFICULTY } from '../constants/gameConstants';
import { posToKey, getAdjacentPositions } from './boardUtils';
import { getChargedStones, getCapturableStones } from './gameLogic';

/**
 * AI player implementation with three difficulty levels
 */
export class AIPlayer {
  constructor(player, difficulty = AI_DIFFICULTY.MEDIUM) {
    this.player = player;
    this.difficulty = difficulty;
    this.opponent = player === PLAYERS.WHITE ? PLAYERS.BLACK : PLAYERS.WHITE;
  }

  /**
   * Choose the best move given the current game state
   */
  chooseMove(gameState) {
    const { board, lockedSpaces, initialSetup } = gameState;
    
    if (initialSetup) {
      const move = this.chooseInitialPlacement(board, lockedSpaces);
      // Ensure move has the correct format
      if (move && move.pos) {
        return { pos: move.pos, type: 'place' };
      }
      return move;
    }
    
    const moves = this.getValidMoves(board, lockedSpaces);
    if (moves.length === 0) return null;
    
    const evaluation = {
      winningMoves: [],
      blockingMoves: [],
      captureMoves: [],
      strategicPlacements: [],
    };
    
    // Analyze each possible move
    for (const move of moves) {
      if (move.type === 'capture') {
        const captureValue = this.evaluateCapture(board, move.pos);
        if (captureValue > 0) {
          evaluation.captureMoves.push({ move, value: captureValue });
        }
      } else {
        // Check if this move completes a ring
        if (this.wouldCompleteRing(board, this.player, move.pos)) {
          evaluation.winningMoves.push(move);
          continue;
        }
        
        // Check if this blocks opponent's ring
        if (this.wouldBlockRing(board, this.opponent, move.pos)) {
          evaluation.blockingMoves.push(move);
          continue;
        }
        
        // Evaluate strategic value
        const value = this.evaluatePosition(board, gameState.lunarPhase, move.pos);
        evaluation.strategicPlacements.push({ move, value });
      }
    }
    
    // Decision making based on difficulty
    if (evaluation.winningMoves.length > 0) {
      return evaluation.winningMoves[0];
    }
    
    if (evaluation.blockingMoves.length > 0 && this.difficulty > AI_DIFFICULTY.EASY) {
      return evaluation.blockingMoves[0];
    }
    
    // Sort captures by value
    evaluation.captureMoves.sort((a, b) => b.value - a.value);
    
    // High-value capture available
    if (evaluation.captureMoves.length > 0 && 
        evaluation.captureMoves[0].value >= 8 && 
        this.difficulty > AI_DIFFICULTY.EASY) {
      return evaluation.captureMoves[0].move;
    }
    
    // Sort strategic placements by value
    evaluation.strategicPlacements.sort((a, b) => b.value - a.value);
    
    // Mix of strategy based on difficulty
    const rand = Math.random();
    if (this.difficulty === AI_DIFFICULTY.HARD) {
      // Highly strategic play
      if (evaluation.captureMoves.length > 0 && evaluation.captureMoves[0].value > 5 && rand < 0.7) {
        return evaluation.captureMoves[0].move;
      }
      return evaluation.strategicPlacements[0]?.move || moves[0];
    } else if (this.difficulty === AI_DIFFICULTY.MEDIUM) {
      // Mix of strategic and opportunistic play
      if (evaluation.captureMoves.length > 0 && evaluation.captureMoves[0].value > 3 && rand < 0.5) {
        return evaluation.captureMoves[0].move;
      }
      const topMoves = evaluation.strategicPlacements.slice(0, 2);
      return topMoves[Math.floor(rand * topMoves.length)]?.move || moves[0];
    } else {
      // More random play
      if (evaluation.captureMoves.length > 0 && rand < 0.3) {
        return evaluation.captureMoves[Math.floor(rand * evaluation.captureMoves.length)].move;
      }
      return evaluation.strategicPlacements[Math.floor(rand * evaluation.strategicPlacements.length)]?.move || moves[0];
    }
  }

  /**
   * Evaluate the value of a capture move
   */
  evaluateCapture(board, pos) {
    let value = 5; // Base value for any capture
    
    // Check if target stone is part of a potential ring
    if (this.isPartOfPotentialRing(board, this.opponent, pos)) {
      value += 5;
    }
    
    // Check if target stone is charged
    const key = posToKey(pos);
    if (board[key]?.charged) {
      value += 3;
    }
    
    // Check if capture would prevent opponent from capturing
    if (this.wouldPreventCapture(board, pos)) {
      value += 4;
    }
    
    return value;
  }

  /**
   * Evaluate the strategic value of a placement position
   */
  evaluatePosition(board, lunarPhase, pos) {
    let value = 0;
    const [ring, sector] = pos;
    
    // Value center ring positions higher
    if (ring === 1) value += 2;
    
    // Value positions that could form part of multiple rings
    value += this.countPotentialRings(board, this.player, pos);
    
    // Value positions adjacent to charged stones
    if (this.isAdjacentToCharged(board, pos)) value += 2;
    
    // Value positions in or adjacent to lunar phase
    if (lunarPhase !== null) {
      if (sector === lunarPhase) {
        value += 3;
      } else if ((sector + 1) % 6 === lunarPhase || (sector - 1 + 6) % 6 === lunarPhase) {
        value += 1;
      }
    }
    
    return value;
  }

  /**
   * Check if a move would complete a ring
   */
  wouldCompleteRing(board, player, pos) {
    const [ring, sector] = pos;
    let count = 1; // Count the stone we're simulating
    
    for (let s = 0; s < 6; s++) {
      if (s !== sector) {
        const checkKey = posToKey([ring, s]);
        if (board[checkKey]?.player === player) {
          count++;
        }
      }
    }
    return count === GAME_RULES.RINGS_TO_WIN;
  }

  /**
   * Check if a move would block opponent from completing a ring
   */
  wouldBlockRing(board, opponent, pos) {
    const [ring, sector] = pos;
    let count = 0;
    for (let s = 0; s < 6; s++) {
      if (s !== sector) {
        const key = posToKey([ring, s]);
        if (board[key]?.player === opponent) {
          count++;
        }
      }
    }
    return count === 4; // Opponent needs one more for a ring
  }

  /**
   * Check if position is part of a potential ring
   */
  isPartOfPotentialRing(board, player, pos) {
    const [ring] = pos;
    let count = 0;
    let gap = false;
    for (let s = 0; s < 6; s++) {
      const key = posToKey([ring, s]);
      if (board[key]?.player === player) {
        count++;
      } else if (!board[key]) {
        gap = true;
      }
    }
    return count >= 3 && gap;
  }

  /**
   * Check if capture would prevent opponent capture
   */
  wouldPreventCapture(board, pos) {
    const key = posToKey(pos);
    return board[key]?.charged && this.isAdjacentToCharged(board, pos);
  }

  /**
   * Count potential rings a position could be part of
   */
  countPotentialRings(board, player, pos) {
    let count = 0;
    const [ring, sector] = pos;
    
    // Check same ring
    let sameRingCount = 0;
    for (let s = 0; s < 6; s++) {
      const key = posToKey([ring, s]);
      if (s !== sector && board[key]?.player === player) {
        sameRingCount++;
      }
    }
    if (sameRingCount >= 2) count++;
    
    return count;
  }

  /**
   * Check if position is adjacent to charged stones
   */
  isAdjacentToCharged(board, pos) {
    const adjacentPositions = getAdjacentPositions(pos);
    for (const adjPos of adjacentPositions) {
      const key = posToKey(adjPos);
      if (board[key]?.charged) {
        return true;
      }
    }
    return false;
  }

  /**
   * Choose initial placement
   */
  chooseInitialPlacement(board, lockedSpaces) {
    const validMoves = this.getValidMoves(board, lockedSpaces, true);
    if (validMoves.length === 0) return null;
    
    const middleRingMoves = validMoves.filter(move => move.pos[0] === 1);
    
    if (middleRingMoves.length > 0) {
      const move = middleRingMoves[Math.floor(Math.random() * middleRingMoves.length)];
      return { pos: move.pos, type: 'place' };
    }
    const move = validMoves[Math.floor(Math.random() * validMoves.length)];
    return { pos: move.pos, type: 'place' };
  }

  /**
   * Get valid moves for AI
   */
  getValidMoves(board, lockedSpaces, initialSetup = false) {
    const moves = [];
    
    if (initialSetup) {
      for (let ring = 0; ring < 3; ring++) {
        for (let sector = 0; sector < 6; sector++) {
          const pos = [ring, sector];
          const key = posToKey(pos);
          if (!board[key]) {
            moves.push({ pos, type: 'place' });
          }
        }
      }
      return moves;
    }
    
    const chargedStones = getChargedStones(board, this.player);
    if (chargedStones.length >= GAME_RULES.CHARGED_STONES_FOR_CAPTURE) {
      const capturableStones = getCapturableStones(board, this.player);
      for (const pos of capturableStones) {
        moves.push({ pos, type: 'capture' });
      }
    }
    
    for (let ring = 0; ring < 3; ring++) {
      for (let sector = 0; sector < 6; sector++) {
        const pos = [ring, sector];
        const key = posToKey(pos);
        if (!board[key] && !lockedSpaces[this.player]?.has(key)) {
          moves.push({ pos, type: 'place' });
        }
      }
    }
    
    return moves;
  }
}

