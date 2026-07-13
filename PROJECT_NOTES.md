# Graph Algorithms Visualizer

Portfolio project: an interactive, step-by-step visualizer for graph
algorithms (BFS, DFS, Dijkstra, Floyd-Warshall). Plain HTML/CSS/JS, no
framework, no build step — deploys as a static site as-is.

## Running locally

The app uses native ES modules (`<script type="module">`), which browsers
block from loading over `file://`. Serve it over HTTP:

```
python -m http.server 5500
```

then open `http://localhost:5500/`.

## File layout

```
index.html          Page shell: topbar, control panel, canvas, matrix panel
css/style.css        Dark-mode styling (CSS variables in :root)
js/
  constants.js       Shared NodeState/EdgeState/CellState enums + COLORS map
  graph.js           Graph/GraphNode/GraphEdge data structure (no rendering, no DOM)
  render.js          GraphRenderer: draws a Graph to a <canvas>, hit-testing
  animationEngine.js AnimationEngine: generic play/pause/step player over a Step[] array
  algorithms/
    bfs.js           Implemented — multi-source BFS, see in-file comment for step schema
    dfs.js           Implemented — same schema as bfs.js, stack instead of a queue
    dijkstra.js       Implemented — single-source weighted shortest path, adds a 'distance-update' step
    floydWarshall.js  Stubbed — drives the matrix view, not the graph view
  main.js            Wires everything together: DOM events, interaction state
```

## Conventions

- **ES modules throughout**, imported directly by the browser — no bundler.
- **State lives in `constants.js`**, not scattered as string literals.
  `NodeState`, `EdgeState`, `CellState` are the only valid visual states;
  `COLORS` maps each state to a hex color for the dark theme. When an
  algorithm is implemented, its steps should reference these enums so the
  renderer/matrix view don't need per-algorithm special-casing.
- **`graph.js` has zero DOM/canvas dependencies.** It's pure data +
  mutation methods (`addNode`, `addEdge`, `getNeighbors`, `generateRandom`,
  `clear`). Algorithms operate on a `Graph` instance directly.
- **`render.js` is stateless per draw call.** `GraphRenderer.draw()` takes
  an optional `{ selectedNodeId, nodeStates, edgeStates }` and paints
  exactly that; it doesn't remember highlight state between calls. The
  caller (`main.js`, or later the animation step-applier) decides what to
  highlight.
- **`Graph.directed` is one graph-wide flag**, not per-edge. Toggling
  directed/undirected reinterprets all existing edges (arrowheads,
  traversal direction) rather than leaving a mix behind.
- **Animation engine is view-agnostic.** `AnimationEngine` just walks an
  array of opaque step objects and calls `onStepChange(step, index)`. It
  is used identically for graph-highlighting algorithms (BFS/DFS/Dijkstra)
  and the Floyd-Warshall matrix view — the *step schema* differs (see the
  comment at the top of each file in `js/algorithms/`), but the player
  logic (play/pause/step forward/back/speed) does not.
- **Step schema (graph algorithms — BFS/DFS/Dijkstra):**
  `{ type: 'visit-node', nodeId, state }`,
  `{ type: 'visit-edge', edgeId, state }`,
  `{ type: 'path', nodeIds, edgeIds }` (final step, for shortest-path
  algorithms). Dijkstra adds one more: `{ type: 'distance-update', nodeId,
  distance }`, folded into a `distanceLabels` map the same way nodeStates/
  edgeStates are, and rendered by `GraphRenderer` as a small pill below the
  node (`COLORS.distanceLabel`). BFS/DFS never emit this step, so they
  simply never populate that map — no per-algorithm branching needed in
  the renderer.
