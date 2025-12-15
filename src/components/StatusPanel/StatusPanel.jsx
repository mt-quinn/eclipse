import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getChargedStones } from '../../utils/gameLogic';
import { PLAYERS } from '../../constants/gameConstants';
import RulesModal from '../RulesModal/RulesModal';
import EclipseLogo from '../EclipseLogo/EclipseLogo';
// import './StatusPanel.css'; // Removed

function StatusPanel({ gameState, onReset, onResetScores, aiName, onAiNameChange, blackLabel = 'Black' }) {
  const whiteCharged = getChargedStones(gameState.board, PLAYERS.WHITE).length;
  const blackCharged = getChargedStones(gameState.board, PLAYERS.BLACK).length;
  const [isRulesOpen, setIsRulesOpen] = useState(false);

  const isWhiteTurn = gameState.currentPlayer === PLAYERS.WHITE;
  const showWinTotals = (gameState.scores?.white ?? 0) > 0 || (gameState.scores?.black ?? 0) > 0;
  const [barScale, setBarScale] = useState(1);
  const barScaleRef = useRef(1);
  const barOuterRef = useRef(null);
  const barContentRef = useRef(null);
  const leftRef = useRef(null);
  const rightRef = useRef(null);
  const hudRef = useRef(null);
  const turnRef = useRef(null);
  const whiteBlockRef = useRef(null);
  const blackBlockRef = useRef(null);
  const rulesButtonRef = useRef(null);
  const [activeIndicatorStyle, setActiveIndicatorStyle] = useState(null);

  const computeBarScale = () => {
    const outer = barOuterRef.current;
    const leftEl = leftRef.current;
    const rightEl = rightRef.current;
    if (!outer || !leftEl || !rightEl) return barScaleRef.current || 1;

    const available = outer.getBoundingClientRect().width;
    const currentScale = barScaleRef.current || 1;
    const inv = currentScale > 0 ? 1 / currentScale : 1;

    // Compute the bar's natural (unscaled) minimum width as:
    // left + HUD + right + gaps. This avoids relying on scrollWidth (which can be misleading with flex layouts).
    const leftW = leftEl.getBoundingClientRect().width * inv;
    const rightW = rightEl.getBoundingClientRect().width * inv;
    const hudW = 300; // target ~half width for the score HUD
    const gapPx = 12; // gap-x-3
    const breathingPx = 12;

    const needed = leftW + rightW + hudW + (gapPx * 2) + breathingPx;
    const scale = Math.max(0.6, Math.min(1, available / Math.max(1, needed)));

    barScaleRef.current = scale;
    setBarScale(scale);
    return scale;
  };

  const computeActiveIndicator = (scaleOverride) => {
    const hudEl = hudRef.current;
    const turnEl = turnRef.current;
    const whiteEl = whiteBlockRef.current;
    const blackEl = blackBlockRef.current;
    if (!hudEl || !turnEl || !whiteEl || !blackEl) return;

    const hudRect = hudEl.getBoundingClientRect();
    const turnRect = turnEl.getBoundingClientRect();
    const whiteRect = whiteEl.getBoundingClientRect();
    const blackRect = blackEl.getBoundingClientRect();

    // The entire bar may be scaled via transform. DOMRect values are in *screen pixels* (post-transform),
    // but our `left/width` styles are in *local pixels* (pre-transform). Convert accordingly.
    const scale = scaleOverride ?? barScaleRef.current ?? 1;
    const inv = scale > 0 ? 1 / scale : 1;

    // Match the old inset look (top-1/bottom-1/left-1 equivalent) in pixels.
    const insetPx = 4;
    const gapPx = 8; // space between highlight and the turn pill
    const padPx = 10; // extra padding around the highlighted block

    const leftInset = insetPx;
    const rightInset = insetPx;

    const turnLeft = Math.max(0, (turnRect.left - hudRect.left) * inv);
    const turnRight = Math.max(0, (turnRect.right - hudRect.left) * inv);
    const hudWidth = hudRect.width * inv;

    // Hard bounds to ensure we never cover the turn pill.
    const whiteMinLeft = leftInset;
    const whiteMaxRight = Math.max(whiteMinLeft, turnLeft - gapPx);
    const blackMinLeft = Math.min(hudWidth - rightInset, turnRight + gapPx);
    const blackMaxRight = hudWidth - rightInset;

    // Desired bounds based on the actual content block we’re highlighting.
    const relWhiteLeft = Math.max(0, (whiteRect.left - hudRect.left) * inv);
    const relWhiteRight = Math.max(0, (whiteRect.right - hudRect.left) * inv);
    const relBlackLeft = Math.max(0, (blackRect.left - hudRect.left) * inv);
    const relBlackRight = Math.max(0, (blackRect.right - hudRect.left) * inv);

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
    const scale = computeBarScale();
    computeActiveIndicator(scale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWhiteTurn, gameState.turnCount, showWinTotals]);

  useEffect(() => {
    const recompute = () => {
      const scale = computeBarScale();
      computeActiveIndicator(scale);
    };

    // Recompute on window resize/orientation changes.
    window.addEventListener('resize', recompute);

    // Also observe content/outer size changes (font load, logo render, button label changes, etc).
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => recompute());
      if (barOuterRef.current) ro.observe(barOuterRef.current);
      if (barContentRef.current) ro.observe(barContentRef.current);
    }

    // Initial tick in case refs fill after first paint.
    requestAnimationFrame(recompute);

    return () => {
      window.removeEventListener('resize', recompute);
      if (ro) ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="w-full shrink-0 p-2 z-20">
      <div ref={barOuterRef} className="w-full overflow-hidden flex justify-center">
        <div
          className="shrink-0 will-change-transform"
          style={{
            width: `${100 / (barScale || 1)}%`,
            transform: `scale(${barScale})`,
            transformOrigin: 'center',
          }}
        >
          <div ref={barContentRef} className="flex items-center w-full gap-x-3">
            {/* Left: Title */}
            <div ref={leftRef} className="flex-none">
              <div className="text-sm">
                <EclipseLogo />
              </div>
            </div>

            {/* Center: HUD */}
            <div className="flex-1 min-w-0 flex justify-center">
              <div
                ref={hudRef}
                className="relative w-[300px] flex items-center justify-between bg-black/40 backdrop-blur-md rounded-2xl border border-white/10 p-2 shadow-lg overflow-hidden"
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
                      {showWinTotals ? `${blackLabel} - ${gameState.scores?.black ?? 0}` : blackLabel}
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
            <div ref={rightRef} className="flex-none ml-auto inline-grid grid-cols-1 items-stretch gap-2 relative">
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
                portal
                anchorRef={rulesButtonRef}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StatusPanel;
