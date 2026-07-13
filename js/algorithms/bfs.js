import { NodeState, EdgeState } from '../constants.js';

// Step shape (see PROJECT_NOTES.md):
//   { type: 'visit-node', nodeId, state: NodeState.FRONTIER | NodeState.VISITED }
//   { type: 'visit-edge', edgeId, state: EdgeState.FRONTIER | EdgeState.VISITED }
//
// Supports multi-source BFS: startNodeIds seeds the queue with every given
// node at "distance 0" before the main loop starts, so sources compete to
// claim unvisited nodes in the same frontier-expansion pass rather than
// running as separate sequential searches.
//
// bfs(graph, startNodeIds: number | number[]) -> Step[]
export function bfs(graph, startNodeIds) {
  const starts = Array.isArray(startNodeIds) ? startNodeIds : [startNodeIds];
  const steps = [];
  const visited = new Set();
  const queue = [];
  const discoveryEdge = new Map(); // nodeId -> edge used to first reach it

  for (const id of starts) {
    if (visited.has(id)) continue;
    visited.add(id);
    queue.push(id);
    steps.push({ type: 'visit-node', nodeId: id, state: NodeState.FRONTIER });
  }

  while (queue.length > 0) {
    const current = queue.shift();
    steps.push({ type: 'visit-node', nodeId: current, state: NodeState.VISITED });

    const treeEdge = discoveryEdge.get(current);
    if (treeEdge) {
      steps.push({ type: 'visit-edge', edgeId: treeEdge.id, state: EdgeState.VISITED });
    }

    for (const { nodeId, edge } of graph.getNeighbors(current)) {
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);
      discoveryEdge.set(nodeId, edge);
      queue.push(nodeId);
      steps.push({ type: 'visit-edge', edgeId: edge.id, state: EdgeState.FRONTIER });
      steps.push({ type: 'visit-node', nodeId, state: NodeState.FRONTIER });
    }
  }

  return steps;
}
