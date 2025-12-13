import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getChargedStones } from '../../utils/gameLogic';
import { PLAYERS } from '../../constants/gameConstants';
import RulesModal from '../RulesModal/RulesModal';
import EclipseLogo from '../EclipseLogo/EclipseLogo';
// import './StatusPanel.css'; // Removed

function StatusPanel({ gameState, onReset, onResetScores, aiName, onAiNameChange }) {
  const whiteCharged = getChargedStones(gameState.board, PLAYERS.WHITE).length;
  const blackCharged = getChargedStones(gameState.board, PLAYERS.BLACK).length;
  const [isRulesOpen, setIsRulesOpen] = useState(false);

  const isWhiteTurn = gameState.currentPlayer === PLAYERS.WHITE;
  const showWinTotals = (gameState.scores?.white ?? 0) > 0 || (gameState.scores?.black ?? 0) > 0;
  const hudRef = useRef(null);
  const turnRef = useRef(null);
  const whiteBlockRef = useRef(null);
  const blackBlockRef = useRef(null);
  const rulesButtonRef = useRef(null);
  const [activeIndicatorStyle, setActiveIndicatorStyle] = useState(null);

  const computeActiveIndicator = () => {
    const hudEl = hudRef.current;
    const turnEl = turnRef.current;
    const whiteEl = whiteBlockRef.current;
    const blackEl = blackBlockRef.current;
    if (!hudEl || !turnEl || !whiteEl || !blackEl) return;

    const hudRect = hudEl.getBoundingClientRect();
    const turnRect = turnEl.getBoundingClientRect();
    const whiteRect = whiteEl.getBoundingClientRect();
    const blackRect = blackEl.getBoundingClientRect();

    // Match the old inset look (top-1/bottom-1/left-1 equivalent) in pixels.
    const insetPx = 4;
    const gapPx = 8; // space between highlight and the turn pill
    const padPx = 10; // extra padding around the highlighted block

    const leftInset = insetPx;
    const rightInset = insetPx;

    const turnLeft = Math.max(0, turnRect.left - hudRect.left);
    const turnRight = Math.max(0, turnRect.right - hudRect.left);
    const hudWidth = hudRect.width;

    // Hard bounds to ensure we never cover the turn pill.
    const whiteMinLeft = leftInset;
    const whiteMaxRight = Math.max(whiteMinLeft, turnLeft - gapPx);
    const blackMinLeft = Math.min(hudWidth - rightInset, turnRight + gapPx);
    const blackMaxRight = hudWidth - rightInset;

    // Desired bounds based on the actual content block we’re highlighting.
    const relWhiteLeft = Math.max(0, whiteRect.left - hudRect.left);
    const relWhiteRight = Math.max(0, whiteRect.right - hudRect.left);
    const relBlackLeft = Math.max(0, blackRect.left - hudRect.left);
    const relBlackRight = Math.max(0, blackRect.right - hudRect.left);

    const desiredLeft = isWhiteTurn ? relWhiteLeft - padPx : relBlackLeft - padPx;
    const desiredRight = isWhiteTurn ? relWhiteRight + padPx : relBlackRight + padPx;

    const minLeft = isWhiteTurn ? whiteMinLeft : blackMinLeft;
    const maxRight = isWhiteTurn ? whiteMaxRight : blackMaxRight;

    const clampedLeft = Math.min(Math.max(desiredLeft, minLeft), maxRight);
    const clampedRight = Math.max(clampedLeft, Math.min(desiredRight, maxRight));
    const width = Math.max(0, clampedRight - clampedLeft);

    setActiveIndicatorStyle({
      left: `${clampedLeft}px`,
      width: `${width}px`,
    });
  };

  useLayoutEffect(() => {
    computeActiveIndicator();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWhiteTurn, gameState.turnCount]);

  useEffect(() => {
    const onResize = () => computeActiveIndicator();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="w-full shrink-0 p-2 z-20">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* Left: Title */}
        <div className="order-1 flex-none">
          <div className="text-sm">
            <EclipseLogo />
          </div>
        </div>

        {/* Center: HUD
            - small screens: drops to second line (w-full) and stays centered
            - sm+: sits between title and button and stretches wide */}
        <div className="order-3 w-full flex justify-center sm:order-2 sm:flex-1 sm:w-auto sm:min-w-0">
          <div
            ref={hudRef}
            className="relative w-full sm:w-full flex items-center justify-between bg-black/40 backdrop-blur-md rounded-2xl border border-white/10 p-2 shadow-lg overflow-hidden"
          >
            {/* Active Indicator Background */}
            <div
              className="absolute top-1 bottom-1 transition-all duration-300 ease-out rounded-xl z-0
              bg-gradient-to-b from-white/14 to-white/6
              border border-white/18
              shadow-[0_0_20px_rgba(255,255,255,0.12)]"
              style={activeIndicatorStyle || undefined}
            />

            {/* White Player */}
            <div ref={whiteBlockRef} className={`relative z-10 flex-1 flex flex-col items-center justify-center py-2 transition-colors duration-200 ${isWhiteTurn ? 'text-white' : 'text-white/40'}`}>
              <div className="flex flex-col items-center leading-none">
                <span className="text-[10px] font-bold uppercase tracking-wider">
                  {showWinTotals ? `White - ${gameState.scores?.white ?? 0}` : 'White'}
                </span>
                <span className="text-[9px] font-semibold uppercase tracking-widest text-eclipse-gold/90 mt-0.5">Charged</span>
              </div>
              <div className="mt-1 flex items-baseline justify-center">
                <span className="text-2xl font-black leading-none text-white drop-shadow-md">{whiteCharged}</span>
              </div>
            </div>

            {/* Turn Counter (Center) */}
            <div className="relative z-10 mx-2 flex flex-col items-stretch gap-1">
              {showWinTotals && (
                <button
                  className="h-7 px-3 bg-white/10 hover:bg-white/15 rounded-full border border-white/20 backdrop-blur-sm text-[10px] font-black text-white/90 uppercase tracking-widest transition-all active:scale-95"
                  onClick={onResetScores}
                  title="Reset win totals"
                >
                  Reset
                </button>
              )}
              <div
                ref={turnRef}
                className={`h-7 px-3 flex items-center justify-center bg-white/10 rounded-full border border-white/10 backdrop-blur-sm ${showWinTotals ? '' : 'mx-0'}`}
              >
                <span className="text-xs font-bold text-white/90 whitespace-nowrap">Turn {gameState.turnCount}</span>
              </div>
            </div>

            {/* Black Player */}
            <div ref={blackBlockRef} className={`relative z-10 flex-1 flex flex-col items-center justify-center py-2 transition-colors duration-200 ${!isWhiteTurn ? 'text-eclipse-accent' : 'text-white/40'}`}>
              <div className="flex flex-col items-center leading-none">
                <span className="text-[10px] font-bold uppercase tracking-wider text-eclipse-accent">
                  {showWinTotals ? `Black - ${gameState.scores?.black ?? 0}` : 'Black'}
                </span>
                <span className="text-[9px] font-semibold uppercase tracking-widest text-eclipse-gold/90 mt-0.5">Charged</span>
              </div>
              <div className="mt-1 flex items-baseline justify-center">
                <span className={`text-2xl font-black leading-none drop-shadow-md ${!isWhiteTurn ? 'text-eclipse-accent' : 'text-white/40'}`}>{blackCharged}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="order-2 sm:order-3 flex-none ml-auto inline-grid grid-cols-1 items-stretch gap-2 relative">
          <button
            className="w-full px-3 py-2.5 bg-eclipse-card hover:bg-white/10 border border-white/10 rounded-xl text-[11px] font-bold uppercase tracking-wide text-white transition-all active:scale-95 shadow-lg whitespace-nowrap"
            onClick={onReset}
          >
            Main Menu
          </button>
          <button
            ref={rulesButtonRef}
            className="w-full px-3 py-2.5 bg-eclipse-card hover:bg-white/10 border border-white/10 rounded-xl text-[11px] font-bold uppercase tracking-wide text-white transition-all active:scale-95 shadow-lg whitespace-nowrap"
            onClick={() => setIsRulesOpen((v) => !v)}
          >
            Rules
          </button>

          <RulesModal
            open={isRulesOpen}
            onClose={() => setIsRulesOpen(false)}
            ignoreRefs={[rulesButtonRef]}
            aiName={aiName}
            onAiNameChange={onAiNameChange}
          />
        </div>
      </div>
    </div>
  );
}

export default StatusPanel;
