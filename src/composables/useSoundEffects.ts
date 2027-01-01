// Синтезатор звукових ефектів на базі Web Audio API (0 КБ зовнішніх файлів).
// Працює повністю офлайн на Linux, Android і у браузері.
//
// Окрім мелодій (playIrankarapteChime) тут є приємні короткі кліки для кнопок:
//   • playTap()    — м'який дерев'яний "тук" (натискання кнопки);
//   • playToggle() — легке підсвічування (перемикачі/ті, що лишають стан);
//   • playSuccess()/playError() — відгук на правильну/неправильну відповідь.
// Глобальний делегат у src/boot/app.ts кличе playTap() на будь-якій кнопці
// застосунку, якщо увімкнено appStore.sfxEnabled.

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

function resumeIfSuspended(ctx: AudioContext) {
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      /* autoplay policy може заблокувати звук до першого кліку */
    });
  }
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

/** Короткий дерев'яний "тук" — така сама фактура, як у струни, лише дуже коротка. */
function woodTick(
  ctx: AudioContext,
  destination: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  velocity: number,
) {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, startAt);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.82, startAt + duration);

  const noise = ctx.createBufferSource();
  const noiseBuf = ctx.createBuffer(
    1,
    Math.max(1, Math.floor(ctx.sampleRate * 0.02)),
    ctx.sampleRate,
  );
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  noise.buffer = noiseBuf;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.06, startAt);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.02);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(velocity, startAt + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(freq * 6, 2600), startAt);

  osc.connect(env);
  noise.connect(noiseGain);
  noiseGain.connect(env);
  env.connect(lp);
  lp.connect(destination);

  osc.start(startAt);
  osc.stop(startAt + duration + 0.03);
  noise.start(startAt);
  noise.stop(startAt + 0.03);
}

export function useSoundEffects() {
  const appStore = useAppStore();

  function graphIfEnabled() {
    if (!appStore.sfxEnabled) return null;
    const graph = getAudioGraph();
    if (!graph) return null;
    resumeIfSuspended(graph.ctx);
    return graph;
  }

  /**
   * Теплий 5-струнний перебір у пентатоніці (стилізація під айнський тонкорі),
   * розрахований на 3.2-секундну анімацію жесту "Irankarapte".
   */
  function playIrankarapteChime() {
    const graph = graphIfEnabled();
    if (!graph) return;
    const { ctx, output } = graph;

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

  /** Короткий м'який клік для будь-якої кнопки. */
  function playTap() {
    const graph = graphIfEnabled();
    if (!graph) return;
    const { ctx, output } = graph;
    const now = ctx.currentTime + 0.005;
    // D4 + трохи вище — легкий дерев'яний акцент, не гучніший за голос
    woodTick(ctx, output, 440, now, 0.09, 0.09);
    woodTick(ctx, output, 660, now + 0.012, 0.07, 0.05);
  }

  /** Перемикач: два напівтонові "цоки" — коли стан змінюється. */
  function playToggle() {
    const graph = graphIfEnabled();
    if (!graph) return;
    const { ctx, output } = graph;
    const now = ctx.currentTime + 0.005;
    woodTick(ctx, output, 523.25, now, 0.07, 0.07);
    woodTick(ctx, output, 659.25, now + 0.05, 0.09, 0.07);
  }

  /** Правильна відповідь: дві струни у висхідній кварті. */
  function playSuccess() {
    const graph = graphIfEnabled();
    if (!graph) return;
    const { ctx, output } = graph;
    const now = ctx.currentTime + 0.01;
    pluckString(ctx, output, 440.0, now, 0.35, 0.12);
    pluckString(ctx, output, 587.33, now + 0.09, 0.5, 0.12);
  }

  /** Помилка: короткий низький тон без різного скрипу. */
  function playError() {
    const graph = graphIfEnabled();
    if (!graph) return;
    const { ctx, output } = graph;
    const now = ctx.currentTime + 0.01;
    woodTick(ctx, output, 196.0, now, 0.2, 0.1);
    woodTick(ctx, output, 155.56, now + 0.06, 0.24, 0.09);
  }

  return {
    playIrankarapteChime,
    playTap,
    playToggle,
    playSuccess,
    playError,
  };
}

/**
 * Глобальна делегація кліків: будь-яка кнопка (q-btn / button / елемент із
 * role=button або .q-item) отримує короткий звук натискання.
 * Повертає функцію зняття слухача.
 */
export function installGlobalButtonSounds(): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const appStore = useAppStore();
  const handler = (ev: Event) => {
    if (!appStore.sfxEnabled) return;
    const target = ev.target as HTMLElement | null;
    if (!target || !target.closest) return;
    const btn = target.closest(
      'button, .q-btn, [role="button"], .q-item, .q-btn-toggle, .q-tab, a.bottom-nav__item',
    );
    if (!btn) return;
    // Вимкнені кнопки не звучать
    if ((btn as HTMLButtonElement).disabled) return;
    if (btn.getAttribute && btn.getAttribute('aria-disabled') === 'true') return;
    // Клік по полю вводу/слайдеру — без звуку
    if (btn.closest('.q-field, .q-slider, .q-input')) return;
    try {
      const { playTap } = useSoundEffects();
      playTap();
    } catch {
      /* звук не критичний */
    }
  };
  document.addEventListener('click', handler, true);
  return () => document.removeEventListener('click', handler, true);
}
