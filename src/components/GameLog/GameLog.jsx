import { useRef, useEffect, useState } from 'react';
import { posToDisplayFormat, displayFormatToPos } from '../../utils/boardUtils';
// import './GameLog.css'; // Removed

function GameLog({
  gameState,
  onCoordinateHighlight,
  showCoordinates: externalShowCoordinates,
  onShowCoordinatesChange,
  onlineInfo = null, // { roomCode, seat, roster, connected, debug }
  blackLabel = 'Black',
}) {
  const logRef = useRef(null);
  const [showCoordinates, setShowCoordinates] = useState(externalShowCoordinates || false);
  const [highlightedCoord, setHighlightedCoord] = useState(null);

  // Sync with external state if provided
  useEffect(() => {
    if (externalShowCoordinates !== undefined) {
      setShowCoordinates(externalShowCoordinates);
    }
  }, [externalShowCoordinates]);

  useEffect(() => {
    // Auto-scroll to bottom
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [gameState.moveHistory]);

  const handleToggleCoordinates = (checked) => {
    setShowCoordinates(checked);
    if (onShowCoordinatesChange) {
      onShowCoordinatesChange(checked);
    }
  };

  // ... (Coordinate handling logic remains distinct, but styles change)
  const handleCoordinateHover = (coord) => {
    const pos = displayFormatToPos(coord);
    if (pos) {
      setHighlightedCoord(coord);
      if (onCoordinateHighlight) {
        onCoordinateHighlight(pos);
      }
    }
  };

  const handleCoordinateLeave = () => {
    setHighlightedCoord(null);
    if (onCoordinateHighlight) {
      onCoordinateHighlight(null);
    }
  };

  const handleCoordinateClick = (coord) => {
    if (!showCoordinates) handleToggleCoordinates(true);
    const pos = displayFormatToPos(coord);
    if (pos && onCoordinateHighlight) {
      onCoordinateHighlight(pos);
      setTimeout(() => {
        setHighlightedCoord(null);
        if (onCoordinateHighlight) onCoordinateHighlight(null);
      }, 2000);
    }
  };

  const parseMessageWithCoordinates = (message) => {
    // ... (Logic same as before, omitted for brevity in thought but included in replacement)
    const coordPattern = /R[1-3]S[1-6]/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = coordPattern.exec(message)) !== null) {
      if (match.index > lastIndex) {
        parts.push({
          type: 'text',
          content: message.slice(lastIndex, match.index),
        });
      }
      parts.push({
        type: 'coordinate',
        content: match[0],
        pos: displayFormatToPos(match[0]),
      });
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < message.length) {
      parts.push({
        type: 'text',
        content: message.slice(lastIndex),
      });
    }
    if (parts.length === 0) {
      parts.push({
        type: 'text',
        content: message,
      });
    }
    return parts;
  };

  return (
    <div className="shrink-0 max-h-32 min-h-[80px]">
      <div className="w-full h-full flex gap-2">
        {/* Left panel: System Log */}
        <div className="flex-1 min-w-0 p-3 flex flex-col bg-black/30 backdrop-blur-md rounded-xl border border-white/5 shadow-inner">
          <div className="flex items-center gap-3 mb-2 px-1">
            <h3 className="text-xs font-bold text-white/50 uppercase tracking-widest">System Log</h3>
            <label className="flex items-center gap-2 cursor-pointer group select-none">
              <div className={`w-3 h-3 rounded-full border border-white/20 transition-colors ${showCoordinates ? 'bg-eclipse-accent border-eclipse-accent' : 'bg-transparent group-hover:border-white/40'}`}>
                {showCoordinates && <div className="w-full h-full flex items-center justify-center text-[8px] text-white">✓</div>}
              </div>
              <input
                type="checkbox"
                checked={showCoordinates}
                onChange={(e) => handleToggleCoordinates(e.target.checked)}
                className="hidden"
              />
              <span className="text-[10px] text-white/40 font-medium group-hover:text-white/60 transition-colors">Coordinates</span>
            </label>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent pr-2 select-text" ref={logRef}>
            {gameState.moveHistory.length === 0 && (
              <div className="text-xs text-white/30 italic px-2">
                Game started. {gameState.currentPlayer === 'white' ? 'White' : blackLabel} plays first.
              </div>
            )}
            {gameState.moveHistory.map((move, index) => {
              const playerName = move.player === 'white' ? 'White' : blackLabel;
              const coord = posToDisplayFormat(move.positions[0]);

              let message = '';
              const isWhite = move.player === 'white';
              const borderColor = isWhite ? 'border-l-white' : 'border-l-eclipse-accent'; // Using eclipse-accent for black/purple

              // Custom styles for entry
              let entryBaseClass = `text-[11px] py-1 px-2 border-l-2 rounded-r bg-white/5 ${borderColor}`;

              if (move.type === 'place') {
                message = `${playerName} placed a stone at ${coord}`;
              } else if (move.type === 'capture') {
                message = `${playerName} captured stone at ${coord}`;
                entryBaseClass = `text-[11px] py-1 px-2 border-l-2 rounded-r bg-eclipse-highlight/10 border-l-eclipse-highlight text-eclipse-highlight`;
              }

              const messageParts = parseMessageWithCoordinates(message);

              return (
                <div key={index} className={entryBaseClass}>
                  {messageParts.map((part, partIndex) => {
                    if (part.type === 'coordinate') {
                      return (
                        <span
                          key={partIndex}
                          className={`cursor-pointer text-eclipse-highlight underline decoration-eclipse-highlight/80 hover:decoration-eclipse-highlight hover:text-eclipse-highlight transition-all px-0.5 rounded ${highlightedCoord === part.content ? 'bg-eclipse-highlight/15' : ''}`}
                          onMouseEnter={() => handleCoordinateHover(part.content)}
                          onMouseLeave={handleCoordinateLeave}
                          onTouchStart={(e) => {
                            e.preventDefault();
                            handleCoordinateClick(part.content);
                          }}
                          onClick={() => handleCoordinateClick(part.content)}
                        >
                          {part.content}
                        </span>
                      );
                    }
                    return <span key={partIndex} className="opacity-90">{part.content}</span>;
                  })}
                </div>
              );
            })}
            {gameState.lunarPhase !== null && gameState.turnCount > 0 && (
              <div className="text-[10px] py-1 px-2 border-l-2 border-l-eclipse-gold bg-eclipse-gold/5 text-eclipse-gold/80 rounded-r">
                Lunar Phase rotated to sector {gameState.lunarPhase + 1}
              </div>
            )}
          </div>
        </div>

        {/* Right panel: Network */}
        {onlineInfo?.roomCode && (
          <div className="flex-1 min-w-0 p-3 flex flex-col bg-black/30 backdrop-blur-md rounded-xl border border-white/5 shadow-inner">
            <div className="flex items-center gap-3 mb-2 px-1">
              <h3 className="text-xs font-bold text-white/50 uppercase tracking-widest">Network</h3>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent select-text">
              <div className="grid grid-cols-[auto,1fr] gap-x-2 gap-y-1 text-[10px] leading-snug">
                <div className="text-white/40 font-black uppercase tracking-[0.12em]">Room</div>
                <div className="text-white/85 font-black tracking-[0.14em] min-w-0 break-words">{onlineInfo.roomCode}</div>

                <div className="text-white/40 font-black uppercase tracking-[0.12em]">Seat</div>
                <div className="text-white/70 font-semibold min-w-0 break-words">{onlineInfo.seat || 'connecting'}</div>

                <div className="text-white/40 font-black uppercase tracking-[0.12em]">Turn</div>
                <div className="text-white/70 font-semibold min-w-0 break-words">{gameState.currentPlayer}</div>

                <div className="text-white/40 font-black uppercase tracking-[0.12em]">White</div>
                <div className="text-white/70 font-semibold min-w-0 break-words">
                  {onlineInfo.roster?.white?.name
                    ? `${onlineInfo.roster.white.name}${onlineInfo.roster.white.connected ? '' : ' (offline)'}`
                    : '—'}
                </div>

                <div className="text-white/40 font-black uppercase tracking-[0.12em]">Black</div>
                <div className="text-white/70 font-semibold min-w-0 break-words">
                  {onlineInfo.roster?.black?.name
                    ? `${onlineInfo.roster.black.name}${onlineInfo.roster.black.connected ? '' : ' (offline)'}`
                    : 'waiting…'}
                </div>

                <div className="text-white/40 font-black uppercase tracking-[0.12em]">Conn</div>
                <div className="text-white/55 font-semibold min-w-0 break-words">
                  {onlineInfo.connected ? 'connected' : 'connecting…'}
                </div>

                {onlineInfo.clientId && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">CID</div>
                    <div className="text-white/55 font-semibold min-w-0 break-words">{onlineInfo.clientId}</div>
                  </>
                )}

                {onlineInfo.debug?.lastType && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">Last</div>
                    <div className="text-white/55 font-semibold min-w-0 break-words">
                      {onlineInfo.debug.lastType}
                      {onlineInfo.debug.lastSnapshotVersion !== null ? ` (${onlineInfo.debug.lastSnapshotVersion})` : ''}
                    </div>
                  </>
                )}

                {onlineInfo.debug?.lastSentType && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">Sent</div>
                    <div className="text-white/55 font-semibold min-w-0 break-words">
                      {onlineInfo.debug.lastSentType}
                      {onlineInfo.debug.lastSentOk === false ? ' (FAILED)' : ''}
                    </div>
                  </>
                )}

                {typeof onlineInfo.debug?.sentCount === 'number' && typeof onlineInfo.debug?.recvCount === 'number' && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">Count</div>
                    <div className="text-white/55 font-semibold min-w-0 break-words">
                      tx {onlineInfo.debug.sentCount} / rx {onlineInfo.debug.recvCount}
                    </div>
                  </>
                )}

                {onlineInfo.debug?.lastAckVersion !== null && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">Ack</div>
                    <div className="text-white/55 font-semibold min-w-0 break-words">
                      {onlineInfo.debug.lastAckVersion}
                    </div>
                  </>
                )}

                {onlineInfo.debug?.lastReject && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">Reject</div>
                    <div className="text-white/55 font-semibold min-w-0 break-words">
                      {onlineInfo.debug.lastReject.reason} (base {String(onlineInfo.debug.lastReject.baseVersion)} vs cur{' '}
                      {String(onlineInfo.debug.lastReject.currentVersion)})
                    </div>
                  </>
                )}

                {onlineInfo.debug?.lastParseError && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">Parse</div>
                    <div className="text-eclipse-highlight font-semibold min-w-0 break-words">
                      {onlineInfo.debug.lastParseError}
                    </div>
                  </>
                )}

                {onlineInfo.debug?.lastCloseCode && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">Close</div>
                    <div className="text-white/55 font-semibold min-w-0 break-words">
                      {onlineInfo.debug.lastCloseCode}
                      {onlineInfo.debug.lastCloseReason ? ` (${onlineInfo.debug.lastCloseReason})` : ''}
                    </div>
                  </>
                )}

                {onlineInfo.debug?.lastServerError && (
                  <>
                    <div className="text-white/40 font-black uppercase tracking-[0.12em]">Err</div>
                    <div className="text-eclipse-highlight font-semibold min-w-0 break-words">
                      {onlineInfo.debug.lastServerError.code}
                      {onlineInfo.debug.lastServerError.detail ? `: ${onlineInfo.debug.lastServerError.detail}` : ''}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default GameLog;
