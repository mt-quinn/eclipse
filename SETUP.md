# Eclipse Game - Setup Instructions

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Run development server:**
   ```bash
   npm run dev
   ```

3. **Build for production:**
   ```bash
   npm run build
   ```

## Project Structure

```
eclipse-game/
├── src/
│   ├── components/          # React components
│   │   ├── GameBoard/       # Main game board with SVG
│   │   ├── GameLog/         # Game event log
│   │   ├── GameOverModal/   # End game modal
│   │   ├── StartScreen/     # Game mode selection
│   │   └── StatusPanel/     # Game status display
│   ├── constants/           # Game constants
│   ├── hooks/               # Custom React hooks
│   │   ├── useGameState.js  # Main game state management
│   │   └── useAI.js         # AI player logic
│   ├── styles/              # CSS files
│   │   ├── globals.css      # Global styles & glassmorphism
│   │   ├── animations.css   # Animation keyframes
│   │   └── components.css   # Component styles
│   ├── utils/               # Utility functions
│   │   ├── boardUtils.js    # Board position utilities
│   │   ├── gameLogic.js     # Core game rules
│   │   └── ai.js            # AI decision making
│   ├── App.jsx              # Main app component
│   └── main.jsx             # Entry point
├── index.html               # HTML template
├── package.json             # Dependencies
├── vite.config.js           # Vite configuration
└── vercel.json              # Vercel deployment config
```

## Features Implemented

✅ **Core Game Mechanics**
- Board rendering with 3 rings × 6 sectors
- Stone placement and capture system
- Charged stones system
- Lunar phase rotation
- Locked spaces system
- Win/draw detection

✅ **Game Modes**
- Human vs. Human (PvP)
- Human vs. AI (PvE) with 3 difficulty levels

✅ **UI/UX**
- Glassmorphism design system
- Mobile-optimized portrait layout
- Touch interactions
- Viewport locking (no scroll/zoom)
- Enhanced animations
- Responsive design

✅ **Game Features**
- Score tracking (persists across games)
- Game log with move history
- Status panel with real-time info
- Game over modal

## Mobile Optimization

The game is fully optimized for mobile portrait mode:
- Single-screen layout (no scrolling)
- Viewport locked (no zoom/scroll)
- Touch-optimized interactions
- Responsive sizing
- Performance optimized for modern mobile browsers

## Deployment to Vercel

1. Push your code to a Git repository
2. Connect the repository to Vercel
3. Vercel will automatically detect the Vite configuration
4. Deploy!

The `vercel.json` file is already configured for proper routing.

## Multiplayer (Future)

Multiplayer functionality is planned but not yet implemented. The structure is ready for integration with:
- PartyKit (recommended)
- Socket.io
- Firebase Realtime Database
- Or another real-time solution

## Development Notes

- The game uses React hooks for state management
- SVG is rendered dynamically for the board
- All animations use CSS keyframes
- Game state is managed in `useGameState` hook
- AI logic is separated into its own utility class

## Browser Support

- Modern browsers with ES6+ support
- Mobile browsers (iOS Safari, Chrome Mobile)
- SVG support required
- CSS animations support required

