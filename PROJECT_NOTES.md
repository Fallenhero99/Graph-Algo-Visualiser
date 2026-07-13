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
    floydWarshall.js  Implemented — all-pairs shortest path, drives the matrix view, not the graph view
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
- **Step schema (Floyd-Warshall):** three step types, all consumed by
  `main.js`'s `computeMatrixState()` / `renderMatrix()`, not
  `computeHighlightState()`/`render()`:
  `{ type: 'matrix-init', matrix }` (first step, the adjacency-derived
  initial dist matrix), `{ type: 'pivot', k }` (announces which
  intermediate vertex is being processed next — highlights row k/col k),
  `{ type: 'matrix-update', i, j, value }` (dist[i][j] just improved — only
  emitted for actual improvements, never for unchanged cells). The matrix
  panel (`#matrixPanel`) is shown and the canvas is dimmed
  (`#graphCanvas.dimmed`) only while Floyd-Warshall is selected, both
  toggled in `main.js`'s `algorithmSelect` change handler.
- **Matrix cell values are cumulative; matrix cell *highlights* are not.**
  `computeMatrixState(steps, uptoIndex)` folds `matrix-init`/`matrix-update`
  into the actual dist values (persistent, like nodeStates/edgeStates), but
  separately derives which cell(s) to highlight from *only* `steps[uptoIndex]`
  itself (the current pivot's row/col stay highlighted for as long as
  that `pivot` step is the most recent one seen, and the specific cell
  from a `matrix-update` step flashes for exactly that one step). This is
  why stepping backward past an update correctly un-flashes it instead of
  leaving every cell that was ever updated permanently lit — the highlight
  is a pure function of the current index, not a running accumulation.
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

`floydWarshall.js` is the only one of the four that doesn't take start
nodes at all (all-pairs, not single-source) — `main.js` tracks this via a
`NEEDS_START_NODE` map so the generic Play handler knows to call
`floydWarshall(graph)` instead of `floydWarshall(graph, Array.from(startNodeIds))`,
and to skip the "select a start node first" guard for it specifically.
Matrix row/column indices are each node's *array position* in
`graph.nodes` at the time the algorithm ran, not `node.id` (ids can have
gaps after Clear/regenerate; array position can't) — this only stays
valid because `invalidateSteps()` already wipes stale steps on any graph
mutation, same protection BFS/DFS/Dijkstra rely on.

All four algorithms (BFS, DFS, Dijkstra, Floyd-Warshall) are now
implemented and wired end-to-end. What's left is polish/edge cases rather
than new algorithms: e.g. disabling graph-builder interactions while an
animation is actively playing, handling disconnected/empty graphs more
gracefully in the UI (the algorithms themselves already degrade
correctly — unreachable nodes just never get steps), and an end-node
picker for Dijkstra if a "path to a specific node" mode is wanted instead
of "shortest path to everything."

One tooling note for future verification sessions: in this dev sandbox,
`getComputedStyle(canvas).opacity` does not reflect either CSS-cascade or
even direct inline `style.opacity` changes on the `#graphCanvas` element
specifically (other properties like `cursor`/`display`/`width` compute
correctly, and `element.matches()` confirms the `.dimmed` rule's selector
and specificity are correct) — this looks like a headless-environment
quirk with canvas opacity compositing, not a real bug. It was cross-checked
via `classList`/`.matches()`/direct rule inspection instead.
