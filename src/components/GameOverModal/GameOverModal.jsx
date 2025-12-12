import './GameOverModal.css';

function GameOverModal({ winner, onNewGame }) {
  const title = winner 
    ? `${winner.charAt(0).toUpperCase() + winner.slice(1)} Wins!`
    : 'Game Over - Draw';
  
  const message = winner
    ? `${winner.charAt(0).toUpperCase() + winner.slice(1)} has caused an Eclipse around one of the rings.`
    : 'The game has ended in a draw. No valid moves remain for either player.';

  return (
    <div className="modal-overlay">
      <div className="modal-content glass-strong">
        <h2 className={`modal-title ${winner ? `player-${winner}` : ''}`}>
          {title}
        </h2>
        <p className="modal-message">{message}</p>
        <div className="modal-buttons">
          <button className="btn btn-primary" onClick={onNewGame}>
            New Game
          </button>
        </div>
      </div>
    </div>
  );
}

export default GameOverModal;

