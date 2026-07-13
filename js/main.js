import { Graph } from './graph.js';
import { GraphRenderer } from './render.js';
import { AnimationEngine } from './animationEngine.js';
import { NodeState, EdgeState, CellState, COLORS } from './constants.js';
import { bfs } from './algorithms/bfs.js';
import { dfs } from './algorithms/dfs.js';
import { dijkstra } from './algorithms/dijkstra.js';
import { floydWarshall } from './algorithms/floydWarshall.js';

const canvas = document.getElementById('graphCanvas');
const directedToggle = document.getElementById('directedToggle');
const randomGraphBtn = document.getElementById('randomGraphBtn');
const clearGraphBtn = document.getElementById('clearGraphBtn');
const algorithmSelect = document.getElementById('algorithmSelect');
const selectSourcesBtn = document.getElementById('selectSourcesBtn');
const matrixPanel = document.getElementById('matrixPanel');
const matrixGrid = document.getElementById('matrixGrid');
const statusText = document.getElementById('statusText');
const speedSlider = document.getElementById('speedSlider');
const playPauseBtn = document.getElementById('playPauseBtn');
const stepBackBtn = document.getElementById('stepBackBtn');
const stepForwardBtn = document.getElementById('stepForwardBtn');
const resetBtn = document.getElementById('resetBtn');

const graph = new Graph();
const renderer = new GraphRenderer(canvas, graph, { onResize: () => render() });

const engine = new AnimationEngine({
  steps: [],
  speed: Number(speedSlider.value),
  onStepChange: () => updateView(),
});

const DEFAULT_STATUS = 'Click empty canvas to add a node. Click two nodes to connect them.';
const ALGORITHMS = { bfs, dfs, dijkstra, floydWarshall };
// Floyd-Warshall is all-pairs, not single-source -- it ignores start nodes
// entirely, unlike the other three which all need at least one.
const NEEDS_START_NODE = { bfs: true, dfs: true, dijkstra: true, floydWarshall: false };

let selectedSourceNode = null; // node awaiting a second click to form an edge
let dragState = null; // { node, offsetX, offsetY, moved }
let pendingClickPos = null; // mousedown position on empty canvas, confirmed into a new node on mouseup
let selectingSources = false; // true while the "Select Start Node(s)" toggle is active
let startNodeIds = new Set(); // multi-source start nodes for algorithms that need one

const CLICK_MOVE_THRESHOLD = 4; // px of movement before a mousedown+up counts as a drag, not a click

// Folds steps[0..index] into cumulative { nodeStates, edgeStates } maps so
// stepping backward re-derives the correct highlight state instead of only
// supporting forward playback.
function computeHighlightState(steps, uptoIndex) {
  const nodeStates = {};
  const edgeStates = {};
  const distanceLabels = {};
  for (let i = 0; i <= uptoIndex; i++) {
    const step = steps[i];
    if (!step) continue;
    if (step.type === 'visit-node') {
      nodeStates[step.nodeId] = step.state;
    } else if (step.type === 'visit-edge') {
      edgeStates[step.edgeId] = step.state;
    } else if (step.type === 'distance-update') {
      distanceLabels[step.nodeId] = step.distance;
    } else if (step.type === 'path') {
      for (const nodeId of step.nodeIds) nodeStates[nodeId] = NodeState.PATH;
      for (const edgeId of step.edgeIds) edgeStates[edgeId] = EdgeState.PATH;
    }
  }
  return { nodeStates, edgeStates, distanceLabels };
}

function render() {
  const { nodeStates, edgeStates, distanceLabels } = computeHighlightState(engine.steps, engine.index);
  for (const id of startNodeIds) {
    if (nodeStates[id] === undefined) nodeStates[id] = NodeState.SELECTED;
  }
  renderer.draw({
    selectedNodeId: selectedSourceNode?.id ?? null,
    nodeStates,
    edgeStates,
    distanceLabels,
  });
}

