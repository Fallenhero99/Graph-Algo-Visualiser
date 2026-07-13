import { NodeState, EdgeState } from '../constants.js';

// Step shape identical to bfs.js (see PROJECT_NOTES.md and js/algorithms/bfs.js).
//
// Same multi-source convention as bfs.js: startNodeIds seeds the stack with
// every given node before the main loop starts. Because the stack is LIFO
// rather than FIFO, the *last* seeded source is fully explored (and
// backtracked out of) before the loop ever pops the earlier ones -- so with
// a single start node (the common case) this is just a plain iterative DFS
// from that node, and with several it produces a DFS forest, one root's
// tree at a time, rather than BFS's interleaved frontier expansion.
//
// Neighbors are pushed in reverse order so the first neighbor returned by
// getNeighbors() ends up on top of the stack and is explored first -- this
// matches the visiting order of a straightforward recursive DFS instead of
// the reversed sibling order you'd get from pushing in forward order.
//
// dfs(graph, startNodeIds: number | number[]) -> Step[]
export function dfs(graph, startNodeIds) {
  const starts = Array.isArray(startNodeIds) ? startNodeIds : [startNodeIds];
  const steps = [];
  const visited = new Set();
  const stack = [];
  const discoveryEdge = new Map(); // nodeId -> edge used to first reach it

  for (const id of starts) {
    if (visited.has(id)) continue;
    visited.add(id);
    stack.push(id);
    steps.push({ type: 'visit-node', nodeId: id, state: NodeState.FRONTIER });
  }

  while (stack.length > 0) {
    const current = stack.pop();
    steps.push({ type: 'visit-node', nodeId: current, state: NodeState.VISITED });

    const treeEdge = discoveryEdge.get(current);
    if (treeEdge) {
      steps.push({ type: 'visit-edge', edgeId: treeEdge.id, state: EdgeState.VISITED });
    }

    const neighbors = graph.getNeighbors(current);
    for (let i = neighbors.length - 1; i >= 0; i--) {
      const { nodeId, edge } = neighbors[i];
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);
      discoveryEdge.set(nodeId, edge);
      stack.push(nodeId);
      steps.push({ type: 'visit-edge', edgeId: edge.id, state: EdgeState.FRONTIER });
      steps.push({ type: 'visit-node', nodeId, state: NodeState.FRONTIER });
    }
  }

  return steps;
}
