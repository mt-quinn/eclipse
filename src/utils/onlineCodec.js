import { PLAYERS } from '../constants/gameConstants';

function toArray(setLike) {
  if (!setLike) return [];
  if (Array.isArray(setLike)) return setLike;
  if (setLike instanceof Set) return Array.from(setLike);
  return [];
}

export function encodeGameState(state) {
  return {
    board: state.board || {},
    lockedSpaces: {
      white: toArray(state.lockedSpaces?.white),
      black: toArray(state.lockedSpaces?.black),
    },
    currentPlayer: state.currentPlayer || PLAYERS.WHITE,
    lunarPhase: state.lunarPhase ?? null,
    turnCount: state.turnCount ?? 0,
    gameOver: !!state.gameOver,
    winner: state.winner ?? null,
    initialSetup: !!state.initialSetup,
    initialPlacements: state.initialPlacements || [],
    touchedStones: {
      white: toArray(state.touchedStones?.white),
      black: toArray(state.touchedStones?.black),
    },
    scores: {
      white: state.scores?.white ?? 0,
      black: state.scores?.black ?? 0,
      draws: state.scores?.draws ?? 0,
    },
    moveHistory: state.moveHistory || [],
  };
}

export function decodeGameState(obj) {
  const s = obj || {};
  return {
    board: s.board || {},
    lockedSpaces: {
      white: new Set(toArray(s.lockedSpaces?.white)),
      black: new Set(toArray(s.lockedSpaces?.black)),
    },
    currentPlayer: s.currentPlayer || PLAYERS.WHITE,
    lunarPhase: s.lunarPhase ?? null,
    turnCount: s.turnCount ?? 0,
    gameOver: !!s.gameOver,
    winner: s.winner ?? null,
    initialSetup: !!s.initialSetup,
    initialPlacements: s.initialPlacements || [],
    touchedStones: {
      white: new Set(toArray(s.touchedStones?.white)),
      black: new Set(toArray(s.touchedStones?.black)),
    },
    scores: {
      white: s.scores?.white ?? 0,
      black: s.scores?.black ?? 0,
      draws: s.scores?.draws ?? 0,
    },
    moveHistory: s.moveHistory || [],
  };
}


