const DEFAULT_X = 0;
const DEFAULT_Y = -0.55;
const DEFAULT_Z = 0;
const DEFAULT_YAW = 0;
const DEFAULT_PITCH = 0.0872665;
const MIN_HEIGHT = 1.8;
const MAX_HEIGHT = 28;
const MAX_YAW = 1.25;
const MIN_PITCH = -0.65;
const MAX_PITCH = 0.95;
const MIN_X = -18;
const MAX_X = 18;
const MIN_Y = -8;
const MAX_Y = 10;
const MIN_Z = -4;
const MAX_Z = 4;
const SMOOTH = 16;

function clamp(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

function numberParam(options, name, fallback) {
  const raw = options.get(name);
  if (raw === null) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function createCamera(canvas, options) {
  const home = {
    x: clamp(numberParam(options, 'x', DEFAULT_X), MIN_X, MAX_X),
    y: clamp(numberParam(options, 'y', DEFAULT_Y), MIN_Y, MAX_Y),
    z: clamp(numberParam(options, 'z', DEFAULT_Z), MIN_Z, MAX_Z),
    yaw: clamp(numberParam(options, 'yaw', DEFAULT_YAW), -MAX_YAW, MAX_YAW),
    pitch: clamp(numberParam(options, 'pitch', DEFAULT_PITCH), MIN_PITCH, MAX_PITCH),
    height: clamp(numberParam(options, 'height', 15.8), MIN_HEIGHT, MAX_HEIGHT),
  };
  const current = { ...home };
  const goal = { ...home };
  const pointers = new Map();
  const keys = new Set();
  let mode = null;
  let lastDrag = null;
  let lastPinch = null;

  function panBy(dx, dy) {
    const scale = goal.height / Math.max(canvas.clientHeight, 1);
    const cy = Math.cos(goal.yaw);
    const sy = Math.sin(goal.yaw);
    const sp = Math.sin(goal.pitch);
    const cp = Math.cos(goal.pitch);
    goal.x = clamp(goal.x - (dx * cy + dy * sy * sp) * scale, MIN_X, MAX_X);
    goal.y = clamp(goal.y + dy * cp * scale, MIN_Y, MAX_Y);
    goal.z = clamp(goal.z - (-dx * sy + dy * cy * sp) * scale, MIN_Z, MAX_Z);
  }

  function orbitBy(dx, dy) {
    const scale = 2.6 / Math.max(canvas.clientHeight, 1);
    goal.yaw = clamp(goal.yaw - dx * scale, -MAX_YAW, MAX_YAW);
    goal.pitch = clamp(goal.pitch + dy * scale, MIN_PITCH, MAX_PITCH);
  }

  function zoomBy(factor) {
    goal.height = clamp(goal.height * factor, MIN_HEIGHT, MAX_HEIGHT);
  }

  function reset() {
    Object.assign(goal, home);
  }

  function pinchState() {
    const [a, b] = [...pointers.values()];
    return {
      x: (a.x + b.x) * 0.5,
      y: (a.y + b.y) * 0.5,
      distance: Math.hypot(b.x - a.x, b.y - a.y),
    };
  }

  canvas.addEventListener('contextmenu', event => event.preventDefault());

  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      mode = event.button === 2 || event.button === 1 || event.shiftKey ? 'orbit' : 'pan';
      lastDrag = { x: event.clientX, y: event.clientY };
      lastPinch = null;
      canvas.classList.add('dragging');
    } else if (pointers.size === 2) {
      mode = 'pinch';
      lastPinch = pinchState();
    }
  });

  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && lastPinch) {
      const next = pinchState();
      if (next.distance > 1 && lastPinch.distance > 1) zoomBy(lastPinch.distance / next.distance);
      panBy(next.x - lastPinch.x, next.y - lastPinch.y);
      lastPinch = next;
      return;
    }
    if (pointers.size === 1 && lastDrag) {
      const dx = event.clientX - lastDrag.x;
      const dy = event.clientY - lastDrag.y;
      lastDrag = { x: event.clientX, y: event.clientY };
      if (mode === 'orbit') orbitBy(dx, dy);
      else panBy(dx, dy);
    }
  });

  function endPointer(event) {
    pointers.delete(event.pointerId);
    if (pointers.size === 1) {
      const [only] = pointers.values();
      mode = 'pan';
      lastDrag = { x: only.x, y: only.y };
      lastPinch = null;
    } else if (pointers.size === 0) {
      mode = null;
      lastDrag = null;
      lastPinch = null;
      canvas.classList.remove('dragging');
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('dblclick', reset);

  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    zoomBy(Math.exp(event.deltaY * scale * 0.0012));
  }, { passive: false });

  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'KeyR') {
      reset();
      return;
    }
    if ([
      'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract',
    ].includes(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
  });

  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  return {
    step(dt) {
      const move = goal.height * 0.65 * dt;
      const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const up = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      if (right !== 0 || up !== 0) {
        const cy = Math.cos(goal.yaw);
        const sy = Math.sin(goal.yaw);
        goal.x = clamp(goal.x + right * cy * move, MIN_X, MAX_X);
        goal.z = clamp(goal.z - right * sy * move, MIN_Z, MAX_Z);
        goal.y = clamp(goal.y + up * move, MIN_Y, MAX_Y);
      }
      const zoom = (keys.has('KeyQ') || keys.has('Minus') || keys.has('NumpadSubtract') ? 1 : 0)
        - (keys.has('KeyE') || keys.has('Equal') || keys.has('NumpadAdd') ? 1 : 0);
      if (zoom !== 0) zoomBy(Math.exp(zoom * 1.1 * dt));
      const blend = 1 - Math.exp(-dt * SMOOTH);
      for (const field of ['x', 'y', 'z', 'yaw', 'pitch', 'height']) {
        current[field] += (goal[field] - current[field]) * blend;
      }
      return current;
    },
  };
}
