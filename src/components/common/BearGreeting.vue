<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSoundEffects } from 'src/composables/useSoundEffects';

const DEFAULT_NAMES = new Set(['', 'learner', 'учень']);

const props = withDefaults(
  defineProps<{
    autoPlay?: boolean;
    showCaption?: boolean;
    fullscreen?: boolean;
    autoCloseMs?: number;
    userName?: string;
  }>(),
  {
    autoPlay: true,
    showCaption: true,
    fullscreen: false,
    autoCloseMs: 3800,
    userName: '',
  },
);

const emit = defineEmits<{
  greet: [];
  finished: [];
}>();

const { t, locale } = useI18n();
const { playIrankarapteChime } = useSoundEffects();
const isAnimating = shallowRef(false);
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let rafId1: number | null = null;
let rafId2: number | null = null;

const customName = computed(() => {
  const trimmed = props.userName.trim();
  return DEFAULT_NAMES.has(trimmed.toLowerCase()) ? '' : trimmed;
});

const greetingWord = computed(() =>
  customName.value ? `Irankarapte, ${customName.value}!` : 'Irankarapte!',
);

const labelText = computed(() =>
  locale.value === 'uk-UA'
    ? 'Дозвольте м’яко торкнутися вашого серця'
    : 'Let me softly touch your heart',
);

const rootClasses = computed(() => ({
  'is-playing': isAnimating.value,
  'bear-greeting--fullscreen': props.fullscreen,
}));

function clearTimers() {
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  if (rafId1 !== null) {
    cancelAnimationFrame(rafId1);
    rafId1 = null;
  }
  if (rafId2 !== null) {
    cancelAnimationFrame(rafId2);
    rafId2 = null;
  }
}

function dismiss() {
  clearTimers();
  emit('finished');
}

function replayGreeting() {
  isAnimating.value = false;
  if (rafId1 !== null) cancelAnimationFrame(rafId1);
  if (rafId2 !== null) cancelAnimationFrame(rafId2);
  rafId1 = requestAnimationFrame(() => {
    rafId2 = requestAnimationFrame(() => {
      isAnimating.value = true;
      playIrankarapteChime();
      emit('greet');
    });
  });
}

function handleActivate() {
  if (props.fullscreen) {
    dismiss();
  } else {
    replayGreeting();
  }
}

onMounted(() => {
  if (props.autoPlay) {
    replayGreeting();
  }
  if (props.fullscreen && props.autoCloseMs > 0) {
    closeTimer = setTimeout(dismiss, props.autoCloseMs);
  }
});

onUnmounted(() => {
  clearTimers();
});
</script>

