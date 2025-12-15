import { useEffect, useRef, useState } from 'react';
import { useAI } from '../../hooks/useAI';
import LegendModal from '../LegendModal/LegendModal';
import {
  BOARD_CONFIG,
  COLORS,
  PLAYERS,
  GAME_RULES
} from '../../constants/gameConstants';
import {
  posToKey,
  posToDisplayFormat,
  positionToCoords,
  getAllPositions,
  getAdjacentPositions,
} from '../../utils/boardUtils';
import {
  getChargedStones,
  getCapturableStones
} from '../../utils/gameLogic';

// import './GameBoard.css'; // Removed in favor of inline styles and global tailwind

// New Theme Colors
const THEME = {
  BG_DARK: '#050a18',
  BG_LIGHT: '#1a1a2e',
  ACCENT: '#8b5cf6',
  ACCENT_GLOW: '#7c3aed',
  HIGHLIGHT: '#34d399',
  GOLD: '#fbbf24',
  WHITE_STONE_Start: '#ffffff',
  WHITE_STONE_End: '#94a3b8',
  BLACK_STONE_Start: '#a78bfa',
  BLACK_STONE_End: '#4c1d95',
  RING_Start: '#475569',
  RING_End: '#1e293b',
};

// Board sizing tweaks
const SIZE_SCALE = 1.5; // +50% for stones + slots
const STONE_R = 15 * SIZE_SCALE;
const SLOT_R = 20 * SIZE_SCALE;
const SLOT_CUTOUT_R = 22 * SIZE_SCALE;
const fmt = (n) => String(Math.round(n * 100) / 100); // stable SVG attrs, avoids noisy floats