// Folds Floyd-Warshall's matrix-init/pivot/matrix-update steps into the
// current dist matrix values (cumulative -- those are real data that
// persists) plus which cell should be highlighted for exactly this step
// (NOT cumulative -- highlights are meant to be transient, so stepping
// past a pivot/update lets earlier cells settle back to neutral instead of
// staying lit forever, matching "cells that don't change stay neutral").
function computeMatrixState(steps, uptoIndex) {
  let matrix = null;
  let currentPivot = null;
  for (let i = 0; i <= uptoIndex; i++) {
    const step = steps[i];
    if (!step) continue;
    if (step.type === 'matrix-init') {
      matrix = step.matrix.map((row) => row.slice());
    } else if (step.type === 'pivot') {
      currentPivot = step.k;
    } else if (step.type === 'matrix-update' && matrix) {
      matrix[step.i][step.j] = step.value;
    }
  }

  const currentStep = steps[uptoIndex];
  const flashCell = currentStep?.type === 'matrix-update' ? { i: currentStep.i, j: currentStep.j } : null;

  return { matrix, currentPivot, flashCell };
}

function makeMatrixCell(text, { header = false, state = null } = {}) {
  const cell = document.createElement('div');
  cell.className = header ? 'matrix-cell header' : 'matrix-cell';
  cell.textContent = text;
  if (state) {
    cell.style.background = COLORS.cell[state];
    cell.style.color = COLORS.cell.text;
    cell.style.borderColor = COLORS.cell.border;
  }
  return cell;
}

// Matrix row/column indices are graph.nodes' *array position*, assigned
// when floydWarshall(graph) ran -- this only stays valid as long as the
// graph hasn't been mutated since, which invalidateSteps() already
// guarantees (any add/clear/regenerate wipes engine.steps immediately).
function renderMatrix() {
  const { matrix, currentPivot, flashCell } = computeMatrixState(engine.steps, engine.index);
  matrixGrid.innerHTML = '';
  if (!matrix) return;

  const n = graph.nodes.length;
  matrixGrid.style.gridTemplateColumns = `repeat(${n + 1}, 1fr)`;

  matrixGrid.appendChild(makeMatrixCell('', { header: true }));
  for (const node of graph.nodes) {
    matrixGrid.appendChild(makeMatrixCell(node.label, { header: true }));
  }

  for (let i = 0; i < n; i++) {
    matrixGrid.appendChild(makeMatrixCell(graph.nodes[i].label, { header: true }));
    for (let j = 0; j < n; j++) {
      const value = matrix[i][j];
      const text = Number.isFinite(value) ? String(value) : '∞';
      let state = CellState.UNCHANGED;
      if (flashCell && flashCell.i === i && flashCell.j === j) {
        state = CellState.UPDATED;
      } else if (currentPivot !== null && (i === currentPivot || j === currentPivot)) {
        state = CellState.CURRENT;
      }
      matrixGrid.appendChild(makeMatrixCell(text, { state }));
    }
  }
}

function updateView() {
  render();
  renderMatrix();
}

function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function setStatus(message) {
  statusText.textContent = message;
}

// Any change to the graph, start nodes, directedness, or selected algorithm
// invalidates previously computed steps so Play recomputes fresh ones
// instead of animating a stale run.
function invalidateSteps() {
  engine.setSteps([]);
}

function addNodeAt(pos) {
  graph.addNode(pos.x, pos.y);
  invalidateSteps();
  setStatus('Node added. Click a node, then another, to connect them.');
  render();
}

function handleNodeClick(node) {
  if (!selectedSourceNode) {
    selectedSourceNode = node;
    setStatus(`Selected ${node.label}. Click another node to connect, or click it again to cancel.`);
    render();
    return;
  }

  if (selectedSourceNode.id === node.id) {
    selectedSourceNode = null;
    setStatus('Selection cleared.');
    render();
    return;
  }

  const weightInput = window.prompt(`Weight for edge ${selectedSourceNode.label} → ${node.label}:`, '1');
  if (weightInput !== null) {
    const weight = parseFloat(weightInput);
    if (!Number.isNaN(weight)) {
      graph.addEdge(selectedSourceNode.id, node.id, weight);
      invalidateSteps();
      setStatus(`Edge ${selectedSourceNode.label} → ${node.label} added.`);
    } else {
      setStatus('Edge weight must be a number. Edge not added.');
    }
  } else {
    setStatus('Edge creation cancelled.');
  }

  selectedSourceNode = null;
  render();
}

function toggleStartNode(node) {
  if (startNodeIds.has(node.id)) {
    startNodeIds.delete(node.id);
    setStatus(`Removed ${node.label} from start nodes. (${startNodeIds.size} selected)`);
  } else {
    startNodeIds.add(node.id);
    setStatus(`Added ${node.label} as a start node. (${startNodeIds.size} selected)`);
  }
  invalidateSteps();
  render();
}