<template>
  <div
    class="bear-greeting"
    :class="rootClasses"
    role="button"
    tabindex="0"
    :aria-label="labelText"
    @click="handleActivate"
    @keydown.enter.prevent="handleActivate"
    @keydown.space.prevent="handleActivate"
    @keydown.escape.prevent="props.fullscreen && dismiss()"
  >
    <div class="bear-greeting__stage">
      <!-- М'яке золоте сяйво серця під час жесту -->
      <div class="bear-greeting__aura" aria-hidden="true" />

      <svg viewBox="0 0 220 230" class="bear-greeting__svg" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="furGrad" cx="50%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#9c6b43" />
            <stop offset="100%" stop-color="#6b4426" />
          </radialGradient>
          <radialGradient id="snoutGrad" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stop-color="#f3d5b5" />
            <stop offset="100%" stop-color="#d4a373" />
          </radialGradient>
          <linearGradient id="bandGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#1e3a8a" />
            <stop offset="50%" stop-color="#2563eb" />
            <stop offset="100%" stop-color="#1e3a8a" />
          </linearGradient>
        </defs>

        <!-- Тінь під ведмедем -->
        <ellipse cx="110" cy="216" rx="52" ry="9" fill="rgba(0, 0, 0, 0.35)" />

        <!-- Нижні лапи -->
        <g class="bear-legs">
          <rect x="74" y="176" width="26" height="36" rx="13" fill="#5c3a21" />
          <rect x="120" y="176" width="26" height="36" rx="13" fill="#5c3a21" />
          <ellipse cx="87" cy="210" rx="15" ry="7" fill="#4a2e1a" />
          <ellipse cx="133" cy="210" rx="15" ry="7" fill="#4a2e1a" />
        </g>

        <!-- Тулуб -->
        <g class="bear-torso">
          <ellipse cx="110" cy="146" rx="48" ry="52" fill="url(#furGrad)" />
          <!-- Світла пляма на грудях -->
          <ellipse cx="110" cy="148" rx="30" ry="34" fill="#c69c72" opacity="0.55" />
          <!-- Традиційний пояс / комір айну -->
          <path d="M 67 125 Q 110 140 153 125 L 156 135 Q 110 150 64 135 Z" fill="#1e3a8a" />
          <path
            d="M 74 130 L 82 126 L 90 132 L 98 126 L 106 133 L 114 133 L 122 126 L 130 132 L 138 126 L 146 130"
            fill="none"
            stroke="#93c5fd"
            stroke-width="2"
            stroke-linecap="round"
          />
        </g>

        <!-- Голова (нахиляється у фазі поклону) -->
        <g class="bear-head">
          <!-- Вуха -->
          <circle cx="72" cy="46" r="15" fill="#6b4426" />
          <circle cx="72" cy="46" r="8" fill="#d4a373" />
          <circle cx="148" cy="46" r="15" fill="#6b4426" />
          <circle cx="148" cy="46" r="8" fill="#d4a373" />

          <!-- Основа голови -->
          <ellipse cx="110" cy="76" rx="46" ry="40" fill="url(#furGrad)" />

          <!-- Традиційна пов'язка айну (Матанпусі) -->
          <path d="M 65 62 Q 110 70 155 62 L 153 50 Q 110 57 67 50 Z" fill="url(#bandGrad)" />
          <!-- Геометричний орнамент айну на пов'язці -->
          <path
            d="M 76 56 L 84 52 L 92 56 L 84 60 Z M 102 57 L 110 53 L 118 57 L 110 61 Z M 128 56 L 136 52 L 144 56 L 136 60 Z"
            fill="none"
            stroke="#e0f2fe"
            stroke-width="1.8"
          />

          <!-- Мордочка -->
          <ellipse cx="110" cy="88" rx="22" ry="16" fill="url(#snoutGrad)" />
          <!-- Ніс -->
          <ellipse cx="110" cy="81" rx="7" ry="5" fill="#2b1b12" />
          <!-- Усмішка -->
          <path
            d="M 101 92 Q 110 99 119 92"
            fill="none"
            stroke="#3e2723"
            stroke-width="2.5"
            stroke-linecap="round"
          />

          <!-- Відкриті очі -->
          <g class="bear-eyes-open">
            <circle cx="91" cy="74" r="4.2" fill="#1f130c" />
            <circle cx="92.3" cy="72.7" r="1.4" fill="#ffffff" />
            <circle cx="129" cy="74" r="4.2" fill="#1f130c" />
            <circle cx="130.3" cy="72.7" r="1.4" fill="#ffffff" />
          </g>

          <!-- Заплющені від пошани очі (з'являються під час вклону) -->
          <g class="bear-eyes-closed">
            <path
              d="M 85 75 Q 91 70 97 75"
              fill="none"
              stroke="#1f130c"
              stroke-width="2.6"
              stroke-linecap="round"
            />
            <path
              d="M 123 75 Q 129 70 135 75"
              fill="none"
              stroke="#1f130c"
              stroke-width="2.6"
              stroke-linecap="round"
            />
          </g>
        </g>

        <!-- Ліва лапа (передня анімована площина) -->
        <g class="bear-arm bear-arm--left">
          <path
            d="M 66 130 C 52 142, 72 156, 98 148"
            fill="none"
            stroke="#7c5030"
            stroke-width="20"
            stroke-linecap="round"
          />
          <!-- Долоня повернута вгору -->
          <ellipse cx="100" cy="147" rx="12" ry="8" fill="#d4a373" />
        </g>

        <!-- Права лапа (передня анімована площина) -->
        <g class="bear-arm bear-arm--right">
          <path
            d="M 154 130 C 168 142, 148 156, 122 148"
            fill="none"
            stroke="#7c5030"
            stroke-width="20"
            stroke-linecap="round"
          />
          <!-- Долоня повернута вгору -->
          <ellipse cx="120" cy="147" rx="12" ry="8" fill="#d4a373" />
        </g>
      </svg>
    </div>

    <!-- Підпис-підказка привітання -->
    <div v-if="showCaption" class="bear-greeting__caption">
      <span class="ainu-word">{{ greetingWord }}</span>
      <span class="ainu-sub">{{ labelText }}</span>
    </div>

    <div v-if="fullscreen" class="bear-greeting__hint">
      {{ t('common.tapToContinue') }}
    </div>
  </div>
</template>

<style scoped lang="scss">
.bear-greeting {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  user-select: none;

  &--fullscreen {
    position: fixed;
    inset: 0;
    z-index: 9999;
    display: flex;
    justify-content: center;
    padding: 24px;
    background: radial-gradient(circle at 50% 38%, #1e293b 0%, #0f172a 72%, #090d16 100%);

    .bear-greeting__aura {
      width: 240px;
      height: 240px;
    }

    .bear-greeting__svg {
      width: min(72vw, 280px);
      height: auto;
    }

    .bear-greeting__caption {
      margin-top: 20px;
      padding: 12px 24px;
      border-radius: 18px;
      max-width: 340px;

      .ainu-word {
        font-size: 1.5rem;
      }

      .ainu-sub {
        margin-top: 4px;
        font-size: 0.9rem;
      }
    }
  }

  &__stage {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  &__aura {
    position: absolute;
    top: 42%;
    left: 50%;
    width: 110px;
    height: 110px;
    transform: translate(-50%, -50%) scale(0.6);
    border-radius: 50%;
    background: radial-gradient(circle, rgba(251, 191, 36, 0.45) 0%, transparent 70%);
    opacity: 0;
    pointer-events: none;
  }

  &__svg {
    width: 170px;
    height: 178px;
    overflow: visible;
    filter: drop-shadow(0 8px 16px rgba(0, 0, 0, 0.45));
  }

  &__caption {
    margin-top: 4px;
    padding: 6px 14px;
    border-radius: 14px;
    background: rgba(15, 23, 42, 0.78);
    border: 1px solid rgba(251, 191, 36, 0.35);
    text-align: center;
    backdrop-filter: blur(8px);

    .ainu-word {
      display: block;
      font-weight: 800;
      font-size: 1rem;
      color: #fde68a;
      letter-spacing: 0.4px;
    }

    .ainu-sub {
      display: block;
      font-size: 0.72rem;
      color: rgba(255, 255, 255, 0.8);
    }
  }

  &__hint {
    margin-top: 18px;
    font-size: 0.8rem;
    color: rgba(255, 255, 255, 0.55);
    letter-spacing: 0.02em;
  }
}

/* Точки обертання для голови та лап */
.bear-head {
  transform-origin: 110px 108px;
}

.bear-arm--left {
  transform-origin: 66px 130px;
}

.bear-arm--right {
  transform-origin: 154px 130px;
}

.bear-eyes-closed {
  opacity: 0;
}

/* ---------- 5-фазна анімація привітання Іранкарапте (3.2 сек) ---------- */
.bear-greeting.is-playing {
  .bear-arm--left {
    animation: irankarapteLeftArm 3.2s cubic-bezier(0.4, 0, 0.2, 1) forwards;
  }

  .bear-arm--right {
    animation: irankarapteRightArm 3.2s cubic-bezier(0.4, 0, 0.2, 1) forwards;
  }

  .bear-head {
    animation: irankarapteBow 3.2s cubic-bezier(0.4, 0, 0.2, 1) forwards;
  }

  .bear-eyes-open {
    animation: eyesOpenToggle 3.2s linear forwards;
  }

  .bear-eyes-closed {
    animation: eyesClosedToggle 3.2s linear forwards;
  }

  .bear-greeting__aura {
    animation: heartGlow 3.2s ease-in-out forwards;
  }
}

@keyframes irankarapteLeftArm {
  0% {
    transform: rotate(22deg) translate(-2px, 12px);
  }
  18% {
    transform: rotate(0deg) translate(2px, 0px);
  }
  26% {
    transform: rotate(-2deg) translate(5px, -2px);
  }
  34% {
    transform: rotate(2deg) translate(1px, 2px);
  }
  48% {
    transform: rotate(-4deg) translate(-5px, -2px);
  }
  64% {
    transform: rotate(4deg) translate(7px, -2px);
  }
  82%,
  100% {
    transform: rotate(-6deg) translate(6px, -22px);
  }
}

@keyframes irankarapteRightArm {
  0% {
    transform: rotate(-22deg) translate(2px, 12px);
  }
  18% {
    transform: rotate(0deg) translate(-2px, 0px);
  }
  26% {
    transform: rotate(-2deg) translate(-5px, 2px);
  }
  34% {
    transform: rotate(2deg) translate(-1px, -2px);
  }
  48% {
    transform: rotate(-4deg) translate(-7px, -2px);
  }
  64% {
    transform: rotate(4deg) translate(5px, -2px);
  }
  82%,
  100% {
    transform: rotate(6deg) translate(-6px, -22px);
  }
}

/* Шанобливий поклін головою у фінальній фазі (підняття долонь до підборіддя) */
@keyframes irankarapteBow {
  0%,
  68% {
    transform: translateY(0px) rotate(0deg);
  }
  82%,
  100% {
    transform: translateY(7px) rotate(4deg);
  }
}

@keyframes eyesOpenToggle {
  0%,
  72% {
    opacity: 1;
  }
  76%,
  100% {
    opacity: 0;
  }
}

@keyframes eyesClosedToggle {
  0%,
  72% {
    opacity: 0;
  }
  76%,
  100% {
    opacity: 1;
  }
}

@keyframes heartGlow {
  0%,
  15% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.6);
  }
  50% {
    opacity: 0.7;
    transform: translate(-50%, -50%) scale(1.05);
  }
  85% {
    opacity: 0.95;
    transform: translate(-50%, -50%) scale(1.2);
  }
  100% {
    opacity: 0.4;
    transform: translate(-50%, -50%) scale(1);
  }
}
</style>
