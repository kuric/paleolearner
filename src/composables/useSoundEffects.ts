// Синтезатор звукових ефектів на базі Web Audio API (0 КБ зовнішніх файлів).
// Працює повністю офлайн на Linux, Android і у браузері.

import { useAppStore } from 'src/stores/useAppStore';

let sharedCtx: AudioContext | null = null;
let sharedOutput: AudioNode | null = null;

function getAudioGraph(): { ctx: AudioContext; output: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();

    // Легкий компресор + теплий дерев'яний delay-хвіст (імітація резонансу корпусу тонкорі)
    const compressor = sharedCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, sharedCtx.currentTime);
    compressor.knee.setValueAtTime(18, sharedCtx.currentTime);
    compressor.ratio.setValueAtTime(4, sharedCtx.currentTime);

    const master = sharedCtx.createGain();
    master.gain.setValueAtTime(0.85, sharedCtx.currentTime);

    const delay = sharedCtx.createDelay(0.5);
    delay.delayTime.setValueAtTime(0.18, sharedCtx.currentTime);

    const delayFilter = sharedCtx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.setValueAtTime(1350, sharedCtx.currentTime);

    const feedback = sharedCtx.createGain();
    feedback.gain.setValueAtTime(0.26, sharedCtx.currentTime);

    const wet = sharedCtx.createGain();
    wet.gain.setValueAtTime(0.28, sharedCtx.currentTime);

    // Dry шлях
    master.connect(compressor);
    // Wet (акустичний хвіст) шлях
    master.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(delay);
    delayFilter.connect(wet);
    wet.connect(compressor);

    compressor.connect(sharedCtx.destination);
    sharedOutput = master;
  }

  return { ctx: sharedCtx, output: sharedOutput! };
}

/**
 * Щипок однієї "струни" тонкорі:
 * основний тон (triangle) + 2-га і 3-тя гармоніки (sine) через динамічний lowpass-фільтр.
 */
function pluckString(
  ctx: AudioContext,
  destination: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  velocity: number,
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.2, startAt);
  filter.frequency.setValueAtTime(Math.min(freq * 9, 3200), startAt);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(freq * 1.8, 380),
    startAt + duration * 0.75,
  );

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(velocity, startAt + 0.018);
  env.gain.exponentialRampToValueAtTime(velocity * 0.45, startAt + 0.14);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  filter.connect(env);
  env.connect(destination);

  const harmonics: Array<{ type: OscillatorType; mult: number; level: number; decay: number }> = [
    { type: 'triangle', mult: 1, level: 0.78, decay: duration },
    { type: 'sine', mult: 2, level: 0.24, decay: duration * 0.65 },
    { type: 'sine', mult: 3, level: 0.1, decay: duration * 0.4 },
  ];

  for (const h of harmonics) {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = h.type;
    osc.frequency.setValueAtTime(freq * h.mult, startAt);
    oscGain.gain.setValueAtTime(h.level, startAt);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, startAt + h.decay);

    osc.connect(oscGain);
    oscGain.connect(filter);

    osc.start(startAt);
    osc.stop(startAt + h.decay + 0.05);
  }
}

export function useSoundEffects() {
  const appStore = useAppStore();

  /**
   * Теплий 5-струнний перебір у пентатоніці (стилізація під айнський тонкорі),
   * розрахований на 3.2-секундну анімацію жесту "Irankarapte".
   */
  function playIrankarapteChime() {
    if (!appStore.sfxEnabled) return;
    const graph = getAudioGraph();
    if (!graph) return;
    const { ctx, output } = graph;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        /* autoplay policy може заблокувати звук до першого кліку */
      });
    }

    const now = ctx.currentTime + 0.02;
    // D3, A3, D4, E4, F#4 — теплий 5-струнний стрій у ре-мажорній пентатоніці
    const strings: Array<{ freq: number; offset: number; dur: number; vel: number }> = [
      { freq: 146.83, offset: 0.0, dur: 2.3, vel: 0.18 },
      { freq: 220.0, offset: 0.24, dur: 2.1, vel: 0.15 },
      { freq: 293.66, offset: 0.52, dur: 1.9, vel: 0.13 },
      { freq: 329.63, offset: 0.8, dur: 1.9, vel: 0.12 },
      { freq: 369.99, offset: 1.12, dur: 2.15, vel: 0.14 },
    ];

    for (const s of strings) {
      pluckString(ctx, output, s.freq, now + s.offset, s.dur, s.vel);
    }
    // М'який фінальний відгук октави на поклоні головою (~2.25 с)
    pluckString(ctx, output, 293.66, now + 2.25, 1.4, 0.09);
  }

  return { playIrankarapteChime };
}
