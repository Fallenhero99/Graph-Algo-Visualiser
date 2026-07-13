// Step shape is entirely different from bfs.js/dfs.js/dijkstra.js -- this
// algorithm drives the matrix panel (#matrixGrid), not graph node/edge
// highlighting, so its steps carry matrix coordinates/values instead of
// node/edge ids (see PROJECT_NOTES.md and main.js's computeMatrixState()):
//   { type: 'matrix-init', matrix: number[][] }  // initial dist matrix from adjacency (first step)
//   { type: 'pivot', k }                          // now processing intermediate vertex k
//   { type: 'matrix-update', i, j, value }         // dist[i][j] improved via k
//
// Deliberately does NOT emit a step for every (i, j) pair at every k --
// only actual improvements get a step, plus one 'pivot' step per k. This
// keeps the animation from spamming a no-op step for the large majority of
// cell checks that don't change anything.
//
// Matrix indices are the *array position* of each node in graph.nodes, not
// node.id -- ids can have gaps (e.g. after Clear + rebuild), array
// position can't.
//
// Same non-negative-weight caveat as dijkstra.js, with one difference:
// Floyd-Warshall itself tolerates negative weights fine as long as there's
// no negative cycle, but this implementation doesn't detect negative
// cycles, so a graph with one would silently produce a matrix that keeps
// "improving" forever in reality (here it just runs the standard 3 nested
// loops once, which will show incorrect/incomplete results for such a
// graph rather than looping forever).
//
// floydWarshall(graph) -> Step[]
export function floydWarshall(graph) {
  const nodes = graph.nodes;
  const n = nodes.length;
  const steps = [];
  if (n === 0) return steps;

  const indexOf = new Map(nodes.map((node, i) => [node.id, i]));
  const dist = Array.from({ length: n }, () => new Array(n).fill(Infinity));
  for (let i = 0; i < n; i++) dist[i][i] = 0;

  for (const edge of graph.edges) {
    const i = indexOf.get(edge.from);
    const j = indexOf.get(edge.to);
    if (edge.weight < dist[i][j]) dist[i][j] = edge.weight;
    // Undirected edges are usable in either direction, same convention as
    // graph.getNeighbors() elsewhere in the codebase.
    if (!graph.directed && edge.weight < dist[j][i]) dist[j][i] = edge.weight;
  }

  steps.push({ type: 'matrix-init', matrix: dist.map((row) => row.slice()) });

  for (let k = 0; k < n; k++) {
    steps.push({ type: 'pivot', k });
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const throughK = dist[i][k] + dist[k][j];
        if (throughK < dist[i][j]) {
          dist[i][j] = throughK;
          steps.push({ type: 'matrix-update', i, j, value: throughK });
        }
      }
    }
  }

  return steps;
}
