import { GAME_RULES, PLAYERS } from '../constants/gameConstants';
import { posToKey, keyToPos, getAdjacentPositions, isAdjacentToPlayerStone } from './boardUtils';

/**
 * Check if a placement is valid
 */
export function isValidPlacement(board, lockedSpaces, player, pos) {
  const key = posToKey(pos);
  
  // Check if position is empty
  if (board[key]) {
    return false;
  }
  
  // Check if position is locked for player
  if (lockedSpaces[player]?.has(key)) {
    return false;
  }
  
  return true;
}

/**
 * Get all charged stones for a player
 */
export function getChargedStones(board, player) {
  const charged = [];
  for (const key in board) {
    if (board[key]?.player === player && board[key]?.charged) {
      charged.push(key);
    }
  }
  return charged;
}

/**
 * Get all capturable stones for a player
 */
export function getCapturableStones(board, player) {
  const opponent = player === PLAYERS.WHITE ? PLAYERS.BLACK : PLAYERS.WHITE;
  const capturable = [];
  const chargedStones = getChargedStones(board, player);
  
  // Only proceed if player has enough charged stones
  if (chargedStones.length < GAME_RULES.CHARGED_STONES_FOR_CAPTURE) {
    return capturable;
  }
  
  // Find all opponent stones that are adjacent to any player stone
  for (const key in board) {
    if (board[key] && board[key].player === opponent) {
      const pos = keyToPos(key);
      
      // Check if adjacent to any player stone
      if (isAdjacentToPlayerStone(board, player, pos)) {
        // Either the opponent stone isn't charged, or we have enough 
        // charged stones (3+) to overcome a charged opponent stone
        if (!board[key].charged || chargedStones.length >= GAME_RULES.CHARGED_STONES_FOR_CAPTURE) {
          capturable.push(pos);
        }
      }
    }
  }
  
  return capturable;
}

/**
 * Check for victory condition (completed ring)
 */
export function checkVictory(board) {
  const rings = 3;
  const sectors = 6;
  
  for (let ring = 0; ring < rings; ring++) {
    let whiteCount = 0;
    let blackCount = 0;
    
    for (let sector = 0; sector < sectors; sector++) {
      const key = posToKey([ring, sector]);
      if (board[key]) {
        if (board[key].player === PLAYERS.WHITE) {
          whiteCount++;
        } else if (board[key].player === PLAYERS.BLACK) {
          blackCount++;
        }
      }
    }
    
    if (whiteCount === GAME_RULES.RINGS_TO_WIN) {
      return PLAYERS.WHITE;
    }
    if (blackCount === GAME_RULES.RINGS_TO_WIN) {
      return PLAYERS.BLACK;
    }
  }
  
  return null;
}

/**
 * Check if game is a draw (both players have no valid moves)
 */
export function checkForDraw(board, lockedSpaces) {
  const whiteValidMoves = getValidMoves(board, lockedSpaces, PLAYERS.WHITE);
  const blackValidMoves = getValidMoves(board, lockedSpaces, PLAYERS.BLACK);
  
  return whiteValidMoves.length === 0 && blackValidMoves.length === 0;
}

/**
 * Get all valid moves for a player
 */
export function getValidMoves(board, lockedSpaces, player, initialSetup = false) {
  const moves = [];
  
  if (initialSetup) {
    // Initial placement - any empty space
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
  
  // Check if captures are available
  const chargedStones = getChargedStones(board, player);
  if (chargedStones.length >= GAME_RULES.CHARGED_STONES_FOR_CAPTURE) {
    const capturableStones = getCapturableStones(board, player);
    for (const pos of capturableStones) {
      moves.push({ pos, type: 'capture' });
    }
  }
  
  // Regular placement - any empty and unlocked space
  for (let ring = 0; ring < 3; ring++) {
    for (let sector = 0; sector < 6; sector++) {
      const pos = [ring, sector];
      if (isValidPlacement(board, lockedSpaces, player, pos)) {
        moves.push({ pos, type: 'place' });
      }
    }
  }
  
  return moves;
}

/**
 * Charge stones in a specific sector
 */
export function chargeStonesInSector(board, touchedStones, sector) {
  const updates = [];
  
  for (const key in board) {
    const pos = keyToPos(key);
    if (pos && pos[1] === sector) {
      // Only charge once per touch
      if (!touchedStones.has(key) && !board[key].charged) {
        board[key].charged = true;
        touchedStones.add(key);
        updates.push({ key, pos });
      }
    }
  }
  
  return updates;
}

/**
 * Unlock spaces in a specific sector
 */
export function unlockSpacesInSector(lockedSpaces, sector) {
  const unlocked = { white: [], black: [] };
  
  for (let ring = 0; ring < 3; ring++) {
    const pos = [ring, sector];
    const key = posToKey(pos);
    
    if (lockedSpaces.white?.has(key)) {
      lockedSpaces.white.delete(key);
      unlocked.white.push(pos);
    }
    
    if (lockedSpaces.black?.has(key)) {
      lockedSpaces.black.delete(key);
      unlocked.black.push(pos);
    }
  }
  
  return unlocked;
}

