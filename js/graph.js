// Plain data structure for the graph: nodes with positions/labels, and
// weighted edges. `directed` is a single graph-wide flag rather than a
// per-edge flag, so toggling the mode reinterprets all existing edges
// instead of leaving a mix of directed/undirected edges behind.

export class GraphNode {
  constructor(id, x, y, label) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.label = label;
  }
}

export class GraphEdge {
  constructor(id, from, to, weight) {
    this.id = id;
    this.from = from;
    this.to = to;
    this.weight = weight;
  }
}

export class Graph {
  constructor() {
    this.nodes = [];
    this.edges = [];
    this.directed = false;
    this._nextNodeId = 0;
    this._nextEdgeId = 0;
  }

  addNode(x, y, label) {
    const id = this._nextNodeId++;
    const node = new GraphNode(id, x, y, label ?? String.fromCharCode(65 + (id % 26)) + (id >= 26 ? Math.floor(id / 26) : ''));
    this.nodes.push(node);
    return node;
  }

  getNode(id) {
    return this.nodes.find((n) => n.id === id) ?? null;
  }

  findEdge(fromId, toId) {
    return this.edges.find((e) =>
      (e.from === fromId && e.to === toId) ||
      (!this.directed && e.from === toId && e.to === fromId)
    ) ?? null;
  }

  addEdge(fromId, toId, weight) {
    if (fromId === toId) return null;
    const existing = this.findEdge(fromId, toId);
    if (existing) {
      existing.weight = weight;
      return existing;
    }
    const id = this._nextEdgeId++;
    const edge = new GraphEdge(id, fromId, toId, weight);
    this.edges.push(edge);
    return edge;
  }

  getNeighbors(nodeId) {
    const neighbors = [];
    for (const edge of this.edges) {
      if (edge.from === nodeId) {
        neighbors.push({ nodeId: edge.to, edge });
      } else if (!this.directed && edge.to === nodeId) {
        neighbors.push({ nodeId: edge.from, edge });
      }
    }
    return neighbors;
  }

  clear() {
    this.nodes = [];
    this.edges = [];
    this._nextNodeId = 0;
    this._nextEdgeId = 0;
  }

  // Builds a random spanning tree first (so the demo graph is always
  // connected), then sprinkles in extra edges up to edgeProbability.
  generateRandom(nodeCount, width, height, edgeProbability = 0.2) {
    this.clear();
    const margin = 60;
    for (let i = 0; i < nodeCount; i++) {
      const x = margin + Math.random() * Math.max(1, width - margin * 2);
      const y = margin + Math.random() * Math.max(1, height - margin * 2);
      this.addNode(x, y);
    }

    for (let i = 1; i < nodeCount; i++) {
      const target = Math.floor(Math.random() * i);
      this.addEdge(this.nodes[i].id, this.nodes[target].id, randomWeight());
    }

    for (let i = 0; i < nodeCount; i++) {
      for (let j = i + 1; j < nodeCount; j++) {
        const a = this.nodes[i].id;
        const b = this.nodes[j].id;
        if (this.findEdge(a, b)) continue;
        if (Math.random() < edgeProbability) {
          this.addEdge(a, b, randomWeight());
        }
      }
    }
  }
}

function randomWeight() {
  return Math.floor(Math.random() * 19) + 1; // 1-19
}
