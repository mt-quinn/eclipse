import { useEffect, useRef, useState } from 'react';
import RulesContent from '../RulesContent/RulesContent';

export default function RulesModal({
  open,
  onClose,
  ignoreRefs = [],
  aiName,
  onAiNameChange,
  showAiNameControls = true,
  heading = 'Rules',
  panelClassName,
  panelStyle,
}) {
  const panelRef = useRef(null);
  const [aiNameDraft, setAiNameDraft] = useState('');
  const [aiNameFeedback, setAiNameFeedback] = useState(null);
  const feedbackTimerRef = useRef(null);

  // Esc to close
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Click/tap outside to close (but ignore clicks on specific refs like the Rules button)
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      const panel = panelRef.current;
      if (!panel) return;
      for (const ref of ignoreRefs) {
        const el = ref?.current;
        if (el && el.contains(e.target)) return;
      }
      if (!panel.contains(e.target)) onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, onClose, ignoreRefs]);

  if (!open) return null;

  const handleSetAiName = (value) => {
    const next = (value ?? '').trim().slice(0, 10);
    if (!next) return;
    onAiNameChange?.(next);
    setAiNameDraft('');
    setAiNameFeedback(`Name set to “${next}”.`);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setAiNameFeedback(null), 1600);
  };

  const panelClasses =
    panelClassName ??
    'absolute right-0 top-full mt-2 w-[320px] max-w-[85vw] glass rounded-2xl border border-white/10 shadow-2xl p-3 z-40';

  return (
    <div
      ref={panelRef}
      className={panelClasses}
      style={panelStyle}
    >
      {showAiNameControls && typeof onAiNameChange === 'function' && (
        <div className="mb-3">
          <div className="text-[10px] font-black tracking-[0.16em] text-white/55 uppercase mb-2 select-none">
            AI Name
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={aiNameDraft}
                maxLength={10}
                placeholder={aiName || 'AI'}
                inputMode="text"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full px-3 pr-14 py-2 bg-black/30 border border-white/10 rounded-xl text-[16px] leading-5 sm:text-sm sm:leading-5 text-white/90 placeholder:text-white/30 focus:outline-none focus:border-white/25"
                onChange={(e) => setAiNameDraft(e.currentTarget.value)}
                onFocus={(e) => {
                  // Mobile Safari can attempt to scroll/zoom when focusing inputs.
                  // Keep the viewport anchored by restoring scroll position immediately.
                  const x = window.scrollX;
                  const y = window.scrollY;
                  void e.currentTarget.offsetHeight; // force layout
                  requestAnimationFrame(() => window.scrollTo(x, y));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSetAiName(e.currentTarget.value);
                }}
              />
              <div className="absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-white/35 select-none pointer-events-none tabular-nums">
                {aiNameDraft.length}/10
              </div>
            </div>
            <button
              className="px-3 py-2 bg-eclipse-card hover:bg-white/10 border border-white/10 rounded-xl text-[11px] font-bold uppercase tracking-wide text-white transition-all active:scale-95 shadow-lg whitespace-nowrap"
              onClick={() => handleSetAiName(aiNameDraft)}
            >
              Set
            </button>
          </div>
          {aiNameFeedback && (
            <div className="mt-1 text-[11px] text-eclipse-highlight/90 font-semibold">
              {aiNameFeedback}
            </div>
          )}
        </div>
      )}

      <div className="text-[10px] font-black tracking-[0.18em] text-white/60 uppercase mb-2 select-none">
        {heading}
      </div>
      <RulesContent />
    </div>
  );
}


