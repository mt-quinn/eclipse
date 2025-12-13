export default function RulesContent() {
  return (
    <div className="space-y-3 text-sm text-gray-300 leading-relaxed font-light">
      <p><strong className="text-eclipse-gold">Objective:</strong> Complete any ring with 6 stones of your color.</p>
      <p><strong className="text-eclipse-highlight">Placement:</strong> Place one stone per turn on any empty node.</p>
      <p><strong className="text-eclipse-accent">Charging:</strong> The Lunar Phase charges stones in its sector.</p>
      <p><strong className="text-white">Capturing:</strong> Use 3 charged stones to capture adjacent opponent stones.</p>
      <p><strong className="text-gray-400">Locking:</strong> Captured positions lock until the Lunar Phase unlocks them.</p>
      <p><strong className="text-gray-400">Rotation:</strong> The Lunar Phase rotates after each player has taken a turn.</p>
    </div>
  );
}


