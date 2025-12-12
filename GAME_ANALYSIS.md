# Eclipse Game - Comprehensive Analysis

## Executive Summary

Eclipse is a strategic PvP and PvAI puzzle game built as a single HTML file. The game features a circular board with three concentric rings and six sectors, creating 18 playable positions. Players compete to complete a full ring of their stones while managing a lunar phase mechanic that charges stones and unlocks captured positions.

---

## Game Board Structure

### Physical Layout
- **Board Type**: Circular SVG-based board (600x600px viewBox)
- **Rings**: 3 concentric rings
  - Ring 1 (Inner): Radius 100px from center
  - Ring 2 (Middle): Radius 200px from center  
  - Ring 3 (Outer): Radius 290px from center
- **Sectors**: 6 sectors (60° each), numbered 0-5
  - Sector 0: Top (12 o'clock position)
  - Sectors 1-5: Clockwise around the board
- **Total Positions**: 18 nodes (3 rings × 6 sectors)
- **Coordinate System**: 
  - Internal: `[ring, sector]` where ring ∈ [0,2], sector ∈ [0,5]
  - Display: `R{ring+1}S{sector+1}` format (e.g., R1S1, R2S3)

### Visual Elements
- **Background**: Dark theme (#1a1a2e board, #0f172a page background)
- **Rings**: Gray circles (#4a4e69) with 2px stroke
- **Sectors**: 6 radial lines from center to edge
- **Nodes**: Clickable circles at intersections
- **Lunar Phase**: Visualized as a 20° cone (10° on each side of sector line) with purple tint (#c8b6ff)

---

## Game Mechanics

### Core Objective
**Win Condition**: First player to place stones in all 6 positions of any single ring wins the game (creates an "Eclipse").

### Players
- **White Player**: Light gray stones (#f0f0f0)
- **Black Player**: Purple stones (#9966ff)
- **Turn Order**: White plays first after initial setup

### Initial Setup Phase
1. Both players place one initial stone anywhere on the board
2. White places first, then Black
3. After both placements, lunar phase is randomly initialized (0-5)
4. Game transitions to normal play with White going first

### Normal Gameplay

#### Stone Placement
- Players alternate turns
- On each turn, a player may:
  - **Place a stone** on any empty, unlocked node
  - **Capture an opponent's stone** (if conditions are met - see Capture System)

#### Adjacency Rules
A position is adjacent to another if:
- Same sector, different ring (inner/outer neighbor)
- Same ring, adjacent sectors (wrapping around: sector 0 adjacent to sectors 1 and 5)

#### Locked Spaces
- When a stone is captured, that position becomes **locked** for the captured player
- Locked positions cannot be used by that player until unlocked
- Unlocking occurs when the lunar phase touches the locked position (see Lunar Phase)

---

## Capture System

### Charged Stones
- Stones become **charged** when touched by the lunar phase
- Charged stones have a visual glow effect (yellow/gold pulsing animation)
- Once charged, a stone remains charged until used in a capture
- Each player tracks their charged stones independently

### Capture Requirements
To capture an opponent's stone, a player must:
1. Have **at least 3 charged stones**
2. Target an **opponent's stone** (not their own)
3. Target stone must be **adjacent to at least one of the player's stones**
4. Target stone can be charged or uncharged (3+ charged stones can capture either)

### Capture Process
1. Player clicks on capturable opponent stone
2. System automatically discharges **exactly 3 charged stones** (first 3 in the list)
3. Opponent's stone is removed from the board
4. Position becomes **locked** for the captured player
5. Capture counts as the player's turn (no stone placement)
6. Visual feedback: "Captured!" text animation appears

### Capture Visualization
- Capturable stones show a **green pulsing border** (highlight-color: #50fa7b)
- Border animation: 1.5s pulse with stroke width 3-5px
- Only visible when player has 3+ charged stones

---

## Lunar Phase System

### Overview
The lunar phase is a rotating mechanic that:
- Charges stones in its current sector
- Unlocks locked positions in its current sector
- Rotates clockwise around the board

### Phase Mechanics
- **6 Phases**: One for each sector (0-5)
- **Rotation**: Advances 60° clockwise (one sector)
- **Rotation Timing**:
  - Normal play: Rotates every **2 turns** (after Black's turn)
  - Skipped turns: Rotates after **every turn** (accelerated)
- **Visual**: 20° cone (10° each side) with purple fill at 30% opacity
- **Line Highlight**: Strong purple line along sector center

### Charging Stones
- When lunar phase is at sector N, all stones in sector N become charged
- Charging happens automatically when phase updates
- Stones can only be charged once per touch (tracked via `touchedStones` Set)
- Charged stones remain charged until discharged in a capture

### Unlocking Spaces
- When lunar phase touches a locked position, that position is unlocked
- Unlocking happens for the specific player who had the lock
- Both players can have different locks on the same position (rare but possible)
- Unlocked positions become available for placement again

### Animation
- Rotation uses CSS animation (1s ease-in-out)
- Creates temporary SVG overlay during rotation
- Animation flag prevents duplicate drawing during rotation

---

## Turn Flow

### Standard Turn Sequence
1. **Player Action**:
   - Place stone OR capture opponent stone
2. **Check Win Condition**:
   - If ring completed → Game Over
3. **Switch Players**:
   - Current player → Next player
4. **Increment Turn Count**
5. **Check Valid Moves**:
   - If next player has no valid moves → Skip turn
6. **Lunar Phase Rotation** (if applicable):
   - After Black's turn (normal rotation)
   - After any skipped turn (accelerated rotation)
7. **Update UI**:
   - Board, status, game log

### Skipped Turns
- If a player has no valid moves, their turn is skipped
- Opponent continues playing
- Lunar phase rotates after skipped turn (accelerated)
- Game ends in draw only if **both players** have no valid moves

### Turn Validation
A move is valid if:
- Position is empty
- Position is not locked for the current player
- (For captures) Player has 3+ charged stones and target is adjacent

---

## AI System

### Difficulty Levels
Three difficulty settings (1-3):

#### Easy (Level 1)
- Simplified evaluation
- Prefers immediate captures
- Considers lunar phase positioning
- More random element in decision making
- 30% chance to capture if available

#### Medium (Level 2) - Default
- Balanced strategic play
- Evaluates:
  - Winning moves (completing rings)
  - Blocking moves (preventing opponent rings)
  - Capture value (5-17 point scale)
  - Strategic positioning
- 50% chance to capture if value > 3

#### Hard (Level 3)
- Highly strategic
- Prioritizes:
  - Winning moves (always)
  - Blocking opponent wins
  - High-value captures (value ≥ 8)
  - Strategic placements
- 70% chance to capture if value > 5

### AI Evaluation Functions

#### `evaluateCapture(pos)`
Calculates capture value (base 5):
- +5 if target is part of potential ring
- +3 if target is charged
- +4 if capture prevents opponent capture
- Total range: 5-17

#### `evaluatePosition(pos)`
Calculates placement value:
- +2 for center ring (ring 1)
- +count for potential rings formed
- +2 if adjacent to charged stones
- +3 if in current lunar phase sector
- +1 if adjacent to lunar phase sector

#### `wouldCompleteRing(player, pos)`
Checks if move completes a 6-stone ring

#### `wouldBlockRing(player, pos)`
Checks if move prevents opponent from completing ring (opponent has 4/6)

### AI Decision Tree
1. **Winning moves** → Always play
2. **Blocking moves** (difficulty ≥ 2) → Play if available
3. **High-value captures** (difficulty ≥ 2, value ≥ 8) → Play
4. **Strategic placements** → Ranked by value, selected based on difficulty randomness

---

## User Interface

### Layout Structure
- **Start Screen**: Modal overlay with game rules and mode selection
- **Game Container**: Flexbox layout with sidebars
  - **Left Sidebar** (250px): Instructions, Legend
  - **Center**: Board container (600x600px)
  - **Right Sidebar** (250px): Status, Scores, Controls
- **Game Log Panel**: Scrollable log below game container
- **Rules Panel**: Collapsible rules section

### Status Display
- **Turn Counter**: Current turn number
- **Current Player**: Highlighted in player color
- **Lunar Phase**: Current phase number (1-6)
- **Charged Stones**: Count for each player
- **Capture Counters**: Visual indicators

### Score Tracking
- Tracks wins for White, Black, and Draws
- Persists across games
- Reset button available
- Displayed in right sidebar

### Game Log
- Scrollable log of all game events
- Color-coded entries:
  - White moves: White border
  - Black moves: Purple border
  - Lunar phase: Purple border
  - Captures: Green border
  - Info: Gray border
- Coordinate highlighting: Clickable coordinates that show position on board
- Clear log button

### Coordinate System Display
- Toggle to show/hide coordinates
- Ring labels: R1, R2, R3
- Sector labels: S1-S6
- Hover over log coordinates to highlight board positions

### Visual Feedback
- **Hover Effects**: Nodes highlight on hover
- **Charged Stones**: Pulsing yellow glow animation
- **Capturable Stones**: Green pulsing border
- **Locked Spaces**: Red/blue tinted overlay
- **Capture Animation**: "Captured!" text with fade-out
- **Lunar Phase**: Rotating cone animation
- **Move Indicators**: Arrow emoji (⬇️) for AI moves

### Legend
Visual guide showing:
- White/Black stones
- Charged stones
- Capturable stones
- Lunar phase
- Locked spaces (various states)

---

## Game State Management

### Core State Object
```javascript
game = {
  board: {},                    // Position key → {player, charged}
  lockedSpaces: {               // Per-player Sets of locked position keys
    white: Set(),
    black: Set()
  },
  currentPlayer: 'white',
  lunarPhase: null,             // 0-5 or null
  turnCount: 0,
  gameOver: false,
  winner: null,
  initialSetup: true,
  initialPlacements: [],
  useAI: false,
  showCoordinates: false,
  nodes: [],
  chargedStoneCount: {          // Per-player counts
    white: 0,
    black: 0
  },
  touchedStones: {              // Per-player Sets tracking charged stones
    white: Set(),
    black: Set()
  },
  scores: {
    white: 0,
    black: 0,
    draws: 0
  },
  hasAnimatedPhase: false,
  moveHistory: [],
  replayIndex: -1,
  isLunarAnimating: false,
  currentMoveDescription: null,
  currentMoveArrow: null,
  moveDescriptionTimeout: null,
  arrowTimeout: null,
  moveElementsTimeout: null
}
```

### Position Key System
- Format: `"(ring,sector)"` (e.g., "(1,2)")
- Used as keys in `game.board` object
- Conversion functions: `posToKey([ring, sector])` ↔ `keyToPos("(ring,sector)")`

---

## Key Functions

### Core Game Logic
- `placeStone(player, pos)`: Places stone, validates, records move
- `captureStone(player, pos)`: Captures opponent stone, discharges 3 charged stones
- `chargeStone(player, key)`: Charges a stone (called by lunar phase)
- `dischargeStones(player, count)`: Uncharges stones (used in captures)
- `getChargedStones(player)`: Returns array of charged stone keys
- `getCapturableStones(player)`: Returns array of capturable positions
- `isAdjacentToPlayerStone(player, pos)`: Checks adjacency
- `getAdjacentPositions(pos)`: Returns array of adjacent positions

### Validation & Win Conditions
- `isValidPlacement(player, pos)`: Checks if placement is legal
- `checkVictory()`: Checks for completed rings (win condition)
- `checkCaptureWin()`: Wrapper that checks victory after capture
- `checkForDraw()`: Checks if both players have no moves
- `getValidMoves(player)`: Returns all legal moves for player

### Lunar Phase
- `updateLunarPhase()`: Updates phase display, charges stones, unlocks spaces
- `rotateLunarPhase()`: Advances phase by 1, handles animation
- `checkUnlockedSpaces()`: Unlocks positions in current lunar phase sector
- `getLunarPhasePosition(phase)`: Calculates visual position of phase indicator

### UI Updates
- `updateBoard()`: Completely redraws SVG board
- `updateStatus()`: Updates all status displays
- `addToGameLog(message, type)`: Adds entry to game log with coordinate parsing
- `highlightNode(event)`: Shows position when hovering log coordinates
- `removeHighlight(event)`: Clears position highlights

### Turn Management
- `processTurn()`: Main turn flow controller
- `initialPlacement(player, pos)`: Handles initial setup phase
- `handleNodeClick(event)`: Handles node clicks
- `handleStoneClick(event)`: Handles stone clicks (for captures)

### AI Functions
- `aiTurn()`: Main AI turn handler
- `AI.chooseMove()`: AI decision-making
- `AI.evaluateCapture(pos)`: Calculates capture value
- `AI.evaluatePosition(pos)`: Calculates placement value
- `AI.wouldCompleteRing(player, pos)`: Win detection
- `AI.wouldBlockRing(player, pos)`: Block detection
- `makeAiMove(selectedMove)`: Executes AI move with visual feedback

---

## Animation System

### Stone Animations
- **Charged Stone Glow**: Pulsing yellow drop-shadow (1.5s infinite alternate)
- **Capturable Border**: Green pulsing border (1.5s infinite, stroke 3-5px)
- **Capture Flash**: Expanding circle animation (0.8s)
- **Capture Text**: "Captured!" fade-up animation (1s)

### Lunar Phase Animation
- **Rotation**: 60° clockwise rotation (1s ease-in-out)
- **Visual**: Temporary SVG overlay with rotating cone
- **Timing**: Animation flag prevents duplicate drawing

### UI Animations
- **Fade In**: General fade-in for new elements
- **Hover Transitions**: Smooth color transitions on interactive elements
- **Move Indicators**: Arrow emoji with positioning

---

## Game Modes

### Human vs. Human
- Both players controlled by human clicks
- Turn-based interaction
- No AI involvement

### Human vs. AI
- White: Human player
- Black: AI player (configurable difficulty)
- AI automatically moves after human turns
- 1-second delay for AI moves (visual feedback)

---

## Technical Architecture

### Technology Stack
- **Pure HTML/CSS/JavaScript**: Single-file implementation
- **SVG**: Board rendering (no canvas)
- **CSS Variables**: Theming system
- **ES6+ JavaScript**: Modern syntax (const, arrow functions, Sets)

### Code Organization
- **Inline Styles**: CSS in `<style>` tag
- **Inline Script**: JavaScript in `<script>` tag
- **No External Dependencies**: Fully self-contained
- **Event-Driven**: Click handlers, DOM manipulation

### Browser Compatibility
- Modern browser required (ES6+ features)
- SVG support required
- CSS animations support required

### Performance Considerations
- Board redraws completely on each update (`updateBoard()` clears and rebuilds SVG)
- Move history stored in array (could grow large in long games)
- Animation flags prevent duplicate operations
- Timeout-based delays for AI moves and animations

---

## Game Rules Summary

1. **Objective**: Complete any ring with 6 stones of your color
2. **Initial Setup**: Each player places one stone anywhere
3. **Turns**: Alternate placement or capture
4. **Charging**: Lunar phase charges stones in its sector
5. **Capturing**: Use 3 charged stones to capture adjacent opponent stones
6. **Locking**: Captured positions lock for the captured player
7. **Unlocking**: Lunar phase unlocks locked positions in its sector
8. **Rotation**: Lunar phase rotates every 2 turns (or every turn if someone is skipped)
9. **Skipping**: Players with no valid moves are skipped
10. **Draw**: Game ends in draw only if both players have no moves

---

## Edge Cases & Special Rules

### Multiple Locks
- Same position can be locked for both players (if both had stones captured there)
- Each player's lock is independent
- Unlocking happens per-player

### Charged Stone Management
- Stones remain charged until used
- No limit on number of charged stones
- Discharge always uses first 3 charged stones (FIFO)

### Adjacency Wrapping
- Sector 0 is adjacent to sectors 1 and 5 (wraps around)
- Ring boundaries: Ring 0 (inner) has no inner neighbor, Ring 2 (outer) has no outer neighbor

### Win Detection
- Checked after every move (placement or capture)
- Win can occur from placement or capture
- First player to complete ring wins immediately

### Draw Detection
- Only occurs when both players have zero valid moves
- Single player with no moves = skip, not draw
- Draw increments draw counter in scores

---

## Visual Design System

### Color Palette
- **White Stones**: #f0f0f0
- **Black Stones**: #9966ff (purple)
- **Board Background**: #1a1a2e
- **Ring Color**: #4a4e69
- **Sector Color**: #222233
- **Hover Color**: #686d96
- **Lunar Color**: #c8b6ff
- **Locked White**: rgba(255, 0, 0, 0.2)
- **Locked Black**: rgba(0, 0, 255, 0.2)
- **Highlight/Charged**: #50fa7b (green)
- **Charged Glow**: #ffcc00 (yellow/gold)

### Typography
- **Font Family**: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif
- **Headings**: #8be9fd (cyan), #bd93f9 (purple)
- **Body Text**: #e2e8f0 (light gray)

### Spacing & Layout
- **Board Size**: 600x600px
- **Sidebar Width**: 250px each
- **Gap**: 20px between elements
- **Padding**: 20px on sidebars, 15px on panels
- **Border Radius**: 5-15px (rounded corners)

---

## Replay System

### Move History
- All moves recorded in `game.moveHistory` array
- Move types: 'place', 'capture', 'discharge'
- Includes player, positions, turn count, details

### Replay Controls
- Previous/Next buttons to navigate moves
- Close replay button
- Coordinates automatically shown during replay
- Highlights current move position

### Replay Limitations
- Board state reconstructed from move history
- Some visual states may not perfectly restore
- Discharge moves are skipped in navigation (internal only)

---

## Known Implementation Details

### Coordinate Display
- Internal: 0-based indexing (ring 0-2, sector 0-5)
- Display: 1-based indexing (R1-R3, S1-S6)
- Conversion functions handle translation

### Lunar Phase Initialization
- Random selection (0-5) after initial placements
- Some code suggests starting at phase 0, but random is used

### AI Move Timing
- 1-second delay before AI moves (visual feedback)
- Additional delays for animations (550ms for captures)

### Board Redraw Strategy
- Complete SVG rebuild on each update
- Preserves highlight arrows temporarily
- Clears all children before redrawing

### Event Handling
- Click events on nodes and stones
- Hover events for coordinate highlighting
- Checkbox toggles for coordinate display
- Button clicks for game controls

---

## Potential Improvements for Modern Implementation

### Architecture
- Separate HTML/CSS/JS files
- Component-based structure (React/Vue/etc.)
- State management library (Redux/Vuex)
- TypeScript for type safety

### Performance
- Incremental board updates (not full redraw)
- Virtual DOM or efficient diffing
- Optimized SVG rendering
- Move history compression

### Features
- Online multiplayer (WebSocket)
- Move validation on server
- Spectator mode
- Tournament system
- Statistics tracking
- Tutorial mode
- Undo/redo functionality

### UI/UX
- Responsive design improvements
- Touch gesture support
- Accessibility features (ARIA labels, keyboard navigation)
- Dark/light theme toggle
- Customizable colors
- Sound effects
- Particle effects for captures

### AI
- Machine learning-based AI
- Adjustable difficulty slider
- AI move explanations
- Hint system for human players

---

## Conclusion

Eclipse is a well-designed strategic puzzle game with unique mechanics combining:
- Spatial strategy (ring completion)
- Resource management (charged stones)
- Dynamic board state (lunar phase, locking)
- Tactical captures

The current implementation is functional and complete, but could benefit from modern architecture, performance optimizations, and enhanced features for a production-ready version.

