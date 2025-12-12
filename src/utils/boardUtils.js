import { BOARD_CONFIG } from '../constants/gameConstants';

/**
 * Convert position array [ring, sector] to key string "(ring,sector)"
 */
export function posToKey(pos) {
  return `(${pos[0]},${pos[1]})`;
}

/**
 * Convert key string "(ring,sector)" to position array [ring, sector]
 */
export function keyToPos(key) {
  const matches = key.match(/\((\d+),(\d+)\)/);
  if (matches) {
    return [parseInt(matches[1]), parseInt(matches[2])];
  }
  return null;
}

/**
 * Format position for display (R1S1 format)
 */
export function formatCoordinate(ring, sector) {
  const displaySector = sector + 1;
  const displayRing = ring + 1;
  return `R${displayRing}S${displaySector}`;
}

/**
 * Convert position to display format
 */
export function posToDisplayFormat(pos) {
  return formatCoordinate(pos[0], pos[1]);
}

/**
 * Convert display format (R1S1) to position array [ring, sector]
 */
export function displayFormatToPos(displayFormat) {
  const match = displayFormat.match(/R(\d+)S(\d+)/);
  if (match) {
    const ring = parseInt(match[1]) - 1;
    const sector = parseInt(match[2]) - 1;
    return [ring, sector];
  }
  return null;
}

/**
 * Get all adjacent positions to a given position
 */
export function getAdjacentPositions(pos) {
  const [ring, sector] = pos;
  const adjacent = [];

  // Same sector, adjacent rings
  if (ring > 0) {
    adjacent.push([ring - 1, sector]);
  }
  if (ring < BOARD_CONFIG.RINGS.length - 1) {
    adjacent.push([ring + 1, sector]);
  }

  // Same ring, adjacent sectors (wrapping around)
  adjacent.push([ring, (sector - 1 + BOARD_CONFIG.SECTORS) % BOARD_CONFIG.SECTORS]);
  adjacent.push([ring, (sector + 1) % BOARD_CONFIG.SECTORS]);

  return adjacent;
}

/**
 * Calculate pixel coordinates for a position on the board
 */
export function positionToCoords(pos) {
  const [ring, sector] = pos;
  const radius = BOARD_CONFIG.RINGS[ring].radius;
  const angleRad = (BOARD_CONFIG.SECTOR_ANGLES[sector] - 90) * (Math.PI / 180);
  
  return {
    x: BOARD_CONFIG.CENTER_X + Math.cos(angleRad) * radius,
    y: BOARD_CONFIG.CENTER_Y + Math.sin(angleRad) * radius,
  };
}

/**
 * Check if a position is adjacent to any of the player's stones
 */
export function isAdjacentToPlayerStone(board, player, pos) {
  const adjacentPositions = getAdjacentPositions(pos);
  
  for (const adjPos of adjacentPositions) {
    const adjKey = posToKey(adjPos);
    if (board[adjKey] && board[adjKey].player === player) {
      return true;
    }
  }
  
  return false;
}

/**
 * Get all positions on the board
 */
export function getAllPositions() {
  const positions = [];
  for (let ring = 0; ring < BOARD_CONFIG.RINGS.length; ring++) {
    for (let sector = 0; sector < BOARD_CONFIG.SECTORS; sector++) {
      positions.push([ring, sector]);
    }
  }
  return positions;
}

