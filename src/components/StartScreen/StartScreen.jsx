import './StartScreen.css';

function StartScreen({ onStartGame, aiDifficulty, onDifficultyChange }) {
  return (
    <div className="start-screen">
      <div className="start-content glass-strong">
        <h1 className="start-title">ECLIPSE</h1>
        <div className="game-rules glass">
          <p><strong>Objective:</strong> Complete any ring with 6 stones of your color.</p>
          <p><strong>Placement:</strong> Place one stone per turn on any empty node.</p>
          <p><strong>Charging:</strong> The Lunar Phase charges stones in its sector.</p>
          <p><strong>Capturing:</strong> Use 3 charged stones to capture adjacent opponent stones.</p>
          <p><strong>Locking:</strong> Captured positions lock until the Lunar Phase unlocks them.</p>
          <p><strong>Rotation:</strong> Lunar Phase rotates every 2 turns (or every turn if someone is skipped).</p>
        </div>
        <div className="mode-buttons">
          <button 
            className="btn btn-primary mode-button"
            onClick={() => onStartGame('pvp')}
          >
            Human vs. Human
          </button>
          <div>
            <button 
              className="btn btn-primary mode-button"
              onClick={() => onStartGame('pve', aiDifficulty)}
            >
              Play vs. AI
            </button>
            <select 
              className="difficulty-select"
              value={aiDifficulty}
              onChange={(e) => onDifficultyChange(parseInt(e.target.value))}
            >
              <option value={1}>Easy</option>
              <option value={2}>Medium</option>
              <option value={3}>Hard</option>
            </select>
          </div>
          <button 
            className="btn mode-button"
            onClick={() => onStartGame('online')}
            disabled
            title="Coming soon"
          >
            Online Multiplayer
          </button>
        </div>
      </div>
    </div>
  );
}

export default StartScreen;

