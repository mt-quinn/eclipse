import { useEffect, useRef } from 'react';
import { PLAYERS } from '../../constants/gameConstants';

function PreviewIcon({ kind }) {
  // Simple, self-contained SVG previews that reuse existing CSS indicator classes
  // (indicator-charged-halo, indicator-capturable-reticle, indicator-capturable-tick, indicator-lock-clamp, etc.)
  const size = 48;
  const cx = 32;
  const cy = 32;

  const slotGradientId = `slotGradientLegend-${kind}`;
  const lockHatchId = `lockHatchLegend-${kind}`;

  const renderTicks = () => {
    const tickAngles = [0, 90, 180, 270];
    return tickAngles.map((deg) => {
      const rad = (deg * Math.PI) / 180;
      const r1 = 21;
      const r2 = 28;
      const x1 = cx + Math.cos(rad) * r1;
      const y1 = cy + Math.sin(rad) * r1;
      const x2 = cx + Math.cos(rad) * r2;
      const y2 = cy + Math.sin(rad) * r2;
      return (
        <line
          key={deg}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          className="indicator-capturable-tick"
        />
      );
    });
  };

  const SlotBase = () => (
    <>
      {/* bevel-ish slot */}
      <circle cx={cx} cy={cy} r="21" fill="rgba(0,0,0,0.22)" />
      <circle cx={cx} cy={cy} r="20" fill={`url(#${slotGradientId})`} stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
      <circle cx={cx} cy={cy} r="18.5" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="1" />
      <circle cx={cx} cy={cy} r="15.5" fill="rgba(0,0,0,0.22)" />
    </>
  );

  const StoneBase = ({ player }) => {
    const fill =
      player === PLAYERS.WHITE ? 'rgba(245,245,250,0.95)' : 'rgba(124,58,237,0.85)';
    const stroke =
      player === PLAYERS.WHITE ? 'rgba(220,220,235,0.9)' : 'rgba(200,170,255,0.75)';
    return (
      <>
        <circle cx={cx + 2} cy={cy + 2} r="15" fill="rgba(0,0,0,0.30)" />
        <circle cx={cx} cy={cy} r="15" fill={fill} stroke={stroke} strokeWidth="2" />
        <circle cx={cx - 3} cy={cy - 3} r="6" fill={player === PLAYERS.WHITE ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.25)'} />
      </>
    );
  };

  const LockSeal = ({ tint, stroke, both }) => (
    <>
      <circle cx={cx} cy={cy} r="20" fill={tint} stroke={stroke} strokeWidth="1.5" className={both ? 'indicator-lock-both' : 'indicator-lock-seal'} />
      <circle cx={cx} cy={cy} r="20" fill={`url(#${lockHatchId})`} opacity={both ? 0.35 : 0.25} />
      <text
        x={cx}
        y={cy + 1}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="13"
        fill={both ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.85)'}
        style={{ opacity: both ? 0.95 : 0.75, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.75))' }}
      >
        {both ? '⚠︎' : '🔒'}
      </text>
    </>
  );

  const ChargedHalo = () => <circle cx={cx} cy={cy} r="18" fill="none" className="indicator-charged-halo" />;

  const CapturableReticle = () => (
    <>
      <circle cx={cx} cy={cy} r="24" fill="none" className="indicator-capturable-reticle" />
      {renderTicks()}
    </>
  );

  const LockClamp = ({ stroke }) => (
    <>
      <circle cx={cx} cy={cy} r="19.5" fill="none" stroke={stroke} strokeWidth="2.5" className="indicator-lock-clamp" />
      <text
        x={cx}
        y={cy + 1}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="14"
        fill="rgba(255,255,255,0.95)"
        style={{ opacity: 1, filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))' }}
      >
        🔒
      </text>
    </>
  );

  // Lock tints to match current material language in GameBoard
  const lockWhiteTint = 'rgba(170, 210, 255, 0.12)';
  const lockWhiteStroke = 'rgba(200, 235, 255, 0.26)';
  const lockBlackTint = 'rgba(139, 92, 246, 0.22)';
  const lockBlackStroke = 'rgba(139, 92, 246, 0.48)';
  const lockBothTint = 'rgba(255, 170, 90, 0.18)';
  const lockBothStroke = 'rgba(255, 200, 150, 0.32)';

  const content = (() => {
    switch (kind) {
      case 'slot-open':
        return <SlotBase />;
      case 'slot-locked-white':
        return (
          <>
            <SlotBase />
            <LockSeal tint={lockWhiteTint} stroke={lockWhiteStroke} />
          </>
        );
      case 'slot-locked-black':
        return (
          <>
            <SlotBase />
            <LockSeal tint={lockBlackTint} stroke={lockBlackStroke} />
          </>
        );
      case 'slot-locked-both':
        return (
          <>
            <SlotBase />
            <LockSeal tint={lockBothTint} stroke={lockBothStroke} both />
          </>
        );
      case 'stone-white':
        return <StoneBase player={PLAYERS.WHITE} />;
      case 'stone-black':
        return <StoneBase player={PLAYERS.BLACK} />;
      case 'stone-charged':
        return (
          <>
            <StoneBase player={PLAYERS.WHITE} />
            <ChargedHalo />
          </>
        );
      case 'stone-capturable':
        return (
          <>
            <StoneBase player={PLAYERS.BLACK} />
            <CapturableReticle />
          </>
        );
      case 'stone-charged-capturable':
        return (
          <>
            <StoneBase player={PLAYERS.BLACK} />
            <ChargedHalo />
            <CapturableReticle />
          </>
        );
      case 'stone-occupied-locked-other':
        return (
          <>
            <StoneBase player={PLAYERS.WHITE} />
            <LockClamp stroke={lockBlackStroke} />
          </>
        );
      case 'stone-occupied-locked-other-charged-capturable':
        return (
          <>
            <StoneBase player={PLAYERS.BLACK} />
            <LockClamp stroke={lockWhiteStroke} />
            <ChargedHalo />
            <CapturableReticle />
          </>
        );
      default:
        return <SlotBase />;
    }
  })();

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0">
      <defs>
        <radialGradient id={slotGradientId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="rgba(0,0,0,0.55)" />
          <stop offset="55%" stopColor="rgba(0,0,0,0.22)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.07)" />
        </radialGradient>
        <pattern id={lockHatchId} patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(25)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255,255,255,0.10)" strokeWidth="2" />
        </pattern>
      </defs>
      {content}
    </svg>
  );
}

