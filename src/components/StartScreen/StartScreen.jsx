import { useRef, useState } from 'react';
import EclipseLogo from '../EclipseLogo/EclipseLogo';
import RulesModal from '../RulesModal/RulesModal';
import OnlineModal from '../OnlineModal/OnlineModal';

function StartScreen({ onStartGame, aiDifficulty, onDifficultyChange, aiName, onlineHost, envOnlineHost, onSetOnlineHost }) {
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const howToPlayBtnRef = useRef(null);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const onlineBtnRef = useRef(null);

  const defaultPlayerName = (() => {
    try {
      return localStorage.getItem('eclipse.playerName') || '';
    } catch {
      return '';
    }
  })();

  const safeAiName = (aiName || 'AI').trim().slice(0, 10);
  const showCustomAiName = safeAiName && safeAiName.toLowerCase() !== 'ai';
  const playAiLabel = showCustomAiName ? `Play vs. ${safeAiName}` : 'Play vs. AI';

  return (
    <div className="w-full h-screen flex items-center justify-center bg-eclipse-bg p-6 relative overflow-hidden">
      {/* Background Elements */}
      <div className="absolute top-[-20%] left-[-20%] w-[70%] h-[70%] bg-eclipse-accent/10 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-20%] w-[70%] h-[70%] bg-eclipse-highlight/5 blur-[120px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md glass rounded-3xl z-10 flex flex-col items-center animate-fade-in border border-white/10 shadow-2xl px-7 py-8">
        <div className="w-full flex flex-col items-center gap-2 mb-7">
          <div className="text-5xl font-bold bg-gradient-to-r from-white via-eclipse-text to-eclipse-accent bg-clip-text text-transparent tracking-tighter drop-shadow-lg text-center">
            <EclipseLogo className="tracking-tighter" />
          </div>
          <div className="text-[12px] text-white/45 font-semibold tracking-[0.24em] uppercase text-center select-none">
            Strategic Lunar Puzzle
          </div>
        </div>

        <div className="w-full flex flex-col gap-3">
          {/* Primary row: Play vs AI + difficulty (inline like before) */}
          <div className="flex gap-2">
            <button
              className="flex-1 py-4 text-lg font-semibold bg-gradient-to-r from-eclipse-accent to-purple-800 hover:from-purple-500 hover:to-purple-700 text-white rounded-2xl shadow-lg hover:shadow-purple-500/30 hover:-translate-y-0.5 transition-all duration-200 active:translate-y-0 border border-white/10"
              onClick={() => onStartGame('pve', aiDifficulty)}
            >
              {playAiLabel}
            </button>
            <div className="relative w-[38%] min-w-[132px]">
              <select
                className="w-full h-full appearance-none bg-black/35 text-white text-center font-semibold rounded-2xl border border-white/10 focus:outline-none focus:border-eclipse-accent cursor-pointer px-2"
                value={aiDifficulty}
                onChange={(e) => onDifficultyChange(parseInt(e.target.value))}
              >
                <option value={1}>Easy</option>
                <option value={2}>Medium</option>
                <option value={3}>Hard</option>
              </select>
              <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-white/55 text-xs">
                ▼
              </div>
            </div>
          </div>

          {/* Secondary: Local Multiplayer */}
          <button
            className="w-full py-4 text-lg font-semibold bg-gradient-to-r from-eclipse-accent to-purple-800 hover:from-purple-500 hover:to-purple-700 text-white rounded-2xl shadow-lg hover:shadow-purple-500/30 hover:-translate-y-0.5 transition-all duration-200 active:translate-y-0 border border-white/10"
            onClick={() => onStartGame('pvp')}
          >
            Local Multiplayer
          </button>

          {/* Tertiary (kept): Online */}
          <div className="relative w-full">
            <button
              ref={onlineBtnRef}
              className="w-full py-4 text-lg font-semibold bg-gradient-to-r from-eclipse-accent to-purple-800 hover:from-purple-500 hover:to-purple-700 text-white rounded-2xl shadow-lg hover:shadow-purple-500/30 hover:-translate-y-0.5 transition-all duration-200 active:translate-y-0 border border-white/10"
              onClick={() => setOnlineOpen((v) => !v)}
            >
              Online Multiplayer
            </button>

            <OnlineModal
              open={onlineOpen}
              onClose={() => setOnlineOpen(false)}
              ignoreRefs={[onlineBtnRef]}
              defaultName={defaultPlayerName}
              onlineHost={onlineHost}
              envOnlineHost={envOnlineHost}
              onSetOnlineHost={onSetOnlineHost}
              onJoin={({ name, roomCode, intent }) => {
                setOnlineOpen(false);
                onStartGame?.('online', { name, roomCode, intent });
              }}
            />
          </div>

          {/* How to Play */}
          <div className="relative w-full">
            <button
              ref={howToPlayBtnRef}
              className="w-full py-3 text-[13px] font-black uppercase tracking-[0.18em] text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 rounded-2xl border border-white/15 shadow-lg hover:shadow-sky-500/25 hover:-translate-y-0.5 transition-all duration-200 active:translate-y-0"
              onClick={() => setHowToPlayOpen((v) => !v)}
            >
              How to Play
            </button>
            <RulesModal
              open={howToPlayOpen}
              onClose={() => setHowToPlayOpen(false)}
              ignoreRefs={[howToPlayBtnRef]}
              showAiNameControls={false}
              heading="How to Play"
              // Open upward + constrain height so it always fits within the viewport.
              panelClassName="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-[340px] max-w-[90vw] max-h-[70vh] overflow-y-auto glass rounded-2xl border border-white/10 shadow-2xl p-3 z-40"
              panelStyle={{ backgroundColor: 'rgba(18, 24, 45, 0.92)' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default StartScreen;

