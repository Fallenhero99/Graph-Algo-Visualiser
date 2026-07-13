// Shared vocabulary for visual state, used by the renderer, the animation
// engine, and (once implemented) each algorithm's step generator. Keeping
// these in one place means an algorithm's step objects can reference a
// state by name (e.g. NodeState.FRONTIER) without depending on render.js.

export const NodeState = {
  DEFAULT: 'default',
  SELECTED: 'selected', // mid-way through drawing an edge in the graph builder
  FRONTIER: 'frontier',
  VISITED: 'visited',
  PATH: 'path',
};

export const EdgeState = {
  DEFAULT: 'default',
  FRONTIER: 'frontier',
  VISITED: 'visited',
  PATH: 'path',
};

export const CellState = {
  UNCHANGED: 'unchanged',
  CURRENT: 'current', // the (i, k, j) cell combination being examined right now
  UPDATED: 'updated', // dist[i][j] was just improved
};

export const COLORS = {
  background: '#12141c',
  node: {
    default: '#3b82f6',
    selected: '#a855f7',
    frontier: '#f59e0b',
    visited: '#10b981',
    path: '#ef4444',
    stroke: '#0b0d12',
    text: '#e5e7eb',
  },
  edge: {
    default: '#4b5563',
    frontier: '#f59e0b',
    visited: '#10b981',
    path: '#ef4444',
    text: '#9ca3af',
  },
  cell: {
    unchanged: '#1c2030',
    current: '#a855f7',
    updated: '#f59e0b',
    border: '#2d3348',
    text: '#e5e7eb',
  },
  // Tentative/final distance annotation drawn near a node (Dijkstra). Kept
  // top-level rather than nested under `node` since it's a separate visual
  // element (a label beside the node), not a node fill/stroke state.
  distanceLabel: '#fbbf24',
};

export const NODE_RADIUS = 22;
