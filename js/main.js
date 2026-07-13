import { Graph } from './graph.js';
import { GraphRenderer } from './render.js';
import { AnimationEngine } from './animationEngine.js';
import { NodeState, EdgeState } from './constants.js';
import { bfs } from './algorithms/bfs.js';
import { dfs } from './algorithms/dfs.js';
import { dijkstra } from './algorithms/dijkstra.js';

const canvas = document.getElementById('graphCanvas');
const directedToggle = document.getElementById('directedToggle');
const randomGraphBtn = document.getElementById('randomGraphBtn');
const clearGraphBtn = document.getElementById('clearGraphBtn');
const algorithmSelect = document.getElementById('algorithmSelect');
const selectSourcesBtn = document.getElementById('selectSourcesBtn');
const matrixPanel = document.getElementById('matrixPanel');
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
  onStepChange: () => render(),
});

const DEFAULT_STATUS = 'Click empty canvas to add a node. Click two nodes to connect them.';
const ALGORITHMS = { bfs, dfs, dijkstra };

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
  matrixPanel.classList.toggle('hidden', algorithmSelect.value !== 'floydWarshall');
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
    if (startNodeIds.size === 0) {
      setStatus('Select at least one start node ("Select Start Node(s)") before running.');
      return;
    }
    const steps = runAlgorithm(graph, Array.from(startNodeIds));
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
