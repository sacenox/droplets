const SOUND_NAMES = [
  null,
  'drip_spawn',
  'drop_land',
  'splat',
  'exit_vial',
  'float_open',
  'climb_grip',
  'skill_assign',
  'dig_carve',
  'bash_carve',
  'mine_carve',
  'steel_clink',
  'brick_lay',
  'brick_warn',
  'block_harden',
  'bomb_tick',
  'bomb_swell',
  'bomb_burst',
  'trap_pins',
  'trap_burner',
  'trap_press_slam',
  'trap_press_lift',
  'console_ampoule',
  'console_knob',
  'console_button',
  'nuke_arm',
  'nuke_fire',
  'drawer_slide',
  'cabinet_view',
  'level_win',
  'level_lose',
  'page_flip',
];

const MASTER_GAIN = 0.45;

async function fetchAudioBytes(name) {
  const res = await fetch(`audio/${name}.wav`);
  if (!res.ok) throw new Error(`Loading audio/${name}.wav failed with status ${res.status}. Run scripts/tool.sh synth-audio.`);
  return res.arrayBuffer();
}

export function createAudioPlayer() {
  const decoded = new Array(SOUND_NAMES.length).fill(null);
  const decoder = new OfflineAudioContext(1, 1, 48000);
  let ctx = null;
  let masterGain = null;
  let decodedCount = 0;
  let playedCount = 0;
  let lastMuted = false;

  const ready = Promise.all(SOUND_NAMES.map(async (name, i) => {
    if (!name) return;
    decoded[i] = await decoder.decodeAudioData(await fetchAudioBytes(name));
    decodedCount++;
  })).catch(err => {
    console.error('Loading audio cues failed:', err);
  });

  function unlock() {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.08;

      masterGain = ctx.createGain();
      masterGain.gain.value = lastMuted ? 0 : MASTER_GAIN;

      masterGain.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(err => {
        console.error('Resuming audio failed:', err);
      });
    }
  }

  function setMuted(muted) {
    lastMuted = muted;
    if (!ctx || !masterGain) return;
    masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime, 0.02);
  }

  function playEvents(data, count) {
    if (!ctx || ctx.state !== 'running' || !masterGain || count <= 0) return;
    const now = ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const off = i * 4;
      const id = Math.round(data[off]);
      const buf = decoded[id];
      if (!buf) continue;
      const pan = data[off + 1];
      const pitch = data[off + 2];
      const gain = data[off + 3];

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = pitch;

      const g = ctx.createGain();
      g.gain.value = gain;

      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      src.connect(panner).connect(g).connect(masterGain);
      src.start(now);
      playedCount++;
    }
  }

  return {
    ready,
    unlock,
    setMuted,
    playEvents,
    stats() {
      return {
        state: ctx ? ctx.state : 'uninitialized',
        decodedCount,
        totalCues: SOUND_NAMES.length - 1,
        playedCount,
        muted: lastMuted,
      };
    },
  };
}
