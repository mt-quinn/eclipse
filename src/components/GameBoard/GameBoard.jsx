import { useEffect, useRef, useState } from 'react';
import { useAI } from '../../hooks/useAI';
import { 
  BOARD_CONFIG, 
  COLORS, 
  PLAYERS, 
  GAME_RULES 
} from '../../constants/gameConstants';
import { 
  posToKey, 
  keyToPos, 
  positionToCoords, 
  getAllPositions,
  getAdjacentPositions,
} from '../../utils/boardUtils';
import { 
  getChargedStones, 
  getCapturableStones 
} from '../../utils/gameLogic';
import './GameBoard.css';

function GameBoard({ 
  gameState, 
  gameMode, 
  aiDifficulty,
  placeStone, 
  captureStone, 
  processTurn,
  getValidMoves,
}) {
  const svgRef = useRef(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const { makeAIMove } = useAI(gameState, gameMode, aiDifficulty, placeStone, captureStone, processTurn);

  // Handle AI turns
  useEffect(() => {
    if (
      gameMode === 'pve' &&
      gameState.currentPlayer === PLAYERS.BLACK &&
      !gameState.gameOver &&
      !gameState.initialSetup &&
      !isAnimating
    ) {
      const timer = setTimeout(() => {
        makeAIMove();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [gameState.currentPlayer, gameState.gameOver, gameState.initialSetup, gameMode, isAnimating, makeAIMove]);

  // Render board
  useEffect(() => {
    if (!svgRef.current) return;
    
    const svg = svgRef.current;
    svg.innerHTML = ''; // Clear previous render

    // Background circle
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    bg.setAttribute('cx', BOARD_CONFIG.CENTER_X);
    bg.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
    bg.setAttribute('r', '295');
    bg.setAttribute('fill', COLORS.BOARD_BG);
    bg.setAttribute('stroke', '#444');
    bg.setAttribute('stroke-width', '5');
    svg.appendChild(bg);

    // Draw rings
    BOARD_CONFIG.RINGS.forEach((ring) => {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', BOARD_CONFIG.CENTER_X);
      circle.setAttribute('cy', BOARD_CONFIG.CENTER_Y);
      circle.setAttribute('r', ring.radius);
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke', COLORS.RING_COLOR);
      circle.setAttribute('stroke-width', '2');
      svg.appendChild(circle);
    });

    // Draw sectors
    BOARD_CONFIG.SECTOR_ANGLES.forEach((angle) => {
      const angleRad = (angle - 90) * (Math.PI / 180);
      const x2 = BOARD_CONFIG.CENTER_X + 290 * Math.cos(angleRad);
      const y2 = BOARD_CONFIG.CENTER_Y + 290 * Math.sin(angleRad);
      
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', BOARD_CONFIG.CENTER_X);
      line.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      line.setAttribute('stroke', COLORS.RING_COLOR);
      line.setAttribute('stroke-width', '2');
      svg.appendChild(line);
    });

    // Draw lunar phase
    if (gameState.lunarPhase !== null) {
      const phase = gameState.lunarPhase;
      const centerAngle = phase * 60;
      const startAngle = centerAngle - BOARD_CONFIG.LUNAR_CONE_WIDTH / 2;
      const endAngle = centerAngle + BOARD_CONFIG.LUNAR_CONE_WIDTH / 2;
      
      const startRad = (startAngle - 90) * (Math.PI / 180);
      const endRad = (endAngle - 90) * (Math.PI / 180);
      
      const startX = BOARD_CONFIG.CENTER_X + 290 * Math.cos(startRad);
      const startY = BOARD_CONFIG.CENTER_Y + 290 * Math.sin(startRad);
      const endX = BOARD_CONFIG.CENTER_X + 290 * Math.cos(endRad);
      const endY = BOARD_CONFIG.CENTER_Y + 290 * Math.sin(endRad);
      
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${BOARD_CONFIG.CENTER_X},${BOARD_CONFIG.CENTER_Y} L ${startX},${startY} A 290,290 0 0,1 ${endX},${endY} Z`);
      path.setAttribute('fill', COLORS.LUNAR_COLOR);
      path.setAttribute('fill-opacity', '0.3');
      path.setAttribute('class', 'lunar-sector');
      svg.appendChild(path);
      
      // Highlight line
      const centerRad = (centerAngle - 90) * (Math.PI / 180);
      const lineX = BOARD_CONFIG.CENTER_X + 300 * Math.cos(centerRad);
      const lineY = BOARD_CONFIG.CENTER_Y + 300 * Math.sin(centerRad);
      
      const highlightLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      highlightLine.setAttribute('x1', BOARD_CONFIG.CENTER_X);
      highlightLine.setAttribute('y1', BOARD_CONFIG.CENTER_Y);
      highlightLine.setAttribute('x2', lineX);
      highlightLine.setAttribute('y2', lineY);
      highlightLine.setAttribute('stroke', COLORS.LUNAR_COLOR);
      highlightLine.setAttribute('stroke-width', '5');
      highlightLine.setAttribute('stroke-opacity', '0.8');
      svg.appendChild(highlightLine);
    }

    // Draw nodes and stones
    getAllPositions().forEach(pos => {
      const coords = positionToCoords(pos);
      const key = posToKey(pos);
      const stone = gameState.board[key];
      const isLockedWhite = gameState.lockedSpaces.white?.has(key);
      const isLockedBlack = gameState.lockedSpaces.black?.has(key);
      
      // Locked overlay (draw first so it's behind)
      if (isLockedWhite || isLockedBlack) {
        const lockedOverlay = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        lockedOverlay.setAttribute('cx', coords.x);
        lockedOverlay.setAttribute('cy', coords.y);
        lockedOverlay.setAttribute('r', '20');
        if (isLockedWhite && isLockedBlack) {
          lockedOverlay.setAttribute('fill', 'rgba(255, 51, 85, 0.3)');
        } else if (isLockedWhite) {
          lockedOverlay.setAttribute('fill', COLORS.LOCKED_WHITE);
        } else {
          lockedOverlay.setAttribute('fill', COLORS.LOCKED_BLACK);
        }
        svg.appendChild(lockedOverlay);
      }
      
      // Stone
      if (stone) {
        const stoneCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        stoneCircle.setAttribute('cx', coords.x);
        stoneCircle.setAttribute('cy', coords.y);
        stoneCircle.setAttribute('r', '15');
        stoneCircle.setAttribute('fill', stone.player === PLAYERS.WHITE ? COLORS.WHITE_STONE : COLORS.BLACK_STONE);
        stoneCircle.setAttribute('stroke', stone.player === PLAYERS.WHITE ? '#ccc' : '#7744dd');
        stoneCircle.setAttribute('stroke-width', '2');
        stoneCircle.setAttribute('class', `stone stone-${stone.player}`);
        stoneCircle.setAttribute('data-pos', JSON.stringify(pos));
        
        if (stone.charged) {
          stoneCircle.classList.add('stone-charged');
        }
        
        // Check if capturable
        if (gameState.currentPlayer && stone.player !== gameState.currentPlayer) {
          const chargedStones = getChargedStones(gameState.board, gameState.currentPlayer);
          if (chargedStones.length >= GAME_RULES.CHARGED_STONES_FOR_CAPTURE) {
            const capturable = getCapturableStones(gameState.board, gameState.currentPlayer);
            if (capturable.some(cap => cap[0] === pos[0] && cap[1] === pos[1])) {
              stoneCircle.classList.add('stone-capturable');
            }
          }
        }
        
        svg.appendChild(stoneCircle);
      }
      
      // Node circle (clickable area) - draw last so it's on top when empty
      const node = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      node.setAttribute('cx', coords.x);
      node.setAttribute('cy', coords.y);
      node.setAttribute('r', '20');
      node.setAttribute('fill', stone ? 'transparent' : 'rgba(255, 255, 255, 0.1)');
      node.setAttribute('stroke', 'none');
      node.setAttribute('class', 'node');
      node.setAttribute('data-pos', JSON.stringify(pos));
      node.style.cursor = stone ? 'default' : 'pointer';
      
      if (!stone) {
        // Empty node - add click handler
        node.addEventListener('click', () => handleNodeClick(pos));
        node.addEventListener('touchstart', (e) => {
          e.preventDefault();
          handleNodeClick(pos);
        }, { passive: false });
      }
      
      svg.appendChild(node);
    });

    // Add click handlers to capturable stones
    setTimeout(() => {
      svg.querySelectorAll('.stone-capturable').forEach(stoneEl => {
        const pos = JSON.parse(stoneEl.getAttribute('data-pos'));
        stoneEl.style.cursor = 'pointer';
        stoneEl.addEventListener('click', () => handleStoneClick(pos));
        stoneEl.addEventListener('touchstart', (e) => {
          e.preventDefault();
          handleStoneClick(pos);
        }, { passive: false });
      });
    }, 0);

  }, [gameState, gameMode]);

  const handleNodeClick = (pos) => {
    if (gameState.gameOver || isAnimating) return;
    if (gameMode === 'pve' && gameState.currentPlayer === PLAYERS.BLACK) return;
    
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
    
    // Flash circle
    const flash = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    flash.setAttribute('cx', x);
    flash.setAttribute('cy', y);
    flash.setAttribute('r', '15');
    flash.setAttribute('fill', 'none');
    flash.setAttribute('stroke', COLORS.HIGHLIGHT);
    flash.setAttribute('stroke-width', '4');
    flash.setAttribute('opacity', '0.8');
    flash.classList.add('capture-flash');
    svg.appendChild(flash);
    
    // "Captured!" text
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', x);
    text.setAttribute('y', y);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'middle');
    text.setAttribute('fill', 'white');
    text.setAttribute('font-size', '20');
    text.setAttribute('font-weight', 'bold');
    text.setAttribute('font-family', 'var(--font-family)');
    text.textContent = 'Captured!';
    text.classList.add('capture-text');
    svg.appendChild(text);
    
    setTimeout(() => {
      if (svg.contains(flash)) svg.removeChild(flash);
      if (svg.contains(text)) svg.removeChild(text);
    }, 1000);
  };

  return (
    <div className="board-container">
      <svg
        ref={svgRef}
        className="board-svg"
        viewBox="0 0 600 600"
        xmlns="http://www.w3.org/2000/svg"
      />
    </div>
  );
}

export default GameBoard;