- **Step schema (Floyd-Warshall):**
  `{ type: 'matrix-update', i, j, k, value, state }` — drives
  `#matrixGrid` instead of the canvas. The matrix panel (`#matrixPanel`)
  is hidden unless Floyd-Warshall is the selected algorithm (toggled in
  `main.js`'s `algorithmSelect` change handler).
- **Interaction model (graph builder, in `main.js`):** click empty canvas
  → add node. Click a node, then a different node → prompt for weight →
  add edge. Click the same node twice → cancel selection. Mousedown+drag
  on a node repositions it; a mousedown/mouseup pair on a node with no
  movement (under `CLICK_MOVE_THRESHOLD`) is treated as a click, not a
  drag — this distinction is what lets dragging and edge-drawing share the
  same node without a separate "mode" toggle.
- **Start-node selection is a separate explicit mode**, not an overload of
  the plain node click (that click is already spoken for by edge-building).
  The "Select Start Node(s)" button toggles `selectingSources`; while
  active, clicking a node toggles it in/out of the `startNodeIds` set
  (multi-source) instead of building an edge. This is what lets BFS support
  multiple simultaneous sources.
- **Highlight state is recomputed, not accumulated.** `main.js`'s
  `computeHighlightState(steps, uptoIndex)` folds `steps[0..uptoIndex]`
  into `{ nodeStates, edgeStates }` from scratch on every render. This is
  what makes `AnimationEngine.stepBack()` correct "for free" — there's no
  separate undo logic, just re-deriving state from a shorter prefix of the
  same step array.
- **Any graph/mode mutation invalidates in-flight steps** via
  `invalidateSteps()` (`engine.setSteps([])`): adding a node/edge, toggling
  directed mode, toggling a start node, changing the algorithm dropdown, or
  clearing/regenerating the graph. Otherwise Play would resume animating a
  step array computed against a graph that no longer matches (stale node
  ids after Clear, wrong traversal after a directed-mode flip, etc.).
- **`GraphRenderer` sizes the canvas via `ResizeObserver`, not a `window`
  resize listener.** `getBoundingClientRect()` at construction time can
  race the flex container's layout and return a 0×0 rect — if that happens
  the canvas backing buffer stays 0×0 forever, since nothing else would
  ever call `resize()` again. `ResizeObserver` reports the real size as
  soon as it's known (and again on every later change), so `main.js` just
  passes an `onResize` callback instead of owning a resize listener itself.
- No comments explaining *what* code does — only *why*, for non-obvious
  constraints (see existing files for the intended density).

## Status

Done: file scaffold, graph data structure, canvas rendering (nodes, edges,
weights, directed arrowheads, state-based coloring, per-node distance-label
pills), interactive builder (add nodes/edges, drag, directed toggle,
random graph generation, clear), generic animation engine, control panel
UI (algorithm select, playback buttons, speed slider, matrix panel
show/hide), multi-source start-node selection, and BFS/DFS/Dijkstra
(`js/algorithms/{bfs,dfs,dijkstra}.js`) fully wired end-to-end — Play
generates steps from the selected algorithm + start nodes and animates
them via `renderer.draw({ nodeStates, edgeStates, distanceLabels })`.

`dfs.js` mirrors `bfs.js`'s structure almost exactly (same discovery/
frontier/visited step pattern, same multi-source seeding), swapping the
queue for a stack. One difference worth knowing: because the stack is
LIFO, seeding multiple start nodes doesn't interleave them like BFS's
frontier does — the *last* seeded source is fully explored (and
backtracked out of) before the loop ever pops the earlier ones. Neighbors
are pushed in reverse order so pop order still matches the order
`getNeighbors()` returns them in, i.e. the same left-to-right visiting
order you'd get from a straightforward recursive DFS.

`dijkstra.js` is single-source only — if multiple start nodes are
selected via the same "Select Start Node(s)" UI as BFS/DFS, only the
first is used (no multi-source formulation attempted). It extract-mins
via a plain linear scan rather than a binary heap (fine at this demo
scale), and whenever a relaxation improves a node's distance, it first
emits a step reverting that node's *previous* predecessor edge back to
`EdgeState.DEFAULT` before marking the new predecessor edge as frontier —
otherwise every edge that was ever briefly the best guess would stay lit,
instead of only the current best-known predecessor. Assumes non-negative
weights (Dijkstra's precondition); a negative weight isn't detected or
rejected, it just silently produces a wrong result — handling that
correctly is Bellman-Ford's job, out of scope here.

Not yet implemented: Floyd-Warshall (`js/algorithms/floydWarshall.js`
still returns `[]`) and its matrix-view step applier — it needs a
`{ type: 'matrix-update', i, j, k, value, state }` step consumed by
`#matrixGrid` instead of the canvas, which nothing in `main.js` handles
yet (the matrix panel currently only shows/hides based on the algorithm
dropdown).

Next planned step: implement Floyd-Warshall (`js/algorithms/floydWarshall.js`)
plus the matrix-grid rendering/step-applier in `main.js` — this is the
first algorithm that doesn't drive the canvas at all, so it'll need a
separate `renderMatrix()`-style function alongside the existing `render()`.
