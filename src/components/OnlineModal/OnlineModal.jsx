import { useEffect, useMemo, useRef, useState } from 'react';

function makeRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export default function OnlineModal({
  open,
  onClose,
  ignoreRefs = [],
  defaultName = '',
  onlineHost = '',
  envOnlineHost = '',
  onSetOnlineHost,
  onJoin, // ({ name, roomCode, intent })
}) {
  const panelRef = useRef(null);
  const [name, setName] = useState(defaultName);
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState(null);
  const [hostDraft, setHostDraft] = useState(onlineHost || '');

  const normalizedRoom = useMemo(() => (roomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10), [roomCode]);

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
      for (const ref of ignoreRefs) {
        const el = ref?.current;
        if (el && el.contains(e.target)) return;
      }
      if (!panel.contains(e.target)) onClose?.();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, onClose, ignoreRefs]);

  if (!open) return null;

  const resolvedHost = (onlineHost || '').trim();

  const ensureName = () => {
    const n = (name || '').trim().slice(0, 18);
    if (!n) {
      setError('Please enter a username.');
      return null;
    }
    return n;
  };

  const doJoin = () => {
    if (!resolvedHost) {
      setError('Please set the PartyKit host first.');
      return;
    }
    const n = ensureName();
    if (!n) return;
    if (!normalizedRoom) {
      setError('Please enter a room code.');
      return;
    }
    setError(null);
    try {
      localStorage.setItem('eclipse.playerName', n);
    } catch {
      // ignore
    }
    onJoin?.({ name: n, roomCode: normalizedRoom, intent: 'join' });
  };

  const doHost = () => {
    if (!resolvedHost) {
      setError('Please set the PartyKit host first.');
      return;
    }
    const n = ensureName();
    if (!n) return;
    const rc = makeRoomCode();
    setRoomCode(rc);
    setError(null);
    try {
      localStorage.setItem('eclipse.playerName', n);
    } catch {
      // ignore
    }
    try {
      navigator?.clipboard?.writeText?.(rc);
    } catch {
      // ignore
    }
    onJoin?.({ name: n, roomCode: rc, intent: 'host' });
  };

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      <div
        ref={panelRef}
        className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] max-w-[92vw] max-h-[80vh] overflow-y-auto glass rounded-2xl border border-white/10 shadow-2xl p-4"
      >
      <div className="text-[10px] font-black tracking-[0.18em] text-white/60 uppercase mb-3 select-none text-center">
        Online Multiplayer
      </div>

      <div className="space-y-3">
        <div className="bg-black/25 border border-white/10 rounded-xl p-2">
          <div className="text-[10px] font-black tracking-[0.14em] uppercase text-white/60">PartyKit Host</div>
          <div className="mt-1 flex items-stretch gap-2">
            <input
              type="text"
              value={hostDraft}
              placeholder="https://your-app.partykit.dev"
              inputMode="url"
              autoComplete="off"
              className="min-w-0 flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded-xl text-[14px] leading-5 text-white/90 placeholder:text-white/25 focus:outline-none focus:border-white/25"
              onChange={(e) => setHostDraft(e.currentTarget.value)}
              onFocus={(e) => {
                const x = window.scrollX;
                const y = window.scrollY;
                void e.currentTarget.offsetHeight;
                requestAnimationFrame(() => window.scrollTo(x, y));
              }}
            />
            <button
              className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-[11px] font-black uppercase tracking-[0.16em] text-white/80 transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
              type="button"
              onClick={() => {
                const next = (hostDraft || '').trim();
                onSetOnlineHost?.(next);
                setError(null);
              }}
            >
              Set
            </button>
          </div>
          <div className="mt-1 text-[10px] text-white/40">
            Using: <span className="font-semibold text-white/70">{resolvedHost || '—'}</span>
          </div>
          <div className="mt-0.5 text-[10px] text-white/30">
            Env: <span className="font-semibold text-white/50">{(envOnlineHost || '').trim() || '—'}</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] font-black tracking-[0.16em] text-white/55 uppercase mb-2 select-none">
            Username
          </div>
          <div className="flex items-stretch gap-2">
            <input
              type="text"
              value={name}
              maxLength={18}
              placeholder="Player"
              inputMode="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-w-0 flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded-xl text-[16px] leading-5 sm:text-sm sm:leading-5 text-white/90 placeholder:text-white/30 focus:outline-none focus:border-white/25"
              onChange={(e) => setName(e.currentTarget.value)}
              onFocus={(e) => {
                const x = window.scrollX;
                const y = window.scrollY;
                void e.currentTarget.offsetHeight;
                requestAnimationFrame(() => window.scrollTo(x, y));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') doHost();
              }}
            />
            <button
              className="px-3 py-2 bg-gradient-to-r from-eclipse-accent to-purple-800 hover:from-purple-500 hover:to-purple-700 rounded-xl border border-white/10 shadow-lg hover:shadow-purple-500/30 text-[12px] font-black uppercase tracking-[0.18em] text-white transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
              onClick={doHost}
              type="button"
            >
              Host
            </button>
          </div>
          <div className="mt-2 text-[11px] text-white/40 text-center">
            Host generates a code if empty and copies it to your clipboard.
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <div className="text-[10px] font-black tracking-[0.16em] text-white/55 uppercase mb-2 select-none">
              Room Code
            </div>
          </div>
          <div className="flex items-stretch gap-2">
            <input
              type="text"
              value={roomCode}
              maxLength={10}
              placeholder="NOT FOR HOSTS"
              inputMode="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="min-w-0 flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded-xl text-[16px] leading-5 sm:text-sm sm:leading-5 text-white/90 placeholder:text-white/30 focus:outline-none focus:border-white/25 tracking-[0.22em] font-black uppercase text-center"
              onChange={(e) => setRoomCode(e.currentTarget.value.toUpperCase())}
              onFocus={(e) => {
                const x = window.scrollX;
                const y = window.scrollY;
                void e.currentTarget.offsetHeight;
                requestAnimationFrame(() => window.scrollTo(x, y));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') doJoin();
              }}
            />
            <button
              className="px-3 py-2 bg-gradient-to-r from-eclipse-accent to-purple-800 hover:from-purple-500 hover:to-purple-700 rounded-xl border border-white/10 shadow-lg hover:shadow-purple-500/30 text-[12px] font-black uppercase tracking-[0.18em] text-white transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
              onClick={doJoin}
              type="button"
            >
              Join
            </button>
          </div>
          <div className="mt-2 text-[11px] text-white/40 text-center">
            Use the same code on both devices.
          </div>
        </div>

        {error && <div className="text-[11px] text-red-300 text-center font-semibold">{error}</div>}

        <div className="flex justify-center pt-1">
          <button
            className="px-5 py-3 text-[13px] font-black uppercase tracking-[0.18em] text-white/70 bg-white/5 hover:bg-white/10 rounded-2xl border border-white/10 transition-all duration-200 active:scale-[0.98]"
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}


