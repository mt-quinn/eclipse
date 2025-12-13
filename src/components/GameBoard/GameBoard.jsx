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
  const [isAnimating, setIsAnimating] = useState(false);
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const legendButtonRef = useRef(null);
  const [aiCallout, setAiCallout] = useState(null); // { pos: [ring,sector], line1: string, line2: string }
  const aiCalloutTimerRef = useRef(null);
  const previousMoveCountRef = useRef(0);
  const { makeAIMove } = useAI(gameState, gameMode, aiDifficulty, placeStone, captureStone, processTurn);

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

      if (t < 1) {
        lunarRafRef.current = requestAnimationFrame(tick);
      } else {
        lunarRafRef.current = null;
        lunarAngleRef.current = toDeg;
        setLunarRotation(lunarGroup, toDeg);
      }
    };

    // Ensure we start from the exact prior angle (no snap).
    lunarAngleRef.current = fromDeg;
    setLunarRotation(lunarGroup, fromDeg);
    lunarRafRef.current = requestAnimationFrame(tick);
  };

  // Render board
  useEffect(() => {
    if (!svgRef.current) return;

    const svg = svgRef.current;
    
    // Preserve lunar group if it exists for smooth animation
    // Remove it from DOM before clearing, but keep the reference
    const existingLunarGroup = lunarGroupRef.current;
    if (existingLunarGroup && existingLunarGroup.parentNode) {
      existingLunarGroup.parentNode.removeChild(existingLunarGroup);
    }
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

    // Subtle grain overlay filter:
    // Apply this to a faint white overlay circle, so it adds texture without flattening the base gradient.
    const grainFilter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    grainFilter.setAttribute('id', 'boardGrain');
    grainFilter.setAttribute('x', '-20%');
    grainFilter.setAttribute('y', '-20%');
    grainFilter.setAttribute('width', '140%');
    grainFilter.setAttribute('height', '140%');
    const feTurbulence = document.createElementNS('http://www.w3.org/2000/svg', 'feTurbulence');
    feTurbulence.setAttribute('type', 'fractalNoise');
    feTurbulence.setAttribute('baseFrequency', '1.6');
    feTurbulence.setAttribute('numOctaves', '2');
    feTurbulence.setAttribute('seed', '9');
    feTurbulence.setAttribute('result', 'noise');
    const feColorMatrix = document.createElementNS('http://www.w3.org/2000/svg', 'feColorMatrix');
    feColorMatrix.setAttribute('type', 'matrix');
    // Convert noise to alpha, keep it extremely subtle
    feColorMatrix.setAttribute(
      'values',
      '0 0 0 0 0  ' +
      '0 0 0 0 0  ' +
      '0 0 0 0 0  ' +
      '0 0 0 0.10 0'
    );
    feColorMatrix.setAttribute('in', 'noise');
    feColorMatrix.setAttribute('result', 'noiseAlpha');
    const feComposite = document.createElementNS('http://www.w3.org/2000/svg', 'feComposite');
    feComposite.setAttribute('in', 'SourceGraphic');
    feComposite.setAttribute('in2', 'noiseAlpha');
    feComposite.setAttribute('operator', 'in');
    grainFilter.appendChild(feTurbulence);
    grainFilter.appendChild(feColorMatrix);
    grainFilter.appendChild(feComposite);
    defs.appendChild(grainFilter);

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

    // Stone texture filters (go-like, subtle and tactile)
    // White: fine speckle
    const whiteStoneTexture = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    whiteStoneTexture.setAttribute('id', 'whiteStoneTexture');
    whiteStoneTexture.setAttribute('x', '-30%');
    whiteStoneTexture.setAttribute('y', '-30%');
    whiteStoneTexture.setAttribute('width', '160%');
    whiteStoneTexture.setAttribute('height', '160%');
    whiteStoneTexture.setAttribute('color-interpolation-filters', 'sRGB');
    const wTurb = document.createElementNS('http://www.w3.org/2000/svg', 'feTurbulence');
    wTurb.setAttribute('type', 'fractalNoise');
    wTurb.setAttribute('baseFrequency', '0.85');
    wTurb.setAttribute('numOctaves', '2');
    wTurb.setAttribute('seed', '3');
    wTurb.setAttribute('result', 'wNoise');
    const wAlpha = document.createElementNS('http://www.w3.org/2000/svg', 'feColorMatrix');
    wAlpha.setAttribute('in', 'wNoise');
    wAlpha.setAttribute('type', 'matrix');
    // Keep the speckle extremely subtle via alpha
    wAlpha.setAttribute(
      'values',
      '0 0 0 0 0  ' +
      '0 0 0 0 0  ' +
      '0 0 0 0 0  ' +
      '0 0 0 0.18 0'
    );
    wAlpha.setAttribute('result', 'wNoiseA');
    const wIn = document.createElementNS('http://www.w3.org/2000/svg', 'feComposite');
    wIn.setAttribute('in', 'SourceGraphic');
    wIn.setAttribute('in2', 'wNoiseA');
    wIn.setAttribute('operator', 'in');
    whiteStoneTexture.appendChild(wTurb);
    whiteStoneTexture.appendChild(wAlpha);
    whiteStoneTexture.appendChild(wIn);
    defs.appendChild(whiteStoneTexture);

    // Black: soft marbling
    const blackStoneTexture = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    blackStoneTexture.setAttribute('id', 'blackStoneTexture');
    blackStoneTexture.setAttribute('x', '-30%');
    blackStoneTexture.setAttribute('y', '-30%');
    blackStoneTexture.setAttribute('width', '160%');
    blackStoneTexture.setAttribute('height', '160%');
    blackStoneTexture.setAttribute('color-interpolation-filters', 'sRGB');
    const bTurb = document.createElementNS('http://www.w3.org/2000/svg', 'feTurbulence');
    bTurb.setAttribute('type', 'fractalNoise');
    bTurb.setAttribute('baseFrequency', '0.18');
    bTurb.setAttribute('numOctaves', '3');
    bTurb.setAttribute('seed', '5');
    bTurb.setAttribute('result', 'bNoise');
    const bAlpha = document.createElementNS('http://www.w3.org/2000/svg', 'feColorMatrix');
    bAlpha.setAttribute('in', 'bNoise');
    bAlpha.setAttribute('type', 'matrix');
    bAlpha.setAttribute(
      'values',
      '0 0 0 0 0  ' +
      '0 0 0 0 0  ' +
      '0 0 0 0 0  ' +
      '0 0 0 0.22 0'
    );
    bAlpha.setAttribute('result', 'bNoiseA');
    const bIn = document.createElementNS('http://www.w3.org/2000/svg', 'feComposite');
    bIn.setAttribute('in', 'SourceGraphic');
    bIn.setAttribute('in2', 'bNoiseA');
    bIn.setAttribute('operator', 'in');
    blackStoneTexture.appendChild(bTurb);
    blackStoneTexture.appendChild(bAlpha);
    blackStoneTexture.appendChild(bIn);
    defs.appendChild(blackStoneTexture);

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
      cutout.setAttribute('r', '22');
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
      moonImage.setAttribute('opacity', '0.75');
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

      // Grain overlay (adds tactile texture without changing base color/contrast)
      const grainOverlay = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      grainOverlay.setAttribute('cx', BOARD_CONFIG.CENTER_X);
      grainOverlay.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      grainOverlay.setAttribute('r', '294');
      grainOverlay.setAttribute('fill', 'rgba(255, 255, 255, 0.06)');
      grainOverlay.style.filter = 'url(#boardGrain)';
      grainOverlay.style.pointerEvents = 'none';
      boardBase.appendChild(grainOverlay);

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

    // Clear dynamic layers without touching defs/boardBase (prevents moon image flicker on mobile).
    const keepDefs = defsRef.current;
    const keepBase = boardBaseRef.current;
    for (const child of Array.from(svg.childNodes)) {
      if (child !== keepDefs && child !== keepBase) {
        svg.removeChild(child);
      }
    }

    // Grid group (rings + sector lines), masked so node slots clip the lines
    const gridGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    gridGroup.setAttribute('mask', 'url(#gridCutoutMask)');

    // Coordinate label group (kept on top of board features for legibility)
    const coordGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    coordGroup.setAttribute('class', 'coordinate-label-group');
    coordGroup.style.pointerEvents = 'none';

    // Draw rings with physical styling (engraved/beveled)
    BOARD_CONFIG.RINGS.forEach((ring, index) => {
      // Base groove (dark, thick)
      const groove = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      groove.setAttribute('cx', BOARD_CONFIG.CENTER_X);
      groove.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      groove.setAttribute('r', ring.radius);
      groove.setAttribute('fill', 'none');
      groove.setAttribute('stroke', 'rgba(0,0,0,0.85)');
      groove.setAttribute('stroke-width', '6');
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
      const x2 = BOARD_CONFIG.CENTER_X + 290 * Math.cos(angleRad);
      const y2 = BOARD_CONFIG.CENTER_Y + 290 * Math.sin(angleRad);

      // Base groove (dark, thick)
      const grooveLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      grooveLine.setAttribute('x1', BOARD_CONFIG.CENTER_X);
      grooveLine.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
      grooveLine.setAttribute('x2', x2);
      grooveLine.setAttribute('y2', y2);
      grooveLine.setAttribute('stroke', 'rgba(0,0,0,0.85)');
      grooveLine.setAttribute('stroke-width', '6');
      grooveLine.setAttribute('stroke-linecap', 'round');
      grooveLine.style.filter = 'drop-shadow(0 2px 2px rgba(0,0,0,0.65))';
      gridGroup.appendChild(grooveLine);

      // Bevel mid stroke (solid, fully opaque)
      const bevelLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      bevelLine.setAttribute('x1', BOARD_CONFIG.CENTER_X);
      bevelLine.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
      bevelLine.setAttribute('x2', x2);
      bevelLine.setAttribute('y2', y2);
      bevelLine.setAttribute('stroke', 'rgb(90, 110, 150)');
      bevelLine.setAttribute('stroke-width', '3');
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

      // Sector coordinate label (S1-S6) - show if toggle is on OR if hovering over coordinate
      if (showCoordinates || highlightedPos) {
        // These labels refer to the spoke lines, so keep them near the line angle.
        // Put them between holes (between R2=200 and R3=290) and offset slightly
        // perpendicular so they aren't sitting directly on the engraved line.
        const labelR = 248;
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

    // Append masked grid group once
    svg.appendChild(gridGroup);

    // Draw lunar phase with enhanced visuals
    // Draw lunar phase with enhanced visuals and smooth animation
    if (gameState.lunarPhase !== null) {
      // Calculate geometry for the "base" position (Phase 0, pointing up at 0 degrees)
      // Note: We use 0 degrees as the center, so -30 to +30 for the cone
      const startAngle = -BOARD_CONFIG.LUNAR_CONE_WIDTH / 2; // -30
      const endAngle = BOARD_CONFIG.LUNAR_CONE_WIDTH / 2;   // +30

      // Convert to radians (subtracting 90 to align 0 degrees with 12 o'clock)
      const startRad = (startAngle - 90) * (Math.PI / 180);
      const endRad = (endAngle - 90) * (Math.PI / 180);

      const startX = BOARD_CONFIG.CENTER_X + 290 * Math.cos(startRad);
      const startY = BOARD_CONFIG.CENTER_Y + 290 * Math.sin(startRad);
      const endX = BOARD_CONFIG.CENTER_X + 290 * Math.cos(endRad);
      const endY = BOARD_CONFIG.CENTER_Y + 290 * Math.sin(endRad);

      // Center line ending point (at 0 degrees / 12 o'clock)
      const centerRad = (0 - 90) * (Math.PI / 180);
      const lineX = BOARD_CONFIG.CENTER_X + 290 * Math.cos(centerRad); // 290 matches board radius
      const lineY = BOARD_CONFIG.CENTER_Y + 290 * Math.sin(centerRad);

      const currentPhase = gameState.lunarPhase;
      const prevPhase = previousPhaseRef.current;

      // Create or reuse lunar group
      let lunarGroup = lunarGroupRef.current;
      const isNewGroup = !lunarGroup;
      
      if (isNewGroup) {
        lunarGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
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

      const coneD = `M ${BOARD_CONFIG.CENTER_X},${BOARD_CONFIG.CENTER_Y} L ${startX},${startY} A 290,290 0 0,1 ${endX},${endY} Z`;

      // Soft ambient halo (very subtle, behind the glass)
      const lunarHalo = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      lunarHalo.setAttribute('d', coneD);
      lunarHalo.setAttribute('fill', 'rgba(120, 190, 255, 0.06)');
      lunarHalo.style.filter = 'blur(10px)';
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
      lunarGroup.appendChild(glass);

      // Inner rim (crisper edge)
      const rim = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      rim.setAttribute('d', coneD);
      rim.setAttribute('fill', 'none');
      rim.setAttribute('stroke', 'rgba(255,255,255,0.30)');
      rim.setAttribute('stroke-width', '1');
      rim.setAttribute('opacity', '0.75');
      rim.style.filter = 'drop-shadow(0 0 10px rgba(180, 230, 255, 0.22))';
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
      lunarGroup.appendChild(caustic);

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
      lunarGroup.appendChild(causticSoft);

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
      // If lunar phase is null, remove the group if it exists
      if (lunarGroupRef.current && lunarGroupRef.current.parentNode) {
        lunarGroupRef.current.parentNode.removeChild(lunarGroupRef.current);
        lunarGroupRef.current = null;
        previousPhaseRef.current = null;
        lunarAngleRef.current = null;
        if (lunarRafRef.current !== null) {
          cancelAnimationFrame(lunarRafRef.current);
          lunarRafRef.current = null;
        }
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
          svg.appendChild(groove);

          // Bevel stroke (player-colored, fully opaque)
          const bevel = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          bevel.setAttribute('d', d);
          bevel.setAttribute('fill', 'none');
          bevel.setAttribute('stroke', stone1.player === PLAYERS.WHITE ? 'rgb(235, 239, 246)' : 'rgb(167, 139, 250)');
          bevel.setAttribute('stroke-width', '4');
          bevel.setAttribute('stroke-linecap', 'round');
          bevel.style.filter = 'url(#lineBevel)';
          bevel.classList.add('radial-connection');
          svg.appendChild(bevel);

          // Thin sheen
          const sheen = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          sheen.setAttribute('d', d);
          sheen.setAttribute('fill', 'none');
          sheen.setAttribute('stroke', 'rgba(255,255,255,0.28)');
          sheen.setAttribute('stroke-width', '1.2');
          sheen.setAttribute('stroke-linecap', 'round');
          sheen.style.filter = 'drop-shadow(-1px -1px 2px rgba(255,255,255,0.12))';
          sheen.classList.add('radial-connection');
          svg.appendChild(sheen);
        }
      }
    });

    // Draw nodes and stones
    getAllPositions().forEach(pos => {
      const coords = positionToCoords(pos);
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

      // Stone with enhanced 3D effect
      if (stone) {
        // Contact shadow (more realistic "sits on the board" than a uniform circle)
        const stoneShadow = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
        stoneShadow.setAttribute('cx', coords.x + 1.5);
        stoneShadow.setAttribute('cy', coords.y + 8);
        stoneShadow.setAttribute('rx', '16');
        stoneShadow.setAttribute('ry', '10.5');
        stoneShadow.setAttribute('fill', 'rgba(0, 0, 0, 0.42)');
        stoneShadow.style.filter = 'blur(6px)';
        svg.appendChild(stoneShadow);

        // Main stone
        const stoneCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        stoneCircle.setAttribute('cx', coords.x);
        stoneCircle.setAttribute('cy', coords.y);
        stoneCircle.setAttribute('r', '15');
        stoneCircle.setAttribute('fill', stone.player === PLAYERS.WHITE ? 'url(#whiteStoneGradient)' : 'url(#blackStoneGradient)');
        stoneCircle.setAttribute('stroke', stone.player === PLAYERS.WHITE ? 'rgba(225, 230, 242, 0.75)' : 'rgba(200, 175, 255, 0.55)');
        stoneCircle.setAttribute('stroke-width', '2');
        stoneCircle.setAttribute('class', `stone stone-${stone.player}`);
        stoneCircle.setAttribute('data-pos', JSON.stringify(pos));
        stoneCircle.style.filter = 'drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45))';

        // Check if capturable
        let isCapturable = false;
        if (gameState.currentPlayer && stone.player !== gameState.currentPlayer) {
          const chargedStones = getChargedStones(gameState.board, gameState.currentPlayer);
          if (chargedStones.length >= GAME_RULES.CHARGED_STONES_FOR_CAPTURE) {
            const capturable = getCapturableStones(gameState.board, gameState.currentPlayer);
            if (capturable.some(cap => cap[0] === pos[0] && cap[1] === pos[1])) {
              isCapturable = true;
              stoneCircle.style.cursor = 'pointer';
              stoneCircle.addEventListener('click', (e) => {
                e.stopPropagation(); // Prevent bubbling
                handleStoneClick(pos);
              });
              stoneCircle.addEventListener('touchstart', (e) => {
                e.preventDefault();
                e.stopPropagation();
                handleStoneClick(pos);
              }, { passive: false });
            }
          }
        }

        // If a stone is BOTH charged and capturable, render two concentric rings so both are visible.
        // Otherwise, fall back to the single-class styling.
        // We now render state overlays with dedicated shapes so we can stack multiple materials cleanly.
        // Keep the stone itself visually clean.
        stoneCircle.classList.remove('stone-charged');
        stoneCircle.classList.remove('stone-capturable');

        svg.appendChild(stoneCircle);

        // --- Stone material overlays (go-esque texture + softer highlight) ---
        // Texture overlay (clipped by filter to subtle grain/marbling)
        const texture = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        texture.setAttribute('cx', coords.x);
        texture.setAttribute('cy', coords.y);
        texture.setAttribute('r', '15');
        texture.setAttribute('fill', stone.player === PLAYERS.WHITE ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.10)');
        texture.style.filter = stone.player === PLAYERS.WHITE ? 'url(#whiteStoneTexture)' : 'url(#blackStoneTexture)';
        texture.style.opacity = stone.player === PLAYERS.WHITE ? '0.7' : '0.55';
        texture.style.pointerEvents = 'none';
        texture.style.mixBlendMode = 'overlay';
        svg.appendChild(texture);

        // Broad, soft sheen (less "ideal sphere" than a dot highlight)
        const sheen = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
        sheen.setAttribute('cx', coords.x - 3);
        sheen.setAttribute('cy', coords.y - 5);
        sheen.setAttribute('rx', '10.5');
        sheen.setAttribute('ry', '7');
        sheen.setAttribute('fill', stone.player === PLAYERS.WHITE ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.14)');
        sheen.style.filter = 'blur(2px)';
        sheen.style.pointerEvents = 'none';
        svg.appendChild(sheen);

        // Subtle rim highlight (polished edge)
        const rim = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        rim.setAttribute('cx', coords.x);
        rim.setAttribute('cy', coords.y);
        rim.setAttribute('r', '15');
        rim.setAttribute('fill', 'none');
        rim.setAttribute('stroke', stone.player === PLAYERS.WHITE ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.18)');
        rim.setAttribute('stroke-width', '1');
        rim.style.filter = 'drop-shadow(-1px -2px 4px rgba(255,255,255,0.10))';
        rim.style.pointerEvents = 'none';
        svg.appendChild(rim);

        // --- Material indicator overlays (stone-level) ---
        // Lock clamp: occupied by one player while locked to the other
        const lockedToOther =
          (stone.player === PLAYERS.WHITE && isLockedWhite) ||
          (stone.player === PLAYERS.BLACK && isLockedBlack);
        if ((isLockedWhite || isLockedBlack) && lockedToOther) {
          const clamp = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          clamp.setAttribute('cx', coords.x);
          clamp.setAttribute('cy', coords.y);
          clamp.setAttribute('r', '19.5');
          clamp.setAttribute('fill', 'none');
          clamp.setAttribute('stroke', lockStroke || 'rgba(255,255,255,0.25)');
          clamp.setAttribute('stroke-width', '2.5');
          clamp.setAttribute('class', 'indicator-lock-clamp');
          clamp.style.pointerEvents = 'none';
          svg.appendChild(clamp);

          // Center lock glyph (match slot lock language; clearer on stone)
          const lockGlyph = document.createElementNS('http://www.w3.org/2000/svg', 'text');
          lockGlyph.setAttribute('x', coords.x);
          lockGlyph.setAttribute('y', coords.y + 1);
          lockGlyph.setAttribute('text-anchor', 'middle');
          lockGlyph.setAttribute('dominant-baseline', 'central');
          lockGlyph.setAttribute('font-size', '14');
          lockGlyph.textContent = '🔒';
          lockGlyph.style.pointerEvents = 'none';
          // Fully opaque since it's tiny
          lockGlyph.style.opacity = '1';
          lockGlyph.setAttribute('fill', 'rgba(255,255,255,0.95)');
          lockGlyph.style.filter = 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))';
          svg.appendChild(lockGlyph);
        }

        // Charged: inner halo under glass
        if (stone.charged) {
          const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          halo.setAttribute('cx', coords.x);
          halo.setAttribute('cy', coords.y);
          halo.setAttribute('r', '18');
          halo.setAttribute('fill', 'none');
          halo.setAttribute('class', 'indicator-charged-halo');
          halo.style.pointerEvents = 'none';
          svg.appendChild(halo);
        }

        // Capturable: outer reticle + ticks
        if (isCapturable) {
          const reticle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          reticle.setAttribute('cx', coords.x);
          reticle.setAttribute('cy', coords.y);
          reticle.setAttribute('r', '23');
          reticle.setAttribute('fill', 'none');
          reticle.setAttribute('class', 'indicator-capturable-reticle');
          reticle.style.pointerEvents = 'none';
          svg.appendChild(reticle);

          const tickAngles = [0, 90, 180, 270];
          tickAngles.forEach((deg) => {
            const rad = (deg * Math.PI) / 180;
            // Slightly longer ticks so they read at a glance
            const r1 = 19.5;
            const r2 = 25.8;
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
            svg.appendChild(tick);
          });
        }
      }

      // Highlight arrow for hovered coordinates (arrow-only)
      if (highlightedPos && Array.isArray(highlightedPos) && highlightedPos.length === 2) {
        const isMatch = highlightedPos[0] === pos[0] && highlightedPos[1] === pos[1];
        if (isMatch) {
          // Arrow pointing down at the coordinate
          const arrowY = coords.y - 50; // Position arrow above the coordinate
          const arrowX = coords.x;

          // Arrow line
          const arrowLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          arrowLine.setAttribute('x1', arrowX);
          arrowLine.setAttribute('y1', arrowY);
          arrowLine.setAttribute('x2', arrowX);
          arrowLine.setAttribute('y2', coords.y - 20);
          arrowLine.setAttribute('stroke', COLORS.HIGHLIGHT);
          arrowLine.setAttribute('stroke-width', '3');
          arrowLine.setAttribute('marker-end', 'url(#arrowhead)');
          arrowLine.style.filter = 'drop-shadow(0 0 6px ' + COLORS.HIGHLIGHT + ')';
          arrowLine.setAttribute('class', 'coordinate-arrow');
          svg.appendChild(arrowLine);
        }
      }

      // (AI callout arrow + subtitle are appended after all nodes so they render on top)

      // Empty slot visuals (beveled inset hole) + interaction target
      if (!stone) {
        const lockedForCurrent =
          (gameState.currentPlayer === PLAYERS.WHITE && isLockedWhite) ||
          (gameState.currentPlayer === PLAYERS.BLACK && isLockedBlack);

        // Soft outer shadow to imply depth
        const slotShadow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        slotShadow.setAttribute('cx', coords.x);
        slotShadow.setAttribute('cy', coords.y);
        slotShadow.setAttribute('r', '21');
        slotShadow.setAttribute('fill', 'rgba(0, 0, 0, 0.35)');
        slotShadow.style.filter = 'blur(2px)';
        slotShadow.style.pointerEvents = 'none';
        svg.appendChild(slotShadow);

        // Main slot body
        const slot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        slot.setAttribute('cx', coords.x);
        slot.setAttribute('cy', coords.y);
        slot.setAttribute('r', '20');
        slot.setAttribute('fill', 'url(#slotGradient)');
        slot.setAttribute('stroke', 'rgba(255, 255, 255, 0.14)');
        slot.setAttribute('stroke-width', '1.5');
        slot.setAttribute('class', lockedForCurrent ? 'node node-locked' : 'node');
        slot.setAttribute('data-pos', JSON.stringify(pos));
        slot.style.cursor = lockedForCurrent ? 'not-allowed' : 'pointer';
        svg.appendChild(slot);

        // Inner bevel highlight ring
        const slotHighlight = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        slotHighlight.setAttribute('cx', coords.x);
        slotHighlight.setAttribute('cy', coords.y);
        slotHighlight.setAttribute('r', '18.5');
        slotHighlight.setAttribute('fill', 'none');
        slotHighlight.setAttribute('stroke', 'rgba(255, 255, 255, 0.10)');
        slotHighlight.setAttribute('stroke-width', '1');
        slotHighlight.style.filter = 'drop-shadow(-1px -2px 3px rgba(255,255,255,0.10))';
        slotHighlight.style.pointerEvents = 'none';
        svg.appendChild(slotHighlight);

        // Inner depth circle (dark center)
        const slotDepth = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        slotDepth.setAttribute('cx', coords.x);
        slotDepth.setAttribute('cy', coords.y);
        slotDepth.setAttribute('r', '15.5');
        slotDepth.setAttribute('fill', 'rgba(0, 0, 0, 0.55)');
        slotDepth.style.pointerEvents = 'none';
        svg.appendChild(slotDepth);

        // --- Material indicator overlays (slot-level) ---
        if (isLockedWhite || isLockedBlack) {
          const seal = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          seal.setAttribute('cx', coords.x);
          seal.setAttribute('cy', coords.y);
          seal.setAttribute('r', '20');
          seal.setAttribute('fill', lockTint);
          seal.setAttribute('stroke', lockStroke);
          seal.setAttribute('stroke-width', '1.5');
          seal.setAttribute('class', isLockedBoth ? 'indicator-lock-both' : 'indicator-lock-seal');
          seal.style.pointerEvents = 'none';
          svg.appendChild(seal);

          const hatch = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          hatch.setAttribute('cx', coords.x);
          hatch.setAttribute('cy', coords.y);
          hatch.setAttribute('r', '20');
          hatch.setAttribute('fill', 'url(#lockHatch)');
          hatch.setAttribute('opacity', isLockedBoth ? '0.35' : '0.25');
          hatch.style.pointerEvents = 'none';
          svg.appendChild(hatch);

          const lockGlyph = document.createElementNS('http://www.w3.org/2000/svg', 'text');
          lockGlyph.setAttribute('x', coords.x);
          lockGlyph.setAttribute('y', coords.y + 1);
          lockGlyph.setAttribute('text-anchor', 'middle');
          lockGlyph.setAttribute('dominant-baseline', 'central');
          lockGlyph.setAttribute('font-size', isLockedBoth ? '14' : '13');
          lockGlyph.textContent = isLockedBoth ? '⚠︎' : '🔒';
          lockGlyph.setAttribute('fill', isLockedBoth ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.85)');
          lockGlyph.style.pointerEvents = 'none';
          lockGlyph.style.opacity = isLockedBoth ? '0.95' : '0.75';
          lockGlyph.style.filter = 'drop-shadow(0 2px 4px rgba(0,0,0,0.75))';
          svg.appendChild(lockGlyph);
        }

        // Click handlers on the slot itself
        slot.addEventListener('click', () => handleNodeClick(pos));
        slot.addEventListener('touchstart', (e) => {
          e.preventDefault();
          handleNodeClick(pos);
        }, { passive: false });
      } else {
        // Stone exists: add an invisible pointer-events-none circle so layout/hover doesn't interfere
        const node = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        node.setAttribute('cx', coords.x);
        node.setAttribute('cy', coords.y);
        node.setAttribute('r', '20');
        node.setAttribute('fill', 'none');
        node.setAttribute('class', 'node');
        node.setAttribute('data-pos', JSON.stringify(pos));
        node.style.pointerEvents = 'none';
        svg.appendChild(node);
      }
    });

    // Coordinate labels: append after nodes/slots so they sit above the holes.
    if (coordGroup.childNodes.length > 0) {
      svg.appendChild(coordGroup);
    }

    // AI move callout overlay (append last so it sits above slots/stones/grid)
    if (aiCallout?.pos && Array.isArray(aiCallout.pos) && aiCallout.pos.length === 2) {
      const c = positionToCoords(aiCallout.pos);

      const arrowY = c.y - 50;
      const arrowX = c.x;
      const arrowLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      arrowLine.setAttribute('x1', arrowX);
      arrowLine.setAttribute('y1', arrowY);
      arrowLine.setAttribute('x2', arrowX);
      arrowLine.setAttribute('y2', c.y - 20);
      arrowLine.setAttribute('stroke', COLORS.HIGHLIGHT);
      arrowLine.setAttribute('stroke-width', '3');
      arrowLine.setAttribute('marker-end', 'url(#arrowhead)');
      arrowLine.style.filter = 'drop-shadow(0 0 6px ' + COLORS.HIGHLIGHT + ')';
      arrowLine.setAttribute('class', 'ai-move-arrow');
      arrowLine.style.pointerEvents = 'none';
      svg.appendChild(arrowLine);

      // Subtitle directly under the stone (two lines)
      const subtitle = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      subtitle.setAttribute('x', c.x);
      // Avoid clipping at the SVG edges by flipping above the stone when needed.
      const lineGap = 18;
      const padding = 14;
      const belowY = c.y + 34;
      const belowBottom = belowY + lineGap; // second line baseline
      const aboveY = c.y - 42; // puts both lines above the stone while staying below the arrow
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

      svg.appendChild(subtitle);
    }

  }, [gameState, gameMode, showCoordinates, highlightedPos, aiCallout, onlineSeat]); // eslint-disable-line react-hooks/exhaustive-deps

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
        className="w-full h-full max-w-full max-h-[60vh] aspect-square touch-none drop-shadow-2xl"
        viewBox={`0 0 ${BOARD_CONFIG.VIEWBOX_SIZE} ${BOARD_CONFIG.VIEWBOX_SIZE}`}
        xmlns="http://www.w3.org/2000/svg"
      />
    </div>
  );
}

export default GameBoard;
