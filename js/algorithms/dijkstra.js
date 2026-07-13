import { NodeState, EdgeState } from '../constants.js';

// Step shape extends bfs.js/dfs.js's with one new type for the live
// distance label (see PROJECT_NOTES.md):
//   { type: 'visit-node', nodeId, state: NodeState.FRONTIER | NodeState.VISITED }
//   { type: 'visit-edge', edgeId, state: EdgeState.FRONTIER | EdgeState.VISITED | EdgeState.DEFAULT }
//   { type: 'distance-update', nodeId, distance }
//   { type: 'path', nodeIds, edgeIds }  // final step: the shortest-path tree
//
// Single-source only: Dijkstra doesn't have a multi-source formulation the
// way BFS/DFS do, so if several start nodes are selected in the UI, only
// the first (in selection order) is used here -- see main.js, which passes
// through the same startNodeIds array it builds for BFS/DFS unchanged.
//
// Assumes non-negative edge weights, as Dijkstra requires. A negative
// weight is not detected or rejected -- it will just silently produce an
// incorrect result. Detecting/handling negative weights correctly is
// Bellman-Ford's job, out of scope here.
//
// Treats every edge as bidirectional when `graph.directed` is false, same
// as bfs.js/dfs.js, via graph.getNeighbors().
//
// dijkstra(graph, startNodeIds: number | number[]) -> Step[]
export function dijkstra(graph, startNodeIds) {
  const start = Array.isArray(startNodeIds) ? startNodeIds[0] : startNodeIds;
  const steps = [];
  if (start === undefined || graph.getNode(start) === null) return steps;

  const dist = new Map();
  const visited = new Set();
  const parentEdge = new Map(); // nodeId -> edge currently believed to give its shortest distance

  for (const node of graph.nodes) dist.set(node.id, Infinity);
  dist.set(start, 0);
  steps.push({ type: 'visit-node', nodeId: start, state: NodeState.FRONTIER });
  steps.push({ type: 'distance-update', nodeId: start, distance: 0 });

  while (true) {
    // Extract-min via a plain linear scan rather than a binary heap -- the
    // demo graphs this visualizer targets are small, and a heap would add
    // real complexity for no visible benefit at this scale.
    let current = null;
    let currentDist = Infinity;
    for (const node of graph.nodes) {
      if (visited.has(node.id)) continue;
      const d = dist.get(node.id);
      if (d < currentDist) {
        currentDist = d;
        current = node.id;
      }
    }
    if (current === null) break; // remaining nodes (if any) are unreachable from start

    visited.add(current);
    steps.push({ type: 'visit-node', nodeId: current, state: NodeState.VISITED });
    const finalizedEdge = parentEdge.get(current);
    if (finalizedEdge) {
      steps.push({ type: 'visit-edge', edgeId: finalizedEdge.id, state: EdgeState.VISITED });
    }

    for (const { nodeId, edge } of graph.getNeighbors(current)) {
      if (visited.has(nodeId)) continue;
      const candidate = currentDist + edge.weight;
      if (candidate < dist.get(nodeId)) {
        // A better path just replaced whatever the previous best-known
        // predecessor edge was -- revert that old edge's highlight to
        // default so at most one edge ever reads as "the current best
        // guess" into an unfinalized node, instead of every edge that was
        // ever briefly the best guess staying lit.
        const previousEdge = parentEdge.get(nodeId);
        if (previousEdge) {
          steps.push({ type: 'visit-edge', edgeId: previousEdge.id, state: EdgeState.DEFAULT });
        }

        dist.set(nodeId, candidate);
        parentEdge.set(nodeId, edge);
        steps.push({ type: 'visit-edge', edgeId: edge.id, state: EdgeState.FRONTIER });
        steps.push({ type: 'visit-node', nodeId, state: NodeState.FRONTIER });
        steps.push({ type: 'distance-update', nodeId, distance: candidate });
      }
    }
  }

  const treeNodeIds = [];
  const treeEdgeIds = [];
  for (const node of graph.nodes) {
    if (!visited.has(node.id)) continue;
    treeNodeIds.push(node.id);
    const edge = parentEdge.get(node.id);
    if (edge) treeEdgeIds.push(edge.id);
  }
  steps.push({ type: 'path', nodeIds: treeNodeIds, edgeIds: treeEdgeIds });

  return steps;
}
