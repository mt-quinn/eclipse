// Board configuration
export const BOARD_CONFIG = {
  CENTER_X: 325,
  CENTER_Y: 325,
  RINGS: [
    // NOTE: these radii are purely visual/layout. With the enlarged slot/stone sizes,
    // we keep the outer ring far enough in that the outer edge of the outermost slots
    // just touches the board face circle.
    { radius: 91, label: 'R1' },
    { radius: 182, label: 'R2' },
    { radius: 264, label: 'R3' },
  ],
  SECTORS: 6,
  SECTOR_ANGLES: [0, 60, 120, 180, 240, 300], // Degrees from top (12 o'clock)
  LUNAR_CONE_WIDTH: 20, // Degrees (10° each side)
  VIEWBOX_SIZE: 650, // Increased to prevent clipping
};

// Game rules
export const GAME_RULES = {
  RINGS_TO_WIN: 6, // Stones needed to complete a ring
  CHARGED_STONES_FOR_CAPTURE: 3,
  LUNAR_ROTATION_NORMAL: 2, // Rotates every 2 turns
  LUNAR_ROTATION_SKIP: 1, // Rotates every turn when someone is skipped
};

// Players
export const PLAYERS = {
  WHITE: 'white',
  BLACK: 'black',
};

// Move types
export const MOVE_TYPES = {
  PLACE: 'place',
  CAPTURE: 'capture',
  DISCHARGE: 'discharge',
};

// AI difficulty levels
export const AI_DIFFICULTY = {
  EASY: 1,
  MEDIUM: 2,
  HARD: 3,
};

// Colors
export const COLORS = {
  WHITE_STONE: '#f0f0f0',
  BLACK_STONE: '#9966ff',
  BOARD_BG: '#1a1a2e',
  RING_COLOR: '#4a4e69',
  SECTOR_COLOR: '#222233',
  HOVER_COLOR: '#686d96',
  LUNAR_COLOR: '#c8b6ff',
  LOCKED_WHITE: 'rgba(255, 0, 0, 0.2)',
  LOCKED_BLACK: 'rgba(0, 0, 255, 0.2)',
  HIGHLIGHT: '#50fa7b',
  CHARGED_GLOW: '#ffcc00',
  BACKGROUND: '#0f172a',
  GLASS_BG: 'rgba(30, 41, 59, 0.7)',
  GLASS_BORDER: 'rgba(255, 255, 255, 0.1)',
};

// Animation durations (ms)
export const ANIMATIONS = {
  CAPTURE_FLASH: 800,
  CAPTURE_TEXT: 1000,
  LUNAR_ROTATION: 1000,
  STONE_PLACE: 300,
  PULSE_GLOW: 1500,
  BORDER_PULSE: 1500,
};

