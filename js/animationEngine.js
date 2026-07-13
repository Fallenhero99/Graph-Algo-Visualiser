// Generic step player. It knows nothing about graphs, matrices, or any
// specific algorithm — it just walks an array of opaque "step" objects
// forward/backward and calls onStepChange(step, index) so the caller can
// decide how to render that step (highlight graph nodes/edges, or update
// a matrix grid). This is what lets BFS/DFS/Dijkstra and Floyd-Warshall
// share one set of play/pause/step/speed controls despite driving
// completely different views.
export class AnimationEngine {
  constructor({ steps = [], onStepChange = () => {}, speed = 5 } = {}) {
    this.steps = steps;
    this.index = -1;
    this.onStepChange = onStepChange;
    this.speed = speed;
    this.playing = false;
    this._timer = null;
  }

  setSteps(steps) {
    this.pause();
    this.steps = steps;
    this.index = -1;
    this._emit();
  }

  setSpeed(speed) {
    this.speed = speed;
    if (this.playing) {
      this.pause();
      this.play();
    }
  }

  play() {
    if (this.playing || this.index >= this.steps.length - 1) return;
    this.playing = true;
    const tick = () => {
      if (!this.playing) return;
      this.stepForward();
      if (this.index >= this.steps.length - 1) {
        this.pause();
        return;
      }
      this._timer = setTimeout(tick, this._intervalMs());
    };
    this._timer = setTimeout(tick, this._intervalMs());
  }

  pause() {
    this.playing = false;
    if (this._timer) clearTimeout(this._timer);
    this._timer = null;
  }

  stepForward() {
    if (this.index < this.steps.length - 1) {
      this.index++;
      this._emit();
    }
  }

  stepBack() {
    if (this.index > -1) {
      this.index--;
      this._emit();
    }
  }

  reset() {
    this.pause();
    this.index = -1;
    this._emit();
  }

  _intervalMs() {
    // speed is 1 (slow) - 10 (fast) -> 1000ms down to 100ms
    return 1100 - this.speed * 100;
  }

  _emit() {
    this.onStepChange(this.steps[this.index] ?? null, this.index);
  }
}
