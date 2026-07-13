import { COLORS, NodeState, EdgeState, NODE_RADIUS } from './constants.js';

// Draws the current graph state to a canvas. Visual state (which node/edge
// is in which NodeState/EdgeState) is passed in per draw() call rather than
// stored here, so the animation engine can drive highlighting without the
// renderer knowing anything about algorithms.
export class GraphRenderer {
  constructor(canvas, graph, { onResize } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.graph = graph;
    this.resize();

    // getBoundingClientRect() at construction time can race the container's
    // flex layout (returning a 0x0 rect before it settles), which would
    // otherwise permanently leave the canvas with a zero-size backing
    // buffer since nothing besides a real window resize would call
    // resize() again. ResizeObserver reports the container's actual size
    // as soon as it's known, and again on every subsequent change.
    new ResizeObserver(() => {
      this.resize();
      onResize?.();
    }).observe(canvas);
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  getNodeAt(x, y) {
    // Iterate in reverse so the most recently added (visually on-top) node wins.
    for (let i = this.graph.nodes.length - 1; i >= 0; i--) {
      const node = this.graph.nodes[i];
      const dx = x - node.x;
      const dy = y - node.y;
      if (dx * dx + dy * dy <= NODE_RADIUS * NODE_RADIUS) return node;
    }
    return null;
  }

  draw({ selectedNodeId = null, nodeStates = {}, edgeStates = {}, distanceLabels = {} } = {}) {
    const { ctx, width, height } = this;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, width, height);

    for (const edge of this.graph.edges) {
      this._drawEdge(edge, edgeStates[edge.id] ?? EdgeState.DEFAULT);
    }
    for (const node of this.graph.nodes) {
      const state = node.id === selectedNodeId ? NodeState.SELECTED : nodeStates[node.id] ?? NodeState.DEFAULT;
      this._drawNode(node, state, distanceLabels[node.id]);
    }
  }

  _drawNode(node, state, distance) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(node.x, node.y, NODE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.node[state] ?? COLORS.node.default;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.node.stroke;
    ctx.stroke();

    ctx.fillStyle = COLORS.node.text;
    ctx.font = '600 14px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(node.label, node.x, node.y);

    // Dijkstra's tentative/final distance, drawn as a small pill below the
    // node so it doesn't collide with the node's own letter label. Only
    // rendered once a distance is actually known (Infinity/unreached nodes
    // get no annotation at all, same as their "unvisited" default color).
    if (distance !== undefined) {
      const label = Number.isFinite(distance) ? String(distance) : '∞';
      const y = node.y + NODE_RADIUS + 15;
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      const textWidth = ctx.measureText(label).width;
      ctx.fillStyle = COLORS.background;
      ctx.fillRect(node.x - textWidth / 2 - 5, y - 9, textWidth + 10, 18);
      ctx.fillStyle = COLORS.distanceLabel;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, node.x, y);
    }
  }

  _drawEdge(edge, state) {
    const { ctx, graph } = this;
    const from = graph.getNode(edge.from);
    const to = graph.getNode(edge.to);
    if (!from || !to) return;

    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const startX = from.x + Math.cos(angle) * NODE_RADIUS;
    const startY = from.y + Math.sin(angle) * NODE_RADIUS;
    const endX = to.x - Math.cos(angle) * NODE_RADIUS;
    const endY = to.y - Math.sin(angle) * NODE_RADIUS;

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = COLORS.edge[state] ?? COLORS.edge.default;
    ctx.lineWidth = state === EdgeState.DEFAULT ? 2 : 3;
    ctx.stroke();

    if (graph.directed) {
      this._drawArrowhead(endX, endY, angle, COLORS.edge[state] ?? COLORS.edge.default);
    }

    const midX = (startX + endX) / 2;
    const midY = (startY + endY) / 2;
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(midX - 12, midY - 9, 24, 18);
    ctx.fillStyle = COLORS.edge.text;
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(edge.weight), midX, midY);
  }

  _drawArrowhead(x, y, angle, color) {
    const { ctx } = this;
    const size = 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - size * Math.cos(angle - Math.PI / 7), y - size * Math.sin(angle - Math.PI / 7));
    ctx.lineTo(x - size * Math.cos(angle + Math.PI / 7), y - size * Math.sin(angle + Math.PI / 7));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}