function GameBoard({
  gameState,
  gameMode,
  aiDifficulty,
  placeStone,
  captureStone,
  processTurn,
  getValidMoves,
  showCoordinates = false,
  highlightedPos = null,
  aiName = 'AI',
  onlineSeat = null, // 'white'|'black'|'spectator'|null
}) {
  const svgRef = useRef(null);
  const defsRef = useRef(null);
  const boardBaseRef = useRef(null);
  const moonSrcRef = useRef(null);
  const lunarGroupRef = useRef(null);
  const previousPhaseRef = useRef(null);
  const lunarAngleRef = useRef(null); // current visual angle in degrees (can exceed 360)
  const lunarRafRef = useRef(null);
  const staticLayerRef = useRef(null);
  const gridGroupRef = useRef(null);
  const slotLayerRef = useRef(null);
  const slotVisualsRef = useRef(new Map()); // key -> { shadow, slot, highlight, depth, seal, hatch, glyph }
  const dynamicLayerRef = useRef(null);
  const connectionLayerRef = useRef(null);
  const stoneLayerRef = useRef(null);
  const stoneVisualsRef = useRef(new Map()); // key -> visuals
  const highlightLayerRef = useRef(null);
  const hudLayerRef = useRef(null); // coord labels + AI callout (svg overlays)
  const underSlotsLayerRef = useRef(null); // lunar caustic line lives under slots
  const lunarCausticGroupRef = useRef(null); // rotates with lunar wedge, but renders under slots
  const [isAnimating, setIsAnimating] = useState(false);
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const legendButtonRef = useRef(null);
  const [aiCallout, setAiCallout] = useState(null); // { pos: [ring,sector], line1: string, line2: string }
  const aiCalloutTimerRef = useRef(null);
  const previousMoveCountRef = useRef(0);
  const { makeAIMove } = useAI(gameState, gameMode, aiDifficulty, placeStone, captureStone, processTurn);

  const nodeClickRef = useRef(null);
  const stoneClickRef = useRef(null);

  const parsePosAttr = (value) => {
    if (!value || typeof value !== 'string') return null;
    const [a, b] = value.split(',').map((v) => Number(v));
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return [a, b];
  };

  // Handle AI turns (including initial setup)
  useEffect(() => {
    if (
      gameMode === 'pve' &&
      gameState.currentPlayer === PLAYERS.BLACK &&
      !gameState.gameOver &&
      !isAnimating
    ) {
      const timer = setTimeout(() => {
        makeAIMove();
      }, 1500 + Math.random() * 2000);
      return () => clearTimeout(timer);
    }
  }, [gameState.currentPlayer, gameState.gameOver, gameMode, isAnimating, makeAIMove]);

  // AI move callout: arrow + subtitle for 3 seconds after AI (black) moves in PvE
  useEffect(() => {
    if (gameMode !== 'pve') return;

    const moveCount = gameState.moveHistory?.length ?? 0;
    const prevCount = previousMoveCountRef.current;
    previousMoveCountRef.current = moveCount;
    if (moveCount === 0 || moveCount === prevCount) return;

    const lastMove = gameState.moveHistory[moveCount - 1];
    if (!lastMove || lastMove.player !== PLAYERS.BLACK || !Array.isArray(lastMove.positions) || !lastMove.positions[0]) return;

    const pos = lastMove.positions[0];
    const action = lastMove.type === 'capture' ? 'captured a stone at' : 'placed a stone at';
    const safeName = (aiName || 'AI').trim().slice(0, 10) || 'AI';
    const line1 = `${safeName} ${action}`;
    const line2 = posToDisplayFormat(pos);

    setAiCallout({ pos, line1, line2 });
    if (aiCalloutTimerRef.current) clearTimeout(aiCalloutTimerRef.current);
    aiCalloutTimerRef.current = setTimeout(() => {
      setAiCallout(null);
    }, 3000);
  }, [aiName, gameMode, gameState.moveHistory]);

  const setLunarRotation = (lunarGroup, degrees) => {
    // Use SVG transform attribute so it rotates around the board center reliably.
    lunarGroup.setAttribute(
      'transform',
      `rotate(${degrees} ${BOARD_CONFIG.CENTER_X} ${BOARD_CONFIG.CENTER_Y})`
    );
  };

  const easeInOutCubic = (t) => {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  const startLunarTween = (lunarGroup, fromDeg, toDeg) => {
    // Cancel any in-flight animation.
    if (lunarRafRef.current !== null) {
      cancelAnimationFrame(lunarRafRef.current);
      lunarRafRef.current = null;
    }

    const durationMs = 1000;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = easeInOutCubic(t);
      const current = fromDeg + (toDeg - fromDeg) * eased;

      lunarAngleRef.current = current;
      setLunarRotation(lunarGroup, current);
      if (lunarCausticGroupRef.current) setLunarRotation(lunarCausticGroupRef.current, current);

      if (t < 1) {
        lunarRafRef.current = requestAnimationFrame(tick);
      } else {
        lunarRafRef.current = null;
        lunarAngleRef.current = toDeg;
        setLunarRotation(lunarGroup, toDeg);
        if (lunarCausticGroupRef.current) setLunarRotation(lunarCausticGroupRef.current, toDeg);
      }
    };

    // Ensure we start from the exact prior angle (no snap).
    lunarAngleRef.current = fromDeg;
    setLunarRotation(lunarGroup, fromDeg);
    if (lunarCausticGroupRef.current) setLunarRotation(lunarCausticGroupRef.current, fromDeg);
    lunarRafRef.current = requestAnimationFrame(tick);
  };

  const createLockedAnimation = (x, y, message = 'LOCKED!') => {
    if (!svgRef.current) return;
    const svg = svgRef.current;

    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', x);
    text.setAttribute('y', y - 26);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'middle');
    text.setAttribute('fill', 'rgba(255, 90, 110, 0.95)');
    text.setAttribute('font-size', '14');
    text.setAttribute('font-weight', '900');
    text.setAttribute('font-family', 'var(--font-family)');
    text.textContent = message;
    text.classList.add('locked-text');
    text.style.pointerEvents = 'none';
    text.style.filter = 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.8))';
    svg.appendChild(text);

    setTimeout(() => {
      if (svg.contains(text)) svg.removeChild(text);
    }, 900);
  };

  const createCaptureAnimation = (x, y) => {
    if (!svgRef.current) return;

    const svg = svgRef.current;

    // Flash circle with enhanced effect
    const flash = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    flash.setAttribute('cx', x);
    flash.setAttribute('cy', y);
    flash.setAttribute('r', '15');
    flash.setAttribute('fill', 'none');
    flash.setAttribute('stroke', COLORS.HIGHLIGHT);
    flash.setAttribute('stroke-width', '6');
    flash.setAttribute('opacity', '0.9');
    flash.classList.add('capture-flash');
    flash.style.filter = 'drop-shadow(0 0 10px ' + COLORS.HIGHLIGHT + ')';
    svg.appendChild(flash);

    // "Captured!" text
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', x);
    text.setAttribute('y', y);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'middle');
    text.setAttribute('fill', 'white');
    text.setAttribute('font-size', '22');
    text.setAttribute('font-weight', 'bold');
    text.setAttribute('font-family', 'var(--font-family)');
    text.textContent = 'Captured!';
    text.classList.add('capture-text');
    text.style.filter = 'drop-shadow(0 0 8px rgba(0, 0, 0, 0.9))';
    svg.appendChild(text);

    setTimeout(() => {
      if (svg.contains(flash)) svg.removeChild(flash);
      if (svg.contains(text)) svg.removeChild(text);
    }, 1000);
  };

  const handleNodeClick = (pos) => {
    if (gameState.gameOver || isAnimating) return;
    if (gameMode === 'pve' && gameState.currentPlayer === PLAYERS.BLACK) return;
    if (gameMode === 'online' && onlineSeat === 'full') {
      const coords = positionToCoords(pos);
      createLockedAnimation(coords.x, coords.y, 'FULL');
      return;
    }
    if (gameMode === 'online' && (onlineSeat !== PLAYERS.WHITE && onlineSeat !== PLAYERS.BLACK)) {
      const coords = positionToCoords(pos);
      createLockedAnimation(coords.x, coords.y, 'CONNECT');
      return;
    }
    if (gameMode === 'online' && onlineSeat !== gameState.currentPlayer) {
      const coords = positionToCoords(pos);
      createLockedAnimation(coords.x, coords.y, 'WAIT');
      return;
    }

    // Locked feedback for the current player
    const key = posToKey(pos);
    const lockedForCurrent =
      (gameState.currentPlayer === PLAYERS.WHITE && gameState.lockedSpaces.white?.has(key)) ||
      (gameState.currentPlayer === PLAYERS.BLACK && gameState.lockedSpaces.black?.has(key));
    if (lockedForCurrent) {
      const coords = positionToCoords(pos);
      createLockedAnimation(coords.x, coords.y);
      return;
    }

    let isValid = false;
    if (gameState.initialSetup) {
      isValid = true; // Any empty space in initial setup
    } else {
      const validMoves = getValidMoves(gameState.currentPlayer);
      isValid = validMoves.some(move => move.pos[0] === pos[0] && move.pos[1] === pos[1] && move.type === 'place');
    }

    if (!isValid) return;

    setIsAnimating(true);
    const result = placeStone(gameState.currentPlayer, pos);

    if (result.success) {
      setTimeout(() => {
        processTurn();
        setIsAnimating(false);
      }, 300);
    } else {
      setIsAnimating(false);
    }
  };

  const handleStoneClick = (pos) => {
    if (gameState.gameOver || isAnimating) return;
    if (gameMode === 'pve' && gameState.currentPlayer === PLAYERS.BLACK) return;
    if (gameMode === 'online' && onlineSeat === 'full') {
      const coords = positionToCoords(pos);
      createLockedAnimation(coords.x, coords.y, 'FULL');
      return;
    }
    if (gameMode === 'online' && (onlineSeat !== PLAYERS.WHITE && onlineSeat !== PLAYERS.BLACK)) {
      const coords = positionToCoords(pos);
      createLockedAnimation(coords.x, coords.y, 'CONNECT');
      return;
    }
    if (gameMode === 'online' && onlineSeat !== gameState.currentPlayer) {
      const coords = positionToCoords(pos);
      createLockedAnimation(coords.x, coords.y, 'WAIT');
      return;
    }

    const key = posToKey(pos);
    const stone = gameState.board[key];

    if (!stone || stone.player === gameState.currentPlayer) return;

    const chargedStones = getChargedStones(gameState.board, gameState.currentPlayer);
    if (chargedStones.length < GAME_RULES.CHARGED_STONES_FOR_CAPTURE) return;

    // Check adjacency
    const adjacentPositions = getAdjacentPositions(pos);
    let isAdjacent = false;
    for (const adjPos of adjacentPositions) {
      const adjKey = posToKey(adjPos);
      if (gameState.board[adjKey]?.player === gameState.currentPlayer) {
        isAdjacent = true;
        break;
      }
    }

    if (!isAdjacent) return;

    setIsAnimating(true);
    const success = captureStone(gameState.currentPlayer, pos);

    if (success) {
      // Create capture animation
      const coords = positionToCoords(pos);
      createCaptureAnimation(coords.x, coords.y);

      setTimeout(() => {
        processTurn();
        setIsAnimating(false);
      }, 800);
    } else {
      setIsAnimating(false);
    }
  };

  // Attach one pointer handler for the whole SVG (instead of per-node listeners).
  // This reduces listener churn and memory pressure on mobile.
  useEffect(() => {
    nodeClickRef.current = handleNodeClick;
    stoneClickRef.current = handleStoneClick;
  });

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;

    const onPointerDown = (e) => {
      // Only react to primary pointer
      if (e.isPrimary === false) return;
      const target = e.target;
      if (!(target instanceof Element)) return;

      let el = target;
      while (el && el !== svg) {
        const posAttr = el.getAttribute?.('data-pos');
        if (posAttr) {
          const pos = parsePosAttr(posAttr);
          if (!pos) return;
          // Prevent iOS tap delay / accidental scroll.
          if (typeof e.preventDefault === 'function') e.preventDefault();

          if (el.classList.contains('stone')) {
            stoneClickRef.current?.(pos);
          } else if (el.classList.contains('node')) {
            nodeClickRef.current?.(pos);
          }
          return;
        }
        el = el.parentNode;
      }
    };

    svg.addEventListener('pointerdown', onPointerDown, { passive: false });
    return () => {
      try {
        svg.removeEventListener('pointerdown', onPointerDown);
      } catch {
        // ignore
      }
    };
  }, []); // attach once

  // Render board
  useEffect(() => {
    if (!svgRef.current) return;

    const svg = svgRef.current;
    
    // IMPORTANT (mobile flicker fix):
    // Do NOT clear the entire SVG and do NOT detach/reattach <defs> or the board base.
    // Mobile Safari will flicker <image> content when those nodes are removed or moved.

    // Define gradients and filters (create once, then reuse)
    let defs = defsRef.current;
    const isNewDefs = !defs;
    if (isNewDefs) {
      defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');

    // Board background gradient (more contrast + depth)
    const boardGradient = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    boardGradient.setAttribute('id', 'boardGradient');
    boardGradient.setAttribute('cx', '35%');
    boardGradient.setAttribute('cy', '30%');
    boardGradient.setAttribute('r', '70%');
    const stop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop1.setAttribute('offset', '0%');
    stop1.setAttribute('stop-color', '#243055');
    stop1.setAttribute('stop-opacity', '1');
    const stop1b = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop1b.setAttribute('offset', '45%');
    stop1b.setAttribute('stop-color', THEME.BG_LIGHT);
    stop1b.setAttribute('stop-opacity', '1');
    const stop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop2.setAttribute('offset', '100%');
    stop2.setAttribute('stop-color', '#020617');
    stop2.setAttribute('stop-opacity', '1');
    boardGradient.appendChild(stop1);
    boardGradient.appendChild(stop1b);
    boardGradient.appendChild(stop2);
    defs.appendChild(boardGradient);

    // Rim gradient (metal-ish edge)
    const rimGradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
    rimGradient.setAttribute('id', 'rimGradient');
    rimGradient.setAttribute('x1', '0%');
    rimGradient.setAttribute('y1', '0%');
    rimGradient.setAttribute('x2', '100%');
    rimGradient.setAttribute('y2', '100%');
    const rimStop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    rimStop1.setAttribute('offset', '0%');
    rimStop1.setAttribute('stop-color', 'rgba(255,255,255,0.18)');
    const rimStop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    rimStop2.setAttribute('offset', '55%');
    rimStop2.setAttribute('stop-color', 'rgba(255,255,255,0.04)');
    const rimStop3 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    rimStop3.setAttribute('offset', '100%');
    rimStop3.setAttribute('stop-color', 'rgba(0,0,0,0.45)');
    rimGradient.appendChild(rimStop1);
    rimGradient.appendChild(rimStop2);
    rimGradient.appendChild(rimStop3);
    defs.appendChild(rimGradient);

    // Vignette overlay (darkens edges for depth)
    const vignetteGradient = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    vignetteGradient.setAttribute('id', 'vignetteGradient');
    vignetteGradient.setAttribute('cx', '50%');
    vignetteGradient.setAttribute('cy', '50%');
    vignetteGradient.setAttribute('r', '60%');
    const vig1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    vig1.setAttribute('offset', '40%');
    vig1.setAttribute('stop-color', 'rgba(0,0,0,0)');
    const vig2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    vig2.setAttribute('offset', '100%');
    vig2.setAttribute('stop-color', 'rgba(0,0,0,0.45)');
    vignetteGradient.appendChild(vig1);
    vignetteGradient.appendChild(vig2);
    defs.appendChild(vignetteGradient);

    // ClipPath for board face. We render the moon as a single <image> clipped to this circle.
    // This avoids <pattern>/<image> flicker on mobile Safari during dynamic re-renders.
    const boardFaceClip = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
    boardFaceClip.setAttribute('id', 'boardFaceClip');
    const boardFaceCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    boardFaceCircle.setAttribute('cx', BOARD_CONFIG.CENTER_X);
    boardFaceCircle.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
    boardFaceCircle.setAttribute('r', '294');
    boardFaceClip.appendChild(boardFaceCircle);
    defs.appendChild(boardFaceClip);

    // PERF: Avoid feTurbulence-based grain. Mobile browsers often recompute it during animations,
    // which destroys FPS. We use a tiny static grain tile image overlay instead (see boardBase).

    // Stronger board shadow (to lift board off background)
    const boardShadowFilter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    boardShadowFilter.setAttribute('id', 'boardShadow');
    boardShadowFilter.setAttribute('x', '-50%');
    boardShadowFilter.setAttribute('y', '-50%');
    boardShadowFilter.setAttribute('width', '200%');
    boardShadowFilter.setAttribute('height', '200%');
    const feDropShadow = document.createElementNS('http://www.w3.org/2000/svg', 'feDropShadow');
    feDropShadow.setAttribute('dx', '0');
    feDropShadow.setAttribute('dy', '18');
    feDropShadow.setAttribute('stdDeviation', '14');
    feDropShadow.setAttribute('flood-color', 'rgba(0,0,0,0.75)');
    boardShadowFilter.appendChild(feDropShadow);
    defs.appendChild(boardShadowFilter);

    // Beveled/engraved line filter (gives strokes physical depth)
    const lineBevelFilter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    lineBevelFilter.setAttribute('id', 'lineBevel');
    lineBevelFilter.setAttribute('x', '-50%');
    lineBevelFilter.setAttribute('y', '-50%');
    lineBevelFilter.setAttribute('width', '200%');
    lineBevelFilter.setAttribute('height', '200%');
    const bevelHighlight = document.createElementNS('http://www.w3.org/2000/svg', 'feDropShadow');
    bevelHighlight.setAttribute('dx', '-1');
    bevelHighlight.setAttribute('dy', '-1');
    bevelHighlight.setAttribute('stdDeviation', '0.6');
    bevelHighlight.setAttribute('flood-color', 'rgba(255,255,255,0.28)');
    const bevelShadow = document.createElementNS('http://www.w3.org/2000/svg', 'feDropShadow');
    bevelShadow.setAttribute('dx', '1');
    bevelShadow.setAttribute('dy', '1');
    bevelShadow.setAttribute('stdDeviation', '0.9');
    bevelShadow.setAttribute('flood-color', 'rgba(0,0,0,0.55)');
    lineBevelFilter.appendChild(bevelHighlight);
    lineBevelFilter.appendChild(bevelShadow);
    defs.appendChild(lineBevelFilter);

    // Ring gradient
    const ringGradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
    ringGradient.setAttribute('id', 'ringGradient');
    ringGradient.setAttribute('x1', '0%');
    ringGradient.setAttribute('y1', '0%');
    ringGradient.setAttribute('x2', '100%');
    ringGradient.setAttribute('y2', '100%');
    const ringStop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    ringStop1.setAttribute('offset', '0%');
    ringStop1.setAttribute('stop-color', THEME.RING_Start);
    ringStop1.setAttribute('stop-opacity', '0.6');
    const ringStop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    ringStop2.setAttribute('offset', '100%');
    ringStop2.setAttribute('stop-color', THEME.RING_End);
    ringStop2.setAttribute('stop-opacity', '0.3');
    ringGradient.appendChild(ringStop1);
    ringGradient.appendChild(ringStop2);
    defs.appendChild(ringGradient);

    // Lunar phase gradient
    const lunarGradient = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    lunarGradient.setAttribute('id', 'lunarGradient');
    lunarGradient.setAttribute('cx', '50%');
    lunarGradient.setAttribute('cy', '50%');
    lunarGradient.setAttribute('r', '60%');
    const lunarStop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    lunarStop1.setAttribute('offset', '0%');
    lunarStop1.setAttribute('stop-color', THEME.ACCENT);
    lunarStop1.setAttribute('stop-opacity', '0.2');
    const lunarStop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    lunarStop2.setAttribute('offset', '100%');
    lunarStop2.setAttribute('stop-color', THEME.ACCENT);
    lunarStop2.setAttribute('stop-opacity', '0');
    lunarGradient.appendChild(lunarStop1);
    lunarGradient.appendChild(lunarStop2);
    defs.appendChild(lunarGradient);

    // Lunar "glass" filter (PERF): keep a cheap glow/shadow.
    // Mobile browsers struggle with refraction/specular lighting stacks during animation,
    // so we intentionally avoid feTurbulence/feDisplacementMap/feSpecularLighting here.
    const lunarGlass = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    lunarGlass.setAttribute('id', 'lunarGlass');
    lunarGlass.setAttribute('x', '-15%');
    lunarGlass.setAttribute('y', '-15%');
    lunarGlass.setAttribute('width', '130%');
    lunarGlass.setAttribute('height', '130%');
    lunarGlass.setAttribute('color-interpolation-filters', 'sRGB');

    // Outer soft shadow (depth)
    const shadow = document.createElementNS('http://www.w3.org/2000/svg', 'feDropShadow');
    shadow.setAttribute('dx', '0');
    shadow.setAttribute('dy', '3');
    shadow.setAttribute('stdDeviation', '4');
    shadow.setAttribute('flood-color', 'rgba(0,0,0,0.38)');
    shadow.setAttribute('result', 'shadow');
    lunarGlass.appendChild(shadow);

    // Subtle cool glow (glass edge)
    const glow = document.createElementNS('http://www.w3.org/2000/svg', 'feDropShadow');
    glow.setAttribute('dx', '0');
    glow.setAttribute('dy', '0');
    glow.setAttribute('stdDeviation', '3');
    glow.setAttribute('flood-color', 'rgba(170, 210, 255, 0.24)');
    glow.setAttribute('result', 'glow');
    lunarGlass.appendChild(glow);

    // Merge: shadow + glow + original
    const merge = document.createElementNS('http://www.w3.org/2000/svg', 'feMerge');
    const m1 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    m1.setAttribute('in', 'shadow');
    const m2 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    m2.setAttribute('in', 'glow');
    const m3 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    m3.setAttribute('in', 'SourceGraphic');
    merge.appendChild(m1);
    merge.appendChild(m2);
    merge.appendChild(m3);
    lunarGlass.appendChild(merge);

    defs.appendChild(lunarGlass);

    // White stone gradient
    const whiteStoneGradient = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    whiteStoneGradient.setAttribute('id', 'whiteStoneGradient');
    whiteStoneGradient.setAttribute('cx', '30%');
    whiteStoneGradient.setAttribute('cy', '30%');
    whiteStoneGradient.setAttribute('r', '70%');
    const whiteStop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    whiteStop1.setAttribute('offset', '0%');
    whiteStop1.setAttribute('stop-color', THEME.WHITE_STONE_Start);
    const whiteStop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    whiteStop2.setAttribute('offset', '100%');
    whiteStop2.setAttribute('stop-color', THEME.WHITE_STONE_End);
    whiteStoneGradient.appendChild(whiteStop1);
    whiteStoneGradient.appendChild(whiteStop2);
    defs.appendChild(whiteStoneGradient);

    // Black stone gradient
    const blackStoneGradient = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    blackStoneGradient.setAttribute('id', 'blackStoneGradient');
    blackStoneGradient.setAttribute('cx', '30%');
    blackStoneGradient.setAttribute('cy', '30%');
    blackStoneGradient.setAttribute('r', '70%');
    const blackStop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    blackStop1.setAttribute('offset', '0%');
    blackStop1.setAttribute('stop-color', THEME.BLACK_STONE_Start);
    const blackStop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    blackStop2.setAttribute('offset', '100%');
    blackStop2.setAttribute('stop-color', THEME.BLACK_STONE_End);
    blackStoneGradient.appendChild(blackStop1);
    blackStoneGradient.appendChild(blackStop2);
    defs.appendChild(blackStoneGradient);

    // PERF: Avoid feTurbulence-based stone textures. Replace with cheap repeating patterns.
    const stoneSpeckleWhite = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
    stoneSpeckleWhite.setAttribute('id', 'stoneSpeckleWhite');
    stoneSpeckleWhite.setAttribute('patternUnits', 'userSpaceOnUse');
    stoneSpeckleWhite.setAttribute('width', '18');
    stoneSpeckleWhite.setAttribute('height', '18');
    // a few dark specks
    [
      ['3', '4', '0.7'],
      ['11', '6', '0.6'],
      ['7', '12', '0.8'],
      ['15', '14', '0.6'],
      ['5', '16', '0.55'],
    ].forEach(([cx, cy, r]) => {
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', cx);
      dot.setAttribute('cy', cy);
      dot.setAttribute('r', r);
      dot.setAttribute('fill', 'rgba(0,0,0,0.10)');
      stoneSpeckleWhite.appendChild(dot);
    });
    defs.appendChild(stoneSpeckleWhite);

    const stoneSpeckleBlack = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
    stoneSpeckleBlack.setAttribute('id', 'stoneSpeckleBlack');
    stoneSpeckleBlack.setAttribute('patternUnits', 'userSpaceOnUse');
    stoneSpeckleBlack.setAttribute('width', '24');
    stoneSpeckleBlack.setAttribute('height', '24');
    // a few soft light blobs (marbling hint)
    [
      ['6', '7', '3.2', '2.2'],
      ['16', '12', '4.6', '3.2'],
      ['10', '19', '3.8', '2.6'],
    ].forEach(([cx, cy, rx, ry]) => {
      const blob = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      blob.setAttribute('cx', cx);
      blob.setAttribute('cy', cy);
      blob.setAttribute('rx', rx);
      blob.setAttribute('ry', ry);
      blob.setAttribute('fill', 'rgba(255,255,255,0.07)');
      stoneSpeckleBlack.appendChild(blob);
    });
    defs.appendChild(stoneSpeckleBlack);

    // Drop shadow filter
    const dropShadow = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    dropShadow.setAttribute('id', 'dropShadow');
    dropShadow.setAttribute('x', '-50%');
    dropShadow.setAttribute('y', '-50%');
    dropShadow.setAttribute('width', '200%');
    dropShadow.setAttribute('height', '200%');
    const feGaussianBlur = document.createElementNS('http://www.w3.org/2000/svg', 'feGaussianBlur');
    feGaussianBlur.setAttribute('in', 'SourceAlpha');
    feGaussianBlur.setAttribute('stdDeviation', '2');
    const feOffset = document.createElementNS('http://www.w3.org/2000/svg', 'feOffset');
    feOffset.setAttribute('dx', '0');
    feOffset.setAttribute('dy', '2');
    const feComponentTransfer = document.createElementNS('http://www.w3.org/2000/svg', 'feComponentTransfer');
    const feFuncA = document.createElementNS('http://www.w3.org/2000/svg', 'feFuncA');
    feFuncA.setAttribute('type', 'linear');
    feFuncA.setAttribute('slope', '0.5');
    const feMerge = document.createElementNS('http://www.w3.org/2000/svg', 'feMerge');
    const feMergeNode1 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    const feMergeNode2 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    feMergeNode2.setAttribute('in', 'SourceGraphic');
    feComponentTransfer.appendChild(feFuncA);
    feMerge.appendChild(feMergeNode1);
    feMerge.appendChild(feMergeNode2);
    dropShadow.appendChild(feGaussianBlur);
    dropShadow.appendChild(feOffset);
    dropShadow.appendChild(feComponentTransfer);
    dropShadow.appendChild(feMerge);
    defs.appendChild(dropShadow);

    // Arrowhead marker
    const arrowMarker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    arrowMarker.setAttribute('id', 'arrowhead');
    arrowMarker.setAttribute('markerWidth', '10');
    arrowMarker.setAttribute('markerHeight', '10');
    arrowMarker.setAttribute('refX', '5');
    arrowMarker.setAttribute('refY', '5');
    arrowMarker.setAttribute('orient', 'auto');
    arrowMarker.setAttribute('markerUnits', 'strokeWidth');
    const arrowPolygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    arrowPolygon.setAttribute('points', '0,0 10,5 0,10');
    arrowPolygon.setAttribute('fill', THEME.HIGHLIGHT);
    arrowMarker.appendChild(arrowPolygon);
    defs.appendChild(arrowMarker);

    // Slot gradient (inset hole look for empty nodes)
    const slotGradient = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    slotGradient.setAttribute('id', 'slotGradient');
    slotGradient.setAttribute('cx', '35%');
    slotGradient.setAttribute('cy', '30%');
    slotGradient.setAttribute('r', '75%');
    const slotStop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    slotStop1.setAttribute('offset', '0%');
    slotStop1.setAttribute('stop-color', 'rgba(0, 0, 0, 0.85)');
    const slotStop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    slotStop2.setAttribute('offset', '55%');
    slotStop2.setAttribute('stop-color', 'rgba(0, 0, 0, 0.65)');
    const slotStop3 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    slotStop3.setAttribute('offset', '100%');
    slotStop3.setAttribute('stop-color', 'rgba(255, 255, 255, 0.12)');
    slotGradient.appendChild(slotStop1);
    slotGradient.appendChild(slotStop2);
    slotGradient.appendChild(slotStop3);
    defs.appendChild(slotGradient);

    // Subtle hatch pattern (used for "locked" seals)
    const hatchPattern = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
    hatchPattern.setAttribute('id', 'lockHatch');
    hatchPattern.setAttribute('patternUnits', 'userSpaceOnUse');
    hatchPattern.setAttribute('width', '8');
    hatchPattern.setAttribute('height', '8');
    hatchPattern.setAttribute('patternTransform', 'rotate(25)');
    const hatchLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    hatchLine.setAttribute('x1', '0');
    hatchLine.setAttribute('y1', '0');
    hatchLine.setAttribute('x2', '0');
    hatchLine.setAttribute('y2', '8');
    hatchLine.setAttribute('stroke', 'rgba(255,255,255,0.10)');
    hatchLine.setAttribute('stroke-width', '2');
    hatchPattern.appendChild(hatchLine);
    defs.appendChild(hatchPattern);

    // Mask to "cut out" grid lines under node holes (so slots clip the grid)
    const gridCutoutMask = document.createElementNS('http://www.w3.org/2000/svg', 'mask');
    gridCutoutMask.setAttribute('id', 'gridCutoutMask');
    const maskRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    maskRect.setAttribute('x', '0');
    maskRect.setAttribute('y', '0');
    maskRect.setAttribute('width', String(BOARD_CONFIG.VIEWBOX_SIZE));
    maskRect.setAttribute('height', String(BOARD_CONFIG.VIEWBOX_SIZE));
    maskRect.setAttribute('fill', 'white');
    gridCutoutMask.appendChild(maskRect);

    // Cutouts for all node positions (occupied or empty) so grid lines never run through holes
    getAllPositions().forEach((pos) => {
      const c = positionToCoords(pos);
      const cutout = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      cutout.setAttribute('cx', c.x);
      cutout.setAttribute('cy', c.y);
      cutout.setAttribute('r', fmt(SLOT_CUTOUT_R));
      cutout.setAttribute('fill', 'black');
      gridCutoutMask.appendChild(cutout);
    });
    defs.appendChild(gridCutoutMask);
    }

    defsRef.current = defs;
    // Keep <defs> mounted to avoid mobile flicker. Only attach if missing.
    if (defs.parentNode !== svg) {
      svg.insertBefore(defs, svg.firstChild || null);
    }

    // Board base (create once so the moon texture doesn't flicker during re-renders)
    let boardBase = boardBaseRef.current;
    if (!boardBase) {
      boardBase = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      boardBase.setAttribute('data-layer', 'board-base');

      // Big shadow plate behind board (contrast vs app background)
      const boardShadow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      boardShadow.setAttribute('cx', BOARD_CONFIG.CENTER_X);
      boardShadow.setAttribute('cy', BOARD_CONFIG.CENTER_Y + 6);
      boardShadow.setAttribute('r', '305');
      boardShadow.setAttribute('fill', 'rgba(0,0,0,0.35)');
      boardShadow.style.filter = 'url(#boardShadow)';
      boardBase.appendChild(boardShadow);

      // Outer glow circle (accent halo)
    const outerGlow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    outerGlow.setAttribute('cx', BOARD_CONFIG.CENTER_X);
    outerGlow.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      outerGlow.setAttribute('r', '305');
    outerGlow.setAttribute('fill', 'none');
    outerGlow.setAttribute('stroke', THEME.ACCENT);
    outerGlow.setAttribute('stroke-width', '2');
      outerGlow.setAttribute('opacity', '0.12');
    outerGlow.style.filter = 'blur(10px)';
      boardBase.appendChild(outerGlow);

      // Board rim/base (gives the board a physical edge)
      const rimBase = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      rimBase.setAttribute('cx', BOARD_CONFIG.CENTER_X);
      rimBase.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      rimBase.setAttribute('r', '302');
      rimBase.setAttribute('fill', 'rgba(10, 12, 24, 0.95)');
      rimBase.setAttribute('stroke', 'url(#rimGradient)');
      rimBase.setAttribute('stroke-width', '6');
      rimBase.style.filter = 'drop-shadow(0 18px 28px rgba(0,0,0,0.55))';
      boardBase.appendChild(rimBase);

      // Main board face (moon)
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bg.setAttribute('id', 'boardMoon');
    bg.setAttribute('cx', BOARD_CONFIG.CENTER_X);
    bg.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      bg.setAttribute('r', '294');
      // Base fill as a fallback under the moon image.
    bg.setAttribute('fill', 'url(#boardGradient)');
      bg.setAttribute('stroke', 'rgba(255, 255, 255, 0.06)');
    bg.setAttribute('stroke-width', '1');
      boardBase.appendChild(bg);

      // Moon image (single node, clipped, created once). This is the key to eliminating mobile flicker.
      const moonImage = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      if (!moonSrcRef.current) {
        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        moonSrcRef.current = dpr >= 1.75 ? '/textures/moon_big.webp' : '/textures/moon_small.webp';
      }
      moonImage.setAttribute('x', '0');
      moonImage.setAttribute('y', '0');
      moonImage.setAttribute('width', String(BOARD_CONFIG.VIEWBOX_SIZE));
      moonImage.setAttribute('height', String(BOARD_CONFIG.VIEWBOX_SIZE));
      moonImage.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      // ~15% dimmer than before
      moonImage.setAttribute('opacity', '0.64');
      moonImage.setAttribute('clip-path', 'url(#boardFaceClip)');
      // Set both href and xlink:href for broader SVG compatibility (Safari)
      moonImage.setAttribute('href', moonSrcRef.current);
      moonImage.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', moonSrcRef.current);
      boardBase.appendChild(moonImage);

      // Lighting overlay (keeps the "real board" shading on top of the moon)
      const lightingOverlay = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      lightingOverlay.setAttribute('cx', BOARD_CONFIG.CENTER_X);
      lightingOverlay.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      lightingOverlay.setAttribute('r', '294');
      lightingOverlay.setAttribute('fill', 'url(#boardGradient)');
      lightingOverlay.setAttribute('opacity', '0.35');
      lightingOverlay.style.mixBlendMode = 'soft-light';
      lightingOverlay.style.pointerEvents = 'none';
      boardBase.appendChild(lightingOverlay);

      // Grain overlay (static image tile; avoids expensive feTurbulence during animation on mobile)
      const grainImg = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      grainImg.setAttribute('x', '0');
      grainImg.setAttribute('y', '0');
      grainImg.setAttribute('width', String(BOARD_CONFIG.VIEWBOX_SIZE));
      grainImg.setAttribute('height', String(BOARD_CONFIG.VIEWBOX_SIZE));
      grainImg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      grainImg.setAttribute('opacity', '0.22');
      grainImg.setAttribute('clip-path', 'url(#boardFaceClip)');
      grainImg.style.pointerEvents = 'none';
      grainImg.style.mixBlendMode = 'overlay';
      grainImg.setAttribute('href', '/textures/grain_tile.svg');
      grainImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '/textures/grain_tile.svg');
      boardBase.appendChild(grainImg);

      // Inner bevel highlight (top-left shine)
      const bevel = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bevel.setAttribute('cx', BOARD_CONFIG.CENTER_X);
      bevel.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      bevel.setAttribute('r', '294');
      bevel.setAttribute('fill', 'none');
      bevel.setAttribute('stroke', 'rgba(255,255,255,0.10)');
      bevel.setAttribute('stroke-width', '2');
      bevel.setAttribute('opacity', '0.6');
      bevel.style.filter = 'drop-shadow(-6px -8px 18px rgba(255,255,255,0.08))';
      boardBase.appendChild(bevel);

      // Vignette overlay (deepens edges)
      const vignette = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      vignette.setAttribute('cx', BOARD_CONFIG.CENTER_X);
      vignette.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      vignette.setAttribute('r', '294');
      vignette.setAttribute('fill', 'url(#vignetteGradient)');
      vignette.setAttribute('opacity', '0.9');
      vignette.style.pointerEvents = 'none';
      boardBase.appendChild(vignette);

    // Inner shadow ring
    const innerShadow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    innerShadow.setAttribute('cx', BOARD_CONFIG.CENTER_X);
    innerShadow.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
    innerShadow.setAttribute('r', '295');
    innerShadow.setAttribute('fill', 'none');
    innerShadow.setAttribute('stroke', 'rgba(0, 0, 0, 0.4)');
    innerShadow.setAttribute('stroke-width', '2');
    innerShadow.setAttribute('opacity', '0.6');
      boardBase.appendChild(innerShadow);

      boardBaseRef.current = boardBase;
    }
    // Keep board base mounted to avoid mobile flicker. Only attach if missing.
    if (boardBase.parentNode !== svg) {
      svg.appendChild(boardBase);
    }

    // Ensure a persistent static layer (grid + slot geometry) so we don't recreate it every move.
    // This reduces DOM churn and helps mobile FPS.
    let staticLayer = staticLayerRef.current;
    if (!staticLayer) {
      staticLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      staticLayer.setAttribute('data-layer', 'static');
      staticLayerRef.current = staticLayer;
    }
    if (staticLayer.parentNode !== svg) {
      svg.appendChild(staticLayer);
    }

    // Under-slots layer: sits above the grid lines but below the slot circles.
    // Used to render the lunar "caustic" line so it reads on top of the engraved stroke,
    // while still letting slots/stones sit above it.
    let underSlotsLayer = underSlotsLayerRef.current;
    if (!underSlotsLayer) {
      underSlotsLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      underSlotsLayer.setAttribute('data-layer', 'under-slots');
      underSlotsLayerRef.current = underSlotsLayer;
    }
    // Keep inside staticLayer (grid + under-slots + slots), not as a sibling layer.
    if (underSlotsLayer.parentNode !== staticLayer) {
      staticLayer.appendChild(underSlotsLayer);
    }

    // Caustic group: contains the glowing line(s) and is rotated with the lunar wedge.
    // Keeping it as a stable node avoids flicker and ensures we can animate it.
    let lunarCausticGroup = lunarCausticGroupRef.current;
    if (!lunarCausticGroup) {
      lunarCausticGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      lunarCausticGroup.setAttribute('data-layer', 'lunar-caustic');
      lunarCausticGroupRef.current = lunarCausticGroup;
      underSlotsLayer.appendChild(lunarCausticGroup);
    } else if (lunarCausticGroup.parentNode !== underSlotsLayer) {
      underSlotsLayer.appendChild(lunarCausticGroup);
    }

    // Ensure a persistent dynamic layer (stones + connections + overlays) so we can update in-place.
    let dynamicLayer = dynamicLayerRef.current;
    if (!dynamicLayer) {
      dynamicLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      dynamicLayer.setAttribute('data-layer', 'dynamic');
      dynamicLayerRef.current = dynamicLayer;
    }
    // Keep correct z-order: base -> static -> dynamic
    if (dynamicLayer.parentNode !== svg) {
      svg.appendChild(dynamicLayer);
    }

    // Sub-layers (stable ordering reduces DOM churn)
    let connectionLayer = connectionLayerRef.current;
    if (!connectionLayer) {
      connectionLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      connectionLayer.setAttribute('data-layer', 'connections');
      connectionLayerRef.current = connectionLayer;
      dynamicLayer.appendChild(connectionLayer);
    } else if (connectionLayer.parentNode !== dynamicLayer) {
      dynamicLayer.appendChild(connectionLayer);
    }

    let stoneLayer = stoneLayerRef.current;
    if (!stoneLayer) {
      stoneLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      stoneLayer.setAttribute('data-layer', 'stones');
      stoneLayerRef.current = stoneLayer;
      dynamicLayer.appendChild(stoneLayer);
    } else if (stoneLayer.parentNode !== dynamicLayer) {
      dynamicLayer.appendChild(stoneLayer);
    }

    let highlightLayer = highlightLayerRef.current;
    if (!highlightLayer) {
      highlightLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      highlightLayer.setAttribute('data-layer', 'highlight');
      highlightLayerRef.current = highlightLayer;
      dynamicLayer.appendChild(highlightLayer);
    } else if (highlightLayer.parentNode !== dynamicLayer) {
      dynamicLayer.appendChild(highlightLayer);
    }

    let hudLayer = hudLayerRef.current;
    if (!hudLayer) {
      hudLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      hudLayer.setAttribute('data-layer', 'hud');
      hudLayerRef.current = hudLayer;
      dynamicLayer.appendChild(hudLayer);
    } else if (hudLayer.parentNode !== dynamicLayer) {
      dynamicLayer.appendChild(hudLayer);
    }

    // Clear only the cheap, small overlay layers each render. (Stones/slots are updated in-place.)
    while (connectionLayer.firstChild) connectionLayer.removeChild(connectionLayer.firstChild);
    while (highlightLayer.firstChild) highlightLayer.removeChild(highlightLayer.firstChild);
    while (hudLayer.firstChild) hudLayer.removeChild(hudLayer.firstChild);
    while (lunarCausticGroup.firstChild) lunarCausticGroup.removeChild(lunarCausticGroup.firstChild);

    // Grid group (rings + sector lines) is static; only build once.
    let gridGroup = gridGroupRef.current;
    const isNewGrid = !gridGroup;
    if (isNewGrid) {
      gridGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      gridGroup.setAttribute('mask', 'url(#gridCutoutMask)');
      gridGroupRef.current = gridGroup;
      staticLayer.appendChild(gridGroup);
    }

    const outerRingRadius = BOARD_CONFIG.RINGS[BOARD_CONFIG.RINGS.length - 1]?.radius ?? 290;
    // Board face radius (matches the clipPath + boardMoon circle). Lunar overlay should extend to this edge.
    const boardFaceRadius = 294;

    // Coordinate label group (kept on top of board features for legibility)
    const coordGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    coordGroup.setAttribute('class', 'coordinate-label-group');
    coordGroup.style.pointerEvents = 'none';

    // Draw rings with physical styling (engraved/beveled)
    BOARD_CONFIG.RINGS.forEach((ring, index) => {
      if (isNewGrid) {
        // Base groove (dark, thick)
        const groove = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        groove.setAttribute('cx', BOARD_CONFIG.CENTER_X);
        groove.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
        groove.setAttribute('r', ring.radius);
        groove.setAttribute('fill', 'none');
        // Slightly bluer groove so the "top" spoke doesn't read as pure black on mobile.
        groove.setAttribute('stroke', 'rgba(18, 26, 58, 0.92)');
        groove.setAttribute('stroke-width', '5.5');
        groove.style.filter = 'drop-shadow(0 2px 2px rgba(0,0,0,0.65))';
        gridGroup.appendChild(groove);

        // Bevel mid stroke (solid, fully opaque)
        const bevel = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        bevel.setAttribute('cx', BOARD_CONFIG.CENTER_X);
        bevel.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
        bevel.setAttribute('r', ring.radius);
        bevel.setAttribute('fill', 'none');
        bevel.setAttribute('stroke', 'rgb(90, 110, 150)');
        bevel.setAttribute('stroke-width', '3.2');
        bevel.style.filter = 'url(#lineBevel)';
        gridGroup.appendChild(bevel);

        // Thin sheen (crisp highlight)
        const sheen = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        sheen.setAttribute('cx', BOARD_CONFIG.CENTER_X);
        sheen.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
        sheen.setAttribute('r', ring.radius);
        sheen.setAttribute('fill', 'none');
        sheen.setAttribute('stroke', 'rgba(255,255,255,0.28)');
        sheen.setAttribute('stroke-width', '1');
        sheen.style.filter = 'drop-shadow(-1px -1px 2px rgba(255,255,255,0.12))';
        gridGroup.appendChild(sheen);
      }

      // Ring coordinate label (R1, R2, R3) - show if toggle is on OR if hovering over coordinate
      if (showCoordinates || highlightedPos) {
        // Place labels between holes (mid-sector) so they don't sit on top of slots.
        const ringLabelAngleDeg = 30; // midpoint between 0° and 60°
        const ringLabelRad = (ringLabelAngleDeg - 90) * (Math.PI / 180);
        const ringLabelR = ring.radius + 26;
        const labelX = BOARD_CONFIG.CENTER_X + ringLabelR * Math.cos(ringLabelRad);
        const labelY = BOARD_CONFIG.CENTER_Y + ringLabelR * Math.sin(ringLabelRad);
        const ringLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        ringLabel.setAttribute('x', labelX);
        ringLabel.setAttribute('y', labelY);
        ringLabel.setAttribute('text-anchor', 'middle');
        ringLabel.setAttribute('dominant-baseline', 'central');
        ringLabel.setAttribute('class', 'coordinate-label');
        ringLabel.setAttribute('fill', 'rgba(52, 211, 153, 0.95)');
        ringLabel.setAttribute('stroke', 'rgba(0,0,0,0.9)');
        ringLabel.setAttribute('stroke-width', '3');
        ringLabel.setAttribute('paint-order', 'stroke');
        ringLabel.setAttribute('font-size', '18');
        ringLabel.setAttribute('font-weight', '900');
        ringLabel.setAttribute('font-family', 'var(--font-family)');
        ringLabel.style.filter = 'drop-shadow(0 2px 6px rgba(0,0,0,0.85)) drop-shadow(0 0 8px rgba(52, 211, 153, 0.35))';
        ringLabel.textContent = `R${index + 1}`;
        coordGroup.appendChild(ringLabel);
      }
    });

    // Draw sectors with physical styling (engraved/beveled spokes)
    BOARD_CONFIG.SECTOR_ANGLES.forEach((angle, sectorIndex) => {
      const angleRad = (angle - 90) * (Math.PI / 180);
      const x2 = BOARD_CONFIG.CENTER_X + outerRingRadius * Math.cos(angleRad);
      const y2 = BOARD_CONFIG.CENTER_Y + outerRingRadius * Math.sin(angleRad);

      if (isNewGrid) {
        // Base groove (dark, thick)
        const grooveLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        grooveLine.setAttribute('x1', BOARD_CONFIG.CENTER_X);
        grooveLine.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
        grooveLine.setAttribute('x2', x2);
        grooveLine.setAttribute('y2', y2);
        // Groove under-stroke (PERF/visual): keep it blue-toned and a bit softer so the vertical spoke
        // reads the same as other spokes (some mobile GPUs anti-alias axis-aligned strokes darker).
        grooveLine.setAttribute('stroke', 'rgba(34, 52, 92, 0.78)');
        grooveLine.setAttribute('stroke-width', '5.2');
        grooveLine.setAttribute('stroke-linecap', 'round');
        grooveLine.style.filter = 'drop-shadow(0 1px 1px rgba(0,0,0,0.45))';
        gridGroup.appendChild(grooveLine);

        // Bevel mid stroke (solid, fully opaque)
        const bevelLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        bevelLine.setAttribute('x1', BOARD_CONFIG.CENTER_X);
        bevelLine.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
        bevelLine.setAttribute('x2', x2);
        bevelLine.setAttribute('y2', y2);
        bevelLine.setAttribute('stroke', 'rgb(90, 110, 150)');
        bevelLine.setAttribute('stroke-width', '3.6');
        bevelLine.setAttribute('stroke-linecap', 'round');
        bevelLine.style.filter = 'url(#lineBevel)';
        gridGroup.appendChild(bevelLine);

        // Thin sheen (crisp highlight)
        const sheenLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        sheenLine.setAttribute('x1', BOARD_CONFIG.CENTER_X);
        sheenLine.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
        sheenLine.setAttribute('x2', x2);
        sheenLine.setAttribute('y2', y2);
        sheenLine.setAttribute('stroke', 'rgba(255,255,255,0.28)');
        sheenLine.setAttribute('stroke-width', '1');
        sheenLine.setAttribute('stroke-linecap', 'round');
        sheenLine.style.filter = 'drop-shadow(-1px -1px 2px rgba(255,255,255,0.12))';
        gridGroup.appendChild(sheenLine);
      }

      // Sector coordinate label (S1-S6) - show if toggle is on OR if hovering over coordinate
      if (showCoordinates || highlightedPos) {
        // These labels refer to the spoke lines, so keep them near the line angle.
        // Put them between holes (between the middle and outer rings) and offset slightly
        // perpendicular so they aren't sitting directly on the engraved line.
        const labelR = (BOARD_CONFIG.RINGS[1]?.radius ?? 182) + ((BOARD_CONFIG.RINGS[2]?.radius ?? 264) - (BOARD_CONFIG.RINGS[1]?.radius ?? 182)) * 0.6;
        const off = 16;
        const perpX = -Math.sin(angleRad);
        const perpY = Math.cos(angleRad);
        const labelX = BOARD_CONFIG.CENTER_X + labelR * Math.cos(angleRad) + perpX * off;
        const labelY = BOARD_CONFIG.CENTER_Y + labelR * Math.sin(angleRad) + perpY * off;
        const sectorLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        sectorLabel.setAttribute('x', labelX);
        sectorLabel.setAttribute('y', labelY);
        sectorLabel.setAttribute('text-anchor', 'middle');
        sectorLabel.setAttribute('dominant-baseline', 'central');
        sectorLabel.setAttribute('class', 'coordinate-label');
        sectorLabel.setAttribute('fill', 'rgba(52, 211, 153, 0.95)');
        sectorLabel.setAttribute('stroke', 'rgba(0,0,0,0.9)');
        sectorLabel.setAttribute('stroke-width', '3');
        sectorLabel.setAttribute('paint-order', 'stroke');
        sectorLabel.setAttribute('font-size', '18');
        sectorLabel.setAttribute('font-weight', '900');
        sectorLabel.setAttribute('font-family', 'var(--font-family)');
        sectorLabel.style.filter = 'drop-shadow(0 2px 6px rgba(0,0,0,0.85)) drop-shadow(0 0 8px rgba(52, 211, 153, 0.35))';
        sectorLabel.textContent = `S${sectorIndex + 1}`;
        coordGroup.appendChild(sectorLabel);
      }
    });

    // Draw lunar phase with enhanced visuals
    // Draw lunar phase with enhanced visuals and smooth animation
    if (gameState.lunarPhase !== null) {
      // Cone width: expand until the two edge rays from board center are tangent to the
      // nearest slot circle on the innermost ring.
      //
      // For a circle with radius r whose center is distance d from the apex (board center),
      // the tangency half-angle is asin(r / d).
      const targetSlotPos = [0, 0]; // innermost ring, top sector
      const targetSlot = positionToCoords(targetSlotPos);
      const dx = targetSlot.x - BOARD_CONFIG.CENTER_X;
      const dy = targetSlot.y - BOARD_CONFIG.CENTER_Y;
      const d = Math.hypot(dx, dy);
      const safe = d > 0 ? Math.min(0.999, SLOT_R / d) : 0;
      const halfAngleDeg = (Math.asin(safe) * 180) / Math.PI;
      // Align the cone to point at that slot (angle is measured from top/12 o'clock in our board coords)
      const centerAngleDeg = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
      const startAngle = centerAngleDeg - halfAngleDeg;
      const endAngle = centerAngleDeg + halfAngleDeg;

      // Convert to radians (subtracting 90 to align 0 degrees with 12 o'clock)
      const startRad = (startAngle - 90) * (Math.PI / 180);
      const endRad = (endAngle - 90) * (Math.PI / 180);

      const startX = BOARD_CONFIG.CENTER_X + boardFaceRadius * Math.cos(startRad);
      const startY = BOARD_CONFIG.CENTER_Y + boardFaceRadius * Math.sin(startRad);
      const endX = BOARD_CONFIG.CENTER_X + boardFaceRadius * Math.cos(endRad);
      const endY = BOARD_CONFIG.CENTER_Y + boardFaceRadius * Math.sin(endRad);

      // Center line ending point (at 0 degrees / 12 o'clock)
      const centerRad = (0 - 90) * (Math.PI / 180);
      const lineX = BOARD_CONFIG.CENTER_X + boardFaceRadius * Math.cos(centerRad);
      const lineY = BOARD_CONFIG.CENTER_Y + boardFaceRadius * Math.sin(centerRad);

      const currentPhase = gameState.lunarPhase;
      const prevPhase = previousPhaseRef.current;

      // Create or reuse lunar group
      let lunarGroup = lunarGroupRef.current;
      const isNewGroup = !lunarGroup;
      
      if (isNewGroup) {
        lunarGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        // Let interactions pass through the lunar overlay to the underlying slots/stones.
        // Otherwise the cone path becomes the event target and our delegated handler can't find `data-pos`.
        lunarGroup.style.pointerEvents = 'none';
        lunarGroupRef.current = lunarGroup;
      } else {
        // Clear existing children if reusing
        while (lunarGroup.firstChild) {
          lunarGroup.removeChild(lunarGroup.firstChild);
        }
      }

      // Initialize the current visual angle if needed (e.g. first time phase becomes non-null).
      if (lunarAngleRef.current === null || prevPhase === null) {
        lunarAngleRef.current = currentPhase * 60;
      }

      // Apply current angle immediately (important if we're mid-animation and the board re-renders).
      setLunarRotation(lunarGroup, lunarAngleRef.current);
      if (lunarCausticGroupRef.current) setLunarRotation(lunarCausticGroupRef.current, lunarAngleRef.current);

      const coneD = `M ${BOARD_CONFIG.CENTER_X},${BOARD_CONFIG.CENTER_Y} L ${startX},${startY} A ${boardFaceRadius},${boardFaceRadius} 0 0,1 ${endX},${endY} Z`;

      // Soft ambient halo (very subtle, behind the glass)
      const lunarHalo = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      lunarHalo.setAttribute('d', coneD);
      lunarHalo.setAttribute('fill', 'rgba(120, 190, 255, 0.06)');
      lunarHalo.style.filter = 'blur(10px)';
      lunarHalo.style.pointerEvents = 'none';
      lunarGroup.appendChild(lunarHalo);

      // Glass body: uses lunarGlass filter to refract/blur what is behind.
      const glass = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      glass.setAttribute('d', coneD);
      glass.setAttribute('fill', 'rgba(160, 220, 255, 0.05)');
      glass.setAttribute('stroke', 'rgba(255, 255, 255, 0.22)');
      glass.setAttribute('stroke-width', '2');
      glass.setAttribute('opacity', '1');
      glass.setAttribute('class', 'lunar-sector');
      glass.style.filter = 'url(#lunarGlass)';
      glass.style.pointerEvents = 'none';
      lunarGroup.appendChild(glass);

      // Inner rim (crisper edge)
      const rim = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      rim.setAttribute('d', coneD);
      rim.setAttribute('fill', 'none');
      rim.setAttribute('stroke', 'rgba(255,255,255,0.30)');
      rim.setAttribute('stroke-width', '1');
      rim.setAttribute('opacity', '0.75');
      rim.style.filter = 'drop-shadow(0 0 10px rgba(180, 230, 255, 0.22))';
      rim.style.pointerEvents = 'none';
      lunarGroup.appendChild(rim);

      // Bright "caustic" center line to sell the glass direction
      const caustic = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      caustic.setAttribute('x1', BOARD_CONFIG.CENTER_X);
      caustic.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
      caustic.setAttribute('x2', lineX);
      caustic.setAttribute('y2', lineY);
      caustic.setAttribute('stroke', 'rgba(220, 245, 255, 0.85)');
      caustic.setAttribute('stroke-width', '2.25');
      caustic.setAttribute('stroke-linecap', 'round');
      caustic.style.filter = 'drop-shadow(0 0 10px rgba(160, 220, 255, 0.55)) drop-shadow(0 0 22px rgba(120, 190, 255, 0.30))';
      caustic.style.pointerEvents = 'none';
      lunarCausticGroupRef.current?.appendChild(caustic);

      // Secondary subtle line for depth
      const causticSoft = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      causticSoft.setAttribute('x1', BOARD_CONFIG.CENTER_X);
      causticSoft.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
      causticSoft.setAttribute('x2', lineX);
      causticSoft.setAttribute('y2', lineY);
      causticSoft.setAttribute('stroke', 'rgba(120, 190, 255, 0.22)');
      causticSoft.setAttribute('stroke-width', '8');
      causticSoft.setAttribute('stroke-linecap', 'round');
      causticSoft.style.filter = 'blur(6px)';
      causticSoft.style.pointerEvents = 'none';
      lunarCausticGroupRef.current?.appendChild(causticSoft);

      // Only append if not already in the SVG
      if (!lunarGroup.parentNode) {
      svg.appendChild(lunarGroup);
    }

      // Start a clockwise rotation tween if the phase changed.
      if (prevPhase !== null && prevPhase !== currentPhase) {
        // Always rotate clockwise by the phase delta.
        const deltaPhases = (currentPhase - prevPhase + 6) % 6;
        const fromDeg = lunarAngleRef.current;
        const toDeg = fromDeg + deltaPhases * 60;
        startLunarTween(lunarGroup, fromDeg, toDeg);
      }

      previousPhaseRef.current = currentPhase;
    } else {
      // If lunar phase is null, reset lunar visuals and animation state completely.
      // IMPORTANT: this must run even if the lunar group was temporarily detached earlier in the render,
      // otherwise we carry angle/phase into the next game and the first re-appearance "spins wildly".
      if (lunarGroupRef.current?.parentNode) {
        lunarGroupRef.current.parentNode.removeChild(lunarGroupRef.current);
      }
      lunarGroupRef.current = null;
      previousPhaseRef.current = null;
      lunarAngleRef.current = null;
      if (lunarRafRef.current !== null) {
        cancelAnimationFrame(lunarRafRef.current);
        lunarRafRef.current = null;
      }
      // Also clear caustic lines when the lunar overlay is inactive.
      if (lunarCausticGroupRef.current) {
        while (lunarCausticGroupRef.current.firstChild) {
          lunarCausticGroupRef.current.removeChild(lunarCausticGroupRef.current.firstChild);
        }
        // Reset transform so the next appearance starts clean.
        lunarCausticGroupRef.current.removeAttribute('transform');
      }
    }

    // NOTE: coordinate labels are appended later (after slots/stones) so they are never obstructed.



    // Draw Radial Highlights (Connections between adjacent same-color stones) - physical beveled inlay
    BOARD_CONFIG.RINGS.forEach((ring, rIndex) => {
      for (let s = 0; s < 6; s++) {
        const nextS = (s + 1) % 6;
        const key1 = posToKey([rIndex, s]);
        const key2 = posToKey([rIndex, nextS]);
        const stone1 = gameState.board[key1];
        const stone2 = gameState.board[key2];

        if (stone1 && stone2 && stone1.player === stone2.player) {
          const pos1 = [rIndex, s];
          const pos2 = [rIndex, nextS];
          const coords1 = positionToCoords(pos1);
          const coords2 = positionToCoords(pos2);

          const radius = ring.radius;

          // Shared arc path
          const d = `M ${coords1.x},${coords1.y} A ${radius},${radius} 0 0,1 ${coords2.x},${coords2.y}`;

          // Base groove
          const groove = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          groove.setAttribute('d', d);
          groove.setAttribute('fill', 'none');
          groove.setAttribute('stroke', 'rgba(0,0,0,0.85)');
          groove.setAttribute('stroke-width', '8');
          groove.setAttribute('stroke-linecap', 'round');
          groove.style.filter = 'drop-shadow(0 2px 2px rgba(0,0,0,0.65))';
          groove.classList.add('radial-connection');
          connectionLayer.appendChild(groove);

          // Bevel stroke (player-colored, fully opaque)
          const bevel = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          bevel.setAttribute('d', d);
          bevel.setAttribute('fill', 'none');
          bevel.setAttribute('stroke', stone1.player === PLAYERS.WHITE ? 'rgb(235, 239, 246)' : 'rgb(167, 139, 250)');
          bevel.setAttribute('stroke-width', '4');
          bevel.setAttribute('stroke-linecap', 'round');
          bevel.style.filter = 'url(#lineBevel)';
          bevel.classList.add('radial-connection');
          connectionLayer.appendChild(bevel);

          // Thin sheen
          const sheen = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          sheen.setAttribute('d', d);
          sheen.setAttribute('fill', 'none');
          sheen.setAttribute('stroke', 'rgba(255,255,255,0.28)');
          sheen.setAttribute('stroke-width', '1.2');
          sheen.setAttribute('stroke-linecap', 'round');
          sheen.style.filter = 'drop-shadow(-1px -1px 2px rgba(255,255,255,0.12))';
          sheen.classList.add('radial-connection');
          connectionLayer.appendChild(sheen);
        }
      }
    });

    // PERF: compute capturable set once (was previously computed per-stone inside the loop).
    let capturableKeySet = new Set();
    if (gameState.currentPlayer) {
      const chargedStones = getChargedStones(gameState.board, gameState.currentPlayer);
      if (chargedStones.length >= GAME_RULES.CHARGED_STONES_FOR_CAPTURE) {
        const capturable = getCapturableStones(gameState.board, gameState.currentPlayer);
        capturableKeySet = new Set(capturable.map((p) => posToKey(p)));
      }
    }

    // Slot geometry is static; build it once and then toggle per position each render.
    let slotLayer = slotLayerRef.current;
    if (!slotLayer) {
      slotLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      slotLayer.setAttribute('data-layer', 'slots');
      slotLayerRef.current = slotLayer;
      staticLayer.appendChild(slotLayer);
    } else if (slotLayer.parentNode !== staticLayer) {
      staticLayer.appendChild(slotLayer);
    }

    // Ensure ordering within static layer: grid -> under-slots (caustic) -> slots
    if (underSlotsLayer.parentNode !== staticLayer) {
      staticLayer.appendChild(underSlotsLayer);
    }
    if (slotLayer.parentNode === staticLayer) {
      try {
        staticLayer.insertBefore(underSlotsLayer, slotLayer);
      } catch {
        // ignore
      }
    }

    if (slotVisualsRef.current.size === 0) {
      getAllPositions().forEach((pos) => {
      const coords = positionToCoords(pos);
      const key = posToKey(pos);

        const shadow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        shadow.setAttribute('cx', coords.x);
        shadow.setAttribute('cy', coords.y);
        shadow.setAttribute('r', fmt(SLOT_R + 1));
        shadow.setAttribute('fill', 'rgba(0, 0, 0, 0.35)');
        shadow.style.filter = 'blur(2px)';
        shadow.style.pointerEvents = 'none';
        slotLayer.appendChild(shadow);

        const slot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        slot.setAttribute('cx', coords.x);
        slot.setAttribute('cy', coords.y);
        slot.setAttribute('r', fmt(SLOT_R));
        slot.setAttribute('fill', 'url(#slotGradient)');
        slot.setAttribute('stroke', 'rgba(255, 255, 255, 0.14)');
        slot.setAttribute('stroke-width', fmt(1.5 * SIZE_SCALE));
        slot.setAttribute('class', 'node');
        slot.setAttribute('data-pos', `${pos[0]},${pos[1]}`);
        slot.style.cursor = 'pointer';
        slotLayer.appendChild(slot);

        const highlight = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        highlight.setAttribute('cx', coords.x);
        highlight.setAttribute('cy', coords.y);
        highlight.setAttribute('r', fmt(SLOT_R - 1.5));
        highlight.setAttribute('fill', 'none');
        highlight.setAttribute('stroke', 'rgba(255, 255, 255, 0.10)');
        highlight.setAttribute('stroke-width', fmt(1 * SIZE_SCALE));
        highlight.style.filter = 'drop-shadow(-1px -2px 3px rgba(255,255,255,0.10))';
        highlight.style.pointerEvents = 'none';
        slotLayer.appendChild(highlight);

        const depth = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        depth.setAttribute('cx', coords.x);
        depth.setAttribute('cy', coords.y);
        depth.setAttribute('r', fmt(SLOT_R - 4.5));
        depth.setAttribute('fill', 'rgba(0, 0, 0, 0.55)');
        depth.style.pointerEvents = 'none';
        slotLayer.appendChild(depth);

        const seal = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        seal.setAttribute('cx', coords.x);
        seal.setAttribute('cy', coords.y);
        seal.setAttribute('r', fmt(SLOT_R));
        seal.setAttribute('stroke-width', fmt(1.5 * SIZE_SCALE));
        seal.style.pointerEvents = 'none';
        seal.style.display = 'none';
        slotLayer.appendChild(seal);

        const hatch = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        hatch.setAttribute('cx', coords.x);
        hatch.setAttribute('cy', coords.y);
        hatch.setAttribute('r', fmt(SLOT_R));
        hatch.setAttribute('fill', 'url(#lockHatch)');
        hatch.style.pointerEvents = 'none';
        hatch.style.display = 'none';
        slotLayer.appendChild(hatch);

        const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        glyph.setAttribute('x', coords.x);
        glyph.setAttribute('y', coords.y + 1);
        glyph.setAttribute('text-anchor', 'middle');
        glyph.setAttribute('dominant-baseline', 'central');
        glyph.setAttribute('font-size', fmt(13 * SIZE_SCALE));
        glyph.setAttribute('fill', 'rgba(255,255,255,0.85)');
        glyph.style.pointerEvents = 'none';
        glyph.style.filter = 'drop-shadow(0 2px 4px rgba(0,0,0,0.75))';
        glyph.style.display = 'none';
        slotLayer.appendChild(glyph);

        slotVisualsRef.current.set(key, { shadow, slot, highlight, depth, seal, hatch, glyph });
      });
    }

    // Build persistent stone visuals once (then just toggle/update attributes)
    if (stoneVisualsRef.current.size === 0) {
      getAllPositions().forEach((pos) => {
        const coords = positionToCoords(pos);
        const key = posToKey(pos);

        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('data-key', key);
        g.style.display = 'none';

        const stoneShadow = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
        stoneShadow.setAttribute('cx', coords.x + 1.5);
        stoneShadow.setAttribute('cy', coords.y + 8);
        stoneShadow.setAttribute('rx', fmt(16 * SIZE_SCALE));
        stoneShadow.setAttribute('ry', fmt(10.5 * SIZE_SCALE));
        stoneShadow.setAttribute('fill', 'rgba(0, 0, 0, 0.42)');
        stoneShadow.style.filter = 'blur(6px)';
        stoneShadow.style.pointerEvents = 'none';
        g.appendChild(stoneShadow);

        const stoneCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        stoneCircle.setAttribute('cx', coords.x);
        stoneCircle.setAttribute('cy', coords.y);
        stoneCircle.setAttribute('r', fmt(STONE_R));
        stoneCircle.setAttribute('stroke-width', fmt(2 * SIZE_SCALE));
        stoneCircle.setAttribute('class', 'stone');
        stoneCircle.setAttribute('data-pos', `${pos[0]},${pos[1]}`);
        stoneCircle.style.filter = 'drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45))';
        g.appendChild(stoneCircle);

        const texture = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        texture.setAttribute('cx', coords.x);
        texture.setAttribute('cy', coords.y);
        texture.setAttribute('r', fmt(STONE_R));
        texture.style.pointerEvents = 'none';
        texture.style.mixBlendMode = 'overlay';
        g.appendChild(texture);

        const sheen = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
        sheen.setAttribute('cx', coords.x - 3);
        sheen.setAttribute('cy', coords.y - 5);
        sheen.setAttribute('rx', fmt(10.5 * SIZE_SCALE));
        sheen.setAttribute('ry', fmt(7 * SIZE_SCALE));
        sheen.style.filter = 'blur(2px)';
        sheen.style.pointerEvents = 'none';
        g.appendChild(sheen);

        const rim = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        rim.setAttribute('cx', coords.x);
        rim.setAttribute('cy', coords.y);
        rim.setAttribute('r', fmt(STONE_R));
        rim.setAttribute('fill', 'none');
        rim.setAttribute('stroke-width', fmt(1 * SIZE_SCALE));
        rim.style.filter = 'drop-shadow(-1px -2px 4px rgba(255,255,255,0.10))';
        rim.style.pointerEvents = 'none';
        g.appendChild(rim);

        const clamp = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        clamp.setAttribute('cx', coords.x);
        clamp.setAttribute('cy', coords.y);
        clamp.setAttribute('r', fmt(19.5 * SIZE_SCALE));
        clamp.setAttribute('fill', 'none');
        clamp.setAttribute('stroke-width', fmt(2.5 * SIZE_SCALE));
        clamp.setAttribute('class', 'indicator-lock-clamp');
        clamp.style.pointerEvents = 'none';
        clamp.style.display = 'none';
        g.appendChild(clamp);

        const lockGlyph = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        lockGlyph.setAttribute('x', coords.x);
        lockGlyph.setAttribute('y', coords.y + 1);
        lockGlyph.setAttribute('text-anchor', 'middle');
        lockGlyph.setAttribute('dominant-baseline', 'central');
        lockGlyph.setAttribute('font-size', fmt(14 * SIZE_SCALE));
        lockGlyph.textContent = '🔒';
        lockGlyph.style.pointerEvents = 'none';
        lockGlyph.style.opacity = '1';
        lockGlyph.setAttribute('fill', 'rgba(255,255,255,0.95)');
        lockGlyph.style.filter = 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))';
        lockGlyph.style.display = 'none';
        g.appendChild(lockGlyph);

        const chargedHalo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        chargedHalo.setAttribute('cx', coords.x);
        chargedHalo.setAttribute('cy', coords.y);
        chargedHalo.setAttribute('r', fmt(18 * SIZE_SCALE));
        chargedHalo.setAttribute('fill', 'none');
        chargedHalo.setAttribute('class', 'indicator-charged-halo');
        chargedHalo.style.pointerEvents = 'none';
        chargedHalo.style.display = 'none';
        g.appendChild(chargedHalo);

        const capturableReticle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        capturableReticle.setAttribute('cx', coords.x);
        capturableReticle.setAttribute('cy', coords.y);
        capturableReticle.setAttribute('r', fmt(23 * SIZE_SCALE));
        capturableReticle.setAttribute('fill', 'none');
        capturableReticle.setAttribute('class', 'indicator-capturable-reticle');
        capturableReticle.style.pointerEvents = 'none';
        capturableReticle.style.display = 'none';
        g.appendChild(capturableReticle);

        const capturableTicks = [];
        [0, 90, 180, 270].forEach((deg) => {
          const rad = (deg * Math.PI) / 180;
          const r1 = 19.5 * SIZE_SCALE;
          const r2 = 25.8 * SIZE_SCALE;
          const x1 = coords.x + Math.cos(rad) * r1;
          const y1 = coords.y + Math.sin(rad) * r1;
          const x2 = coords.x + Math.cos(rad) * r2;
          const y2 = coords.y + Math.sin(rad) * r2;
          const tick = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          tick.setAttribute('x1', x1);
          tick.setAttribute('y1', y1);
          tick.setAttribute('x2', x2);
          tick.setAttribute('y2', y2);
          tick.setAttribute('class', 'indicator-capturable-tick');
          tick.style.pointerEvents = 'none';
          tick.style.display = 'none';
          g.appendChild(tick);
          capturableTicks.push(tick);
        });

        stoneLayer.appendChild(g);
        stoneVisualsRef.current.set(key, {
          g,
          stoneCircle,
          texture,
          sheen,
          rim,
          clamp,
          lockGlyph,
          chargedHalo,
          capturableReticle,
          capturableTicks,
        });
      });
    }

    // Update nodes + stones (no DOM creation per move)
    getAllPositions().forEach(pos => {
      const key = posToKey(pos);
      const stone = gameState.board[key];
      const isLockedWhite = gameState.lockedSpaces.white?.has(key);
      const isLockedBlack = gameState.lockedSpaces.black?.has(key);

      const isLockedBoth = isLockedWhite && isLockedBlack;
      const lockTint = isLockedBoth
        ? 'rgba(255, 170, 90, 0.18)' // amber "danger resin"
        : isLockedBlack
          ? 'rgba(139, 92, 246, 0.22)' // more distinctly purple
          : isLockedWhite
            ? 'rgba(170, 210, 255, 0.12)' // cool silver-blue seal
            : null;
      const lockStroke = isLockedBoth
        ? 'rgba(255, 200, 150, 0.32)'
        : isLockedBlack
          ? 'rgba(139, 92, 246, 0.48)'
          : isLockedWhite
            ? 'rgba(200, 235, 255, 0.26)'
            : null;

      // Update static slot visuals for this position (show/hide + lock state + interactivity).
      const slotRefs = slotVisualsRef.current.get(key);
      if (slotRefs) {
        const visible = !stone;
        const display = visible ? '' : 'none';
        slotRefs.shadow.style.display = display;
        slotRefs.slot.style.display = display;
        slotRefs.highlight.style.display = display;
        slotRefs.depth.style.display = display;

        if (visible) {
          const lockedForCurrent =
            (gameState.currentPlayer === PLAYERS.WHITE && isLockedWhite) ||
            (gameState.currentPlayer === PLAYERS.BLACK && isLockedBlack);
          slotRefs.slot.setAttribute('class', lockedForCurrent ? 'node node-locked' : 'node');
          slotRefs.slot.style.cursor = lockedForCurrent ? 'not-allowed' : 'pointer';

      if (isLockedWhite || isLockedBlack) {
            slotRefs.seal.style.display = '';
            slotRefs.hatch.style.display = '';
            slotRefs.glyph.style.display = '';
            slotRefs.seal.setAttribute('fill', lockTint);
            slotRefs.seal.setAttribute('stroke', lockStroke);
            slotRefs.seal.setAttribute('class', isLockedBoth ? 'indicator-lock-both' : 'indicator-lock-seal');
            slotRefs.hatch.setAttribute('opacity', isLockedBoth ? '0.35' : '0.25');
            slotRefs.glyph.setAttribute('font-size', isLockedBoth ? '14' : '13');
            slotRefs.glyph.textContent = isLockedBoth ? '⚠︎' : '🔒';
            slotRefs.glyph.setAttribute('fill', isLockedBoth ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.85)');
            slotRefs.glyph.style.opacity = isLockedBoth ? '0.95' : '0.75';
      } else {
            slotRefs.seal.style.display = 'none';
            slotRefs.hatch.style.display = 'none';
            slotRefs.glyph.style.display = 'none';
          }
        } else {
          slotRefs.seal.style.display = 'none';
          slotRefs.hatch.style.display = 'none';
          slotRefs.glyph.style.display = 'none';
        }
      }

      const stoneRefs = stoneVisualsRef.current.get(key);
      if (stoneRefs) {
        if (!stone) {
          stoneRefs.g.style.display = 'none';
        } else {
          stoneRefs.g.style.display = '';

          stoneRefs.stoneCircle.setAttribute(
            'fill',
            stone.player === PLAYERS.WHITE ? 'url(#whiteStoneGradient)' : 'url(#blackStoneGradient)'
          );
          stoneRefs.stoneCircle.setAttribute(
            'stroke',
            stone.player === PLAYERS.WHITE ? 'rgba(225, 230, 242, 0.75)' : 'rgba(200, 175, 255, 0.55)'
          );
          stoneRefs.stoneCircle.setAttribute('class', `stone stone-${stone.player}`);

          // Capturable (O(1) set lookup)
          const isCapturable = !!gameState.currentPlayer && stone.player !== gameState.currentPlayer && capturableKeySet.has(key);
          stoneRefs.stoneCircle.style.cursor = isCapturable ? 'pointer' : 'default';

          // Texture + sheen + rim tinting
          stoneRefs.texture.setAttribute('fill', stone.player === PLAYERS.WHITE ? 'url(#stoneSpeckleWhite)' : 'url(#stoneSpeckleBlack)');
          stoneRefs.texture.style.opacity = stone.player === PLAYERS.WHITE ? '0.85' : '0.75';
          stoneRefs.sheen.setAttribute('fill', stone.player === PLAYERS.WHITE ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.14)');
          stoneRefs.rim.setAttribute('stroke', stone.player === PLAYERS.WHITE ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.18)');

          // Lock clamp (occupied by one player while locked to the other)
          const lockedToOther =
            (stone.player === PLAYERS.WHITE && isLockedWhite) ||
            (stone.player === PLAYERS.BLACK && isLockedBlack);
          if ((isLockedWhite || isLockedBlack) && lockedToOther) {
            stoneRefs.clamp.style.display = '';
            stoneRefs.lockGlyph.style.display = '';
            stoneRefs.clamp.setAttribute('stroke', lockStroke || 'rgba(255,255,255,0.25)');
    } else {
            stoneRefs.clamp.style.display = 'none';
            stoneRefs.lockGlyph.style.display = 'none';
          }

          // Charged
          stoneRefs.chargedHalo.style.display = stone.charged ? '' : 'none';

          // Capturable overlays
          stoneRefs.capturableReticle.style.display = isCapturable ? '' : 'none';
          stoneRefs.capturableTicks.forEach((t) => {
            t.style.display = isCapturable ? '' : 'none';
          });
        }
      }

      // (Hover arrow is handled once after the loop)

      // (AI callout arrow + subtitle are appended after all nodes so they render on top)

      // Empty slot visuals are persistent in the static layer; no per-frame DOM creation here.
    });

    // Coordinate labels: append after nodes/slots so they sit above the holes.
    if (coordGroup.childNodes.length > 0) {
      hudLayer.appendChild(coordGroup);
    }

    // Hover arrow (arrow-only)
    if (highlightedPos && Array.isArray(highlightedPos) && highlightedPos.length === 2) {
      const coords = positionToCoords(highlightedPos);
      const arrowY = coords.y - (STONE_R + 35);
      const arrowX = coords.x;
      const arrowLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      arrowLine.setAttribute('x1', arrowX);
      arrowLine.setAttribute('y1', arrowY);
      arrowLine.setAttribute('x2', arrowX);
      arrowLine.setAttribute('y2', coords.y - (STONE_R + 5));
      arrowLine.setAttribute('stroke', COLORS.HIGHLIGHT);
      arrowLine.setAttribute('stroke-width', '3');
      arrowLine.setAttribute('marker-end', 'url(#arrowhead)');
      arrowLine.style.filter = 'drop-shadow(0 0 6px ' + COLORS.HIGHLIGHT + ')';
      arrowLine.setAttribute('class', 'coordinate-arrow');
      arrowLine.style.pointerEvents = 'none';
      highlightLayer.appendChild(arrowLine);
    }

    // AI move callout overlay (append last so it sits above slots/stones/grid)
    if (aiCallout?.pos && Array.isArray(aiCallout.pos) && aiCallout.pos.length === 2) {
      const c = positionToCoords(aiCallout.pos);

      const arrowY = c.y - (STONE_R + 35);
      const arrowX = c.x;
      const arrowLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      arrowLine.setAttribute('x1', arrowX);
      arrowLine.setAttribute('y1', arrowY);
      arrowLine.setAttribute('x2', arrowX);
      arrowLine.setAttribute('y2', c.y - (STONE_R + 5));
      arrowLine.setAttribute('stroke', COLORS.HIGHLIGHT);
      arrowLine.setAttribute('stroke-width', '3');
      arrowLine.setAttribute('marker-end', 'url(#arrowhead)');
      arrowLine.style.filter = 'drop-shadow(0 0 6px ' + COLORS.HIGHLIGHT + ')';
      arrowLine.setAttribute('class', 'ai-move-arrow');
      arrowLine.style.pointerEvents = 'none';
      hudLayer.appendChild(arrowLine);

      // Subtitle directly under the stone (two lines)
      const subtitle = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      subtitle.setAttribute('x', c.x);
      // Avoid clipping at the SVG edges by flipping above the stone when needed.
      const lineGap = 18;
      const padding = 14;
      const belowY = c.y + (STONE_R + 19);
      const belowBottom = belowY + lineGap; // second line baseline
      const aboveY = c.y - (STONE_R + 27); // puts both lines above the stone while staying below the arrow
      const aboveTop = aboveY - padding;
      let subtitleY = belowY;
      if (belowBottom > BOARD_CONFIG.VIEWBOX_SIZE - padding && aboveTop > 0) {
        subtitleY = aboveY;
    } else {
        // Clamp as a fallback
        const minY = padding;
        const maxY = BOARD_CONFIG.VIEWBOX_SIZE - padding - lineGap;
        subtitleY = Math.min(Math.max(belowY, minY), maxY);
      }
      subtitle.setAttribute('y', subtitleY);
      subtitle.setAttribute('text-anchor', 'middle');
      subtitle.setAttribute('dominant-baseline', 'middle');
      subtitle.setAttribute('font-family', 'var(--font-family)');
      subtitle.setAttribute('font-size', '16');
      subtitle.setAttribute('font-weight', '900');
      subtitle.setAttribute('fill', 'rgba(255,255,255,0.95)');
      subtitle.setAttribute('stroke', 'rgba(0,0,0,0.85)');
      subtitle.setAttribute('stroke-width', '3.5');
      subtitle.setAttribute('paint-order', 'stroke');
      subtitle.classList.add('ai-move-subtitle-svg');
      subtitle.style.pointerEvents = 'none';
      subtitle.style.filter = 'drop-shadow(0 3px 10px rgba(0,0,0,0.55))';

      const t1 = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
      t1.setAttribute('x', c.x);
      t1.setAttribute('dy', '0');
      t1.textContent = aiCallout.line1;
      subtitle.appendChild(t1);

      const t2 = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
      t2.setAttribute('x', c.x);
      t2.setAttribute('dy', String(lineGap));
      t2.textContent = aiCallout.line2;
      subtitle.appendChild(t2);

      hudLayer.appendChild(subtitle);
    }

  }, [gameState, gameMode, showCoordinates, highlightedPos, aiCallout, onlineSeat]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="w-full flex-1 min-h-0 flex items-center justify-center p-1 touch-none relative">
      {/* Legend button */}
      <button
        ref={legendButtonRef}
        className="absolute top-2 left-2 z-30 px-3 py-2 bg-eclipse-card hover:bg-white/10 border border-white/10 rounded-xl text-[11px] font-bold uppercase tracking-wide text-white/80 hover:text-white transition-all active:scale-95 shadow-lg"
        onClick={() => setIsLegendOpen((v) => !v)}
      >
        Legend
      </button>

      <LegendModal
        open={isLegendOpen}
        onClose={() => setIsLegendOpen(false)}
        ignoreRefs={[legendButtonRef]}
      />

      <svg
        ref={svgRef}
        // PERF: avoid CSS filter drop-shadows on the entire SVG (very expensive during animation on mobile).
        // Rely on the board's own shadow plate + use a cheap box-shadow instead.
        className="w-full h-full max-w-full max-h-[60vh] aspect-square touch-none shadow-2xl"
        viewBox={`0 0 ${BOARD_CONFIG.VIEWBOX_SIZE} ${BOARD_CONFIG.VIEWBOX_SIZE}`}
        xmlns="http://www.w3.org/2000/svg"
      />
    </div>
  );
}

export default GameBoard;