const LEGEND_ITEMS = [
  { kind: 'slot-locked-white', label: 'Locked to White' },
  { kind: 'slot-locked-black', label: 'Locked to Black' },
  { kind: 'slot-locked-both', label: 'Locked to both players' },
  { kind: 'stone-charged', label: 'Charged' },
  { kind: 'stone-capturable', label: 'Capturable' },
  { kind: 'stone-occupied-locked-other', label: 'Occupied + locked to opponent' },
];

export default function LegendModal({ open, onClose, ignoreRefs = [] }) {
  const panelRef = useRef(null);

  // Allow closing without blocking board interaction.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Close when clicking/tapping anywhere outside the panel.
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      const panel = panelRef.current;
      if (!panel) return;
      // If the click is on an ignored element (e.g. the Legend button), don't close.
      for (const ref of ignoreRefs) {
        const el = ref?.current;
        if (el && el.contains(e.target)) return;
      }
      if (!panel.contains(e.target)) {
        onClose();
      }
    };
    // Capture phase so we can close without interfering with underlying board handlers.
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, onClose, ignoreRefs]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-40 pointer-events-none">
      {/* Compact reference panel (no backdrop blur/dim; board remains readable and interactive) */}
      <div ref={panelRef} className="absolute left-2 top-12 w-[260px] max-w-[70vw] max-h-[60vh] glass rounded-2xl border border-white/10 shadow-2xl p-2 pointer-events-auto overflow-y-auto">
        <div className="flex flex-col gap-1">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.kind} className="flex items-center gap-2 py-1">
              <PreviewIcon kind={item.kind} />
              <div className="text-[12px] text-white/85 leading-tight">
                {item.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