canvas.addEventListener('mousedown', (e) => {
  const pos = getCanvasPos(e);
  const node = renderer.getNodeAt(pos.x, pos.y);
  if (node) {
    dragState = { node, offsetX: pos.x - node.x, offsetY: pos.y - node.y, moved: false };
    pendingClickPos = null;
  } else {
    dragState = null;
    pendingClickPos = pos;
  }
});

window.addEventListener('mousemove', (e) => {
  if (!dragState) return;
  const pos = getCanvasPos(e);
  if (!dragState.moved && distance(pos, { x: dragState.node.x + dragState.offsetX, y: dragState.node.y + dragState.offsetY }) > CLICK_MOVE_THRESHOLD) {
    dragState.moved = true;
  }
  if (dragState.moved) {
    dragState.node.x = pos.x - dragState.offsetX;
    dragState.node.y = pos.y - dragState.offsetY;
    render();
  }
});

window.addEventListener('mouseup', (e) => {
  const pos = getCanvasPos(e);

  if (dragState) {
    if (!dragState.moved) {
      if (selectingSources) {
        toggleStartNode(dragState.node);
      } else {
        handleNodeClick(dragState.node);
      }
    }
    dragState = null;
    return;
  }

  if (!selectingSources && pendingClickPos && distance(pendingClickPos, pos) <= CLICK_MOVE_THRESHOLD) {
    addNodeAt(pendingClickPos);
  }
  pendingClickPos = null;
});

directedToggle.addEventListener('change', () => {
  graph.directed = directedToggle.checked;
  invalidateSteps();
  render();
});

randomGraphBtn.addEventListener('click', () => {
  selectedSourceNode = null;
  startNodeIds = new Set();
  graph.generateRandom(7, renderer.width, renderer.height);
  invalidateSteps();
  setStatus('Random graph generated.');
  render();
});

clearGraphBtn.addEventListener('click', () => {
  selectedSourceNode = null;
  startNodeIds = new Set();
  graph.clear();
  invalidateSteps();
  setStatus('Graph cleared. Click empty canvas to add a node.');
  render();
});

algorithmSelect.addEventListener('change', () => {
  const isFloydWarshall = algorithmSelect.value === 'floydWarshall';
  matrixPanel.classList.toggle('hidden', !isFloydWarshall);
  // Floyd-Warshall's primary view is the matrix panel, not the graph --
  // dim the canvas rather than highlighting nodes/edges it never touches.
  canvas.classList.toggle('dimmed', isFloydWarshall);
  invalidateSteps();
});

selectSourcesBtn.addEventListener('click', () => {
  selectingSources = !selectingSources;
  selectSourcesBtn.classList.toggle('btn-active', selectingSources);
  selectedSourceNode = null;
  setStatus(
    selectingSources
      ? 'Click nodes to toggle them as start nodes. Click "Select Start Node(s)" again when done.'
      : DEFAULT_STATUS
  );
  render();
});

speedSlider.addEventListener('input', () => {
  engine.setSpeed(Number(speedSlider.value));
});

playPauseBtn.addEventListener('click', () => {
  if (engine.steps.length === 0) {
    const algorithmName = algorithmSelect.value;
    const runAlgorithm = ALGORITHMS[algorithmName];
    if (!runAlgorithm) {
      setStatus(`${algorithmSelect.options[algorithmSelect.selectedIndex].text} animation isn't implemented yet.`);
      return;
    }
    if (NEEDS_START_NODE[algorithmName] && startNodeIds.size === 0) {
      setStatus('Select at least one start node ("Select Start Node(s)") before running.');
      return;
    }
    const steps = NEEDS_START_NODE[algorithmName] ? runAlgorithm(graph, Array.from(startNodeIds)) : runAlgorithm(graph);
    if (steps.length === 0) {
      setStatus('Nothing to animate — add some nodes and edges first.');
      return;
    }
    engine.setSteps(steps);
  }

  if (engine.playing) {
    engine.pause();
  } else {
    engine.play();
  }
});

stepForwardBtn.addEventListener('click', () => engine.stepForward());
stepBackBtn.addEventListener('click', () => engine.stepBack());
resetBtn.addEventListener('click', () => engine.reset());

render();
