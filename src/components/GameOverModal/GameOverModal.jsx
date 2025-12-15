import { useEffect, useRef } from 'react';

function GameOverModal({ winner, open, onClose, onPlayAgain, blackLabel = 'Black' }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      const panel = panelRef.current;
      if (!panel) return;
      if (!panel.contains(e.target)) onClose?.();
    };
    // Capture phase so we don't block board interaction (similar to Legend).
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const winnerName = winner === 'black' ? blackLabel : winner ? `${winner.charAt(0).toUpperCase() + winner.slice(1)}` : '';
  const title = winner ? `${winnerName} Wins!` : 'Game Over - Draw';
  const message = winner
    ? `${winnerName} has caused an Eclipse around one of the rings.`
    : 'The game has ended in a draw. No valid moves remain for either player.';

  const isWhite = winner === 'white';
  const isBlack = winner === 'black';

  return (
    <div className="fixed inset-0 z-40 pointer-events-none">
      <div
        ref={panelRef}
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] max-w-[85vw] glass rounded-2xl border border-white/10 shadow-2xl p-4 pointer-events-auto relative"
      >
        <div className={`w-full h-1.5 rounded-full mb-3 ${isWhite ? 'bg-white/70' : isBlack ? 'bg-eclipse-accent/70' : 'bg-gray-500/60'} shadow-[0_0_18px_rgba(255,255,255,0.12)]`} />

        <button
          type="button"
          aria-label="Close"
          // Positioned below the color bar without taking up layout space.
          className="absolute right-3 top-[28px] w-9 h-9 flex items-center justify-center rounded-xl bg-black/25 hover:bg-black/35 border border-white/10 text-white/75 hover:text-white transition-all active:scale-95 shadow-lg"
          onClick={onClose}
        >
          <span className="text-lg leading-none font-black">×</span>
        </button>

        <div className={`text-xl font-black mb-2 text-center ${isWhite ? 'text-white' : isBlack ? 'text-eclipse-accent' : 'text-gray-200'}`}>
          {title}
        </div>
        <div className="text-sm text-white/70 text-center leading-relaxed mb-4">
          {message}
        </div>

        <div className="flex justify-center">
          <button
            className="px-6 py-3 bg-eclipse-card hover:bg-white/10 border border-white/10 rounded-xl text-[11px] font-bold uppercase tracking-wide text-white transition-all active:scale-95 shadow-lg whitespace-nowrap"
            onClick={onPlayAgain}
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
}

export default GameOverModal;

