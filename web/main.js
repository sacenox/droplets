import { createCamera } from './camera.js';
import { loadEngine, STEP_SECONDS } from './engine.js';
import { createRenderer } from './renderer.js';

const LONGEST_FRAME_SECONDS = 0.1;
const MOST_DROPLETS = 100;
const options = new URLSearchParams(location.search);
const count = Math.min(Math.max(Math.trunc(Number(options.get('count') ?? 36)), 1), MOST_DROPLETS);
const canvas = document.getElementById('view');

try {
  const engine = await loadEngine(count);
  const draw = createRenderer(canvas, engine);
  const camera = createCamera(canvas, options);
  let last = performance.now();
  let unspent = 0;

  function tick(now) {
    const dt = Math.min(Math.max(now - last, 0) / 1000, LONGEST_FRAME_SECONDS);
    last = now;
    unspent += dt;
    for (; unspent >= STEP_SECONDS; unspent -= STEP_SECONDS) engine.advance();
    const width = Math.round(canvas.clientWidth * devicePixelRatio);
    const tall = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== width || canvas.height !== tall) Object.assign(canvas, { width, height: tall });
    draw(engine.frame(width / tall, camera.step(dt), unspent / STEP_SECONDS));
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
} catch (error) {
  const problem = document.getElementById('problem');
  problem.textContent = error.message;
  problem.hidden = false;
  throw error;
}
