import { useState, useCallback, useRef } from 'react';
import { PLAYERS, GAME_RULES, MOVE_TYPES } from '../constants/gameConstants';
import { posToKey, keyToPos, getAdjacentPositions } from '../utils/boardUtils';
import { 
  getChargedStones, 
  checkVictory, 
  checkForDraw,
  getValidMoves,
  chargeStonesInSector,
  unlockSpacesInSector,
} from '../utils/gameLogic';

const INITIAL_STATE = {
  board: {},
  lockedSpaces: {
    white: new Set(),
    black: new Set(),
  },
  currentPlayer: PLAYERS.WHITE,
  lunarPhase: null,
  turnCount: 0,
  gameOver: false,
  winner: null,
  initialSetup: true,
  initialPlacements: [],
  touchedStones: {
    white: new Set(),
    black: new Set(),
  },
  scores: {
    white: 0,
    black: 0,
    draws: 0,
  },
  moveHistory: [],
};

export function useGameState() {
  const [gameState, setGameState] = useState(INITIAL_STATE);
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const updateState = useCallback((updates) => {
    setGameState(prev => {
      const next = { ...prev, ...updates };
      gameStateRef.current = next;
      return next;
    });
  }, []);

  // Replace the entire game state (used for online sync). Callers must provide the full shape.
  const setFullState = useCallback((nextState) => {
    setGameState(() => {
      gameStateRef.current = nextState;
      return nextState;
    });
  }, []);

  // Read the latest state (including synchronous updates via gameStateRef).
  const getState = useCallback(() => {
    return gameStateRef.current;
  }, []);

  const placeStone = useCallback((player, pos) => {
    const state = gameStateRef.current;
    const key = posToKey(pos);
    
    if (state.board[key]) {
      return { success: false, message: 'Space is already occupied' };
    }
    
    if (state.lockedSpaces[player].has(key)) {
      return { success: false, message: 'This space is locked for your stones' };
    }
    
    const newBoard = { ...state.board };
    newBoard[key] = { player, charged: false };
    
    const moveHistory = [...state.moveHistory, {
      type: MOVE_TYPES.PLACE,
      player,
      positions: [pos],
      turnCount: state.turnCount,
    }];
    
    updateState({
      board: newBoard,
      moveHistory,
    });
    
    return { success: true };
  }, [updateState]);

  const captureStone = useCallback((player, pos) => {
    const state = gameStateRef.current;
    const key = posToKey(pos);
    const chargedStones = getChargedStones(state.board, player);
    
    if (chargedStones.length < GAME_RULES.CHARGED_STONES_FOR_CAPTURE) {
      return false;
    }
    
    if (!state.board[key] || state.board[key].player === player) {
      return false;
    }
    
    // Check adjacency
    const adjacentPositions = getAdjacentPositions(pos);
    let isAdjacent = false;
    for (const adjPos of adjacentPositions) {
      const adjKey = posToKey(adjPos);
      if (state.board[adjKey]?.player === player) {
        isAdjacent = true;
        break;
      }
    }
    
    if (!isAdjacent) {
      return false;
    }
    
    const capturedPlayer = state.board[key].player;
    const newBoard = { ...state.board };
    delete newBoard[key];
    
    const newLockedSpaces = {
      ...state.lockedSpaces,
      [capturedPlayer]: new Set(state.lockedSpaces[capturedPlayer]),
    };
    newLockedSpaces[capturedPlayer].add(key);
    
    // Discharge 3 stones
    const dischargedStones = chargedStones.slice(0, 3);
    dischargedStones.forEach(stoneKey => {
      if (newBoard[stoneKey]) {
        newBoard[stoneKey].charged = false;
      }
      state.touchedStones[player].delete(stoneKey);
    });
    
    const moveHistory = [...state.moveHistory, {
      type: MOVE_TYPES.CAPTURE,
      player,
      positions: [pos],
      dischargedStones: dischargedStones.map(key => keyToPos(key)),
      turnCount: state.turnCount,
    }];
    
    updateState({
      board: newBoard,
      lockedSpaces: newLockedSpaces,
      touchedStones: {
        ...state.touchedStones,
        [player]: new Set(state.touchedStones[player]),
      },
      moveHistory,
    });
    
    return true;
  }, [updateState]);

  const rotateLunarPhase = useCallback(() => {
    const state = gameStateRef.current;
    if (state.lunarPhase === null) return;
    
    const newPhase = (state.lunarPhase + 1) % 6;
    const newTouchedStones = {
      white: new Set(state.touchedStones.white),
      black: new Set(state.touchedStones.black),
    };
    
    // Charge stones in new sector
    const whiteUpdates = chargeStonesInSector(state.board, newTouchedStones.white, newPhase);
    const blackUpdates = chargeStonesInSector(state.board, newTouchedStones.black, newPhase);
    
    const newBoard = { ...state.board };
    [...whiteUpdates, ...blackUpdates].forEach(({ key }) => {
      if (newBoard[key]) {
        newBoard[key].charged = true;
      }
    });
    
    // Unlock spaces in new sector
    const newLockedSpaces = {
      white: new Set(state.lockedSpaces.white),
      black: new Set(state.lockedSpaces.black),
    };
    const unlocked = unlockSpacesInSector(newLockedSpaces, newPhase);
    
    updateState({
      lunarPhase: newPhase,
      board: newBoard,
      touchedStones: newTouchedStones,
      lockedSpaces: newLockedSpaces,
    });
    
    return { phase: newPhase, charged: [...whiteUpdates, ...blackUpdates], unlocked };
  }, [updateState]);

  const processTurn = useCallback(() => {
    const state = gameStateRef.current;
    
    // Check for win
    const winner = checkVictory(state.board);
    if (winner) {
      updateState({
        gameOver: true,
        winner,
        scores: {
          ...state.scores,
          [winner]: state.scores[winner] + 1,
        },
      });
      return;
    }
    
    // Check for draw
    if (checkForDraw(state.board, state.lockedSpaces)) {
      updateState({
        gameOver: true,
        winner: null,
        scores: {
          ...state.scores,
          draws: state.scores.draws + 1,
        },
      });
      return;
    }
    
    if (state.initialSetup) {
      if (state.currentPlayer === PLAYERS.WHITE) {
        updateState({ currentPlayer: PLAYERS.BLACK });
      } else {
        // End initial setup
        const randomPhase = Math.floor(Math.random() * 6);
        updateState({
          initialSetup: false,
          currentPlayer: PLAYERS.WHITE,
          lunarPhase: randomPhase,
          turnCount: 0,
        });
        // Charge initial stones
        const newTouchedStones = {
          white: new Set(state.touchedStones.white),
          black: new Set(state.touchedStones.black),
        };
        const newBoard = { ...state.board };
        const whiteUpdates = chargeStonesInSector(newBoard, newTouchedStones.white, randomPhase);
        const blackUpdates = chargeStonesInSector(newBoard, newTouchedStones.black, randomPhase);
        [...whiteUpdates, ...blackUpdates].forEach(({ key }) => {
          if (newBoard[key]) {
            newBoard[key].charged = true;
          }
        });
        updateState({
          board: newBoard,
          touchedStones: newTouchedStones,
        });
      }
      return;
    }
    
    // Normal play
    const newTurnCount = state.turnCount + 1;
    const nextPlayer = state.currentPlayer === PLAYERS.WHITE ? PLAYERS.BLACK : PLAYERS.WHITE;
    const nextPlayerMoves = getValidMoves(state.board, state.lockedSpaces, nextPlayer);
    
    if (nextPlayerMoves.length === 0) {
      // Check if both players have no moves (draw)
      const currentPlayerMoves = getValidMoves(state.board, state.lockedSpaces, state.currentPlayer);
      if (currentPlayerMoves.length === 0) {
        updateState({
          gameOver: true,
          winner: null,
          scores: {
            ...state.scores,
            draws: state.scores.draws + 1,
          },
        });
        return;
      }
      
      // Skip next player, rotate lunar phase
      rotateLunarPhase();
      updateState({ turnCount: newTurnCount });
      return;
    }
    
    // Normal turn - rotate lunar phase after black's turn
    if (state.currentPlayer === PLAYERS.BLACK) {
      rotateLunarPhase();
    }
    
    updateState({
      currentPlayer: nextPlayer,
      turnCount: newTurnCount,
    });
  }, [updateState, rotateLunarPhase]);

  const resetGame = useCallback(() => {
    // Preserve scores when resetting
    setGameState(prev => ({
      ...INITIAL_STATE,
      scores: prev.scores,
    }));
  }, []);

  const getValidMovesForPlayer = useCallback((player) => {
    const state = gameStateRef.current;
    return getValidMoves(state.board, state.lockedSpaces, player, state.initialSetup);
  }, []);

  return {
    gameState,
    placeStone,
    captureStone,
    processTurn,
    rotateLunarPhase,
    resetGame,
    getValidMovesForPlayer,
    updateState,
    setFullState,
    getState,
  };
}

