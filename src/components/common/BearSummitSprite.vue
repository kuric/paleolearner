<template>
  <div class="bear-stage" :style="{ width: `${size}px`, height: `${size}px` }">
    <div
      v-if="hasStarted"
      :key="animKey"
      class="bear-motion-wrapper is-playing"
      :style="wrapperStyle"
      @animationend.self="handleAnimationEnd"
    >
      <div
        class="bear-summit-sprite is-playing"
        :style="spriteStyle"
        role="img"
        :aria-label="alt"
      />
    </div>
    <div v-else class="bear-summit-sprite" :style="staticStyle" role="img" :aria-label="alt" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useSoundEffects } from 'src/composables/useSoundEffects';

interface Props {
  src?: string;
  size?: number;
  duration?: number;
  loop?: boolean;
  autoplay?: boolean;
  withSound?: boolean;
  alt?: string;
}

const props = withDefaults(defineProps<Props>(), {
  src: 'src/assets/map/bear-summit-sprite.webp',
  size: 200,
  duration: 2400,
  loop: false,
  autoplay: true,
  withSound: true,
  alt: 'Ведмідь підіймається на вершину гори і радісно підстрибує',
});

const emit = defineEmits<{
  (e: 'finished'): void;
}>();

const { playIrankarapteChime } = useSoundEffects();

const hasStarted = ref(props.autoplay);
const animKey = ref(0);
let soundTimer: ReturnType<typeof setTimeout> | null = null;

const wrapperStyle = computed(() => ({
  animationDuration: `${props.duration}ms`,
  animationIterationCount: props.loop ? 'infinite' : '1',
  animationFillMode: 'forwards',
}));

const staticStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  backgroundImage: `url("${props.src}")`,
  backgroundSize: '600% 100%',
}));

const spriteStyle = computed(() => ({
  ...staticStyle.value,
  animationDuration: `${props.duration}ms`,
  animationIterationCount: props.loop ? 'infinite' : '1',
  animationFillMode: 'forwards',
}));

function clearSoundTimer() {
  if (soundTimer !== null) {
    clearTimeout(soundTimer);
    soundTimer = null;
  }
}

function triggerAudio() {
  clearSoundTimer();
  if (!props.withSound) return;
  soundTimer = setTimeout(
    () => {
      playIrankarapteChime();
    },
    Math.round(props.duration * 0.2),
  );
}

function handleAnimationEnd() {
  if (!props.loop) {
    emit('finished');
  }
}

function play() {
  hasStarted.value = true;
  animKey.value += 1;
  triggerAudio();
}

function stop() {
  hasStarted.value = false;
  clearSoundTimer();
}

onMounted(() => {
  if (props.autoplay) {
    play();
  }
});

onBeforeUnmount(() => clearSoundTimer());

watch(
  () => props.autoplay,
  (val) => {
    if (val) play();
    else stop();
  },
);

defineExpose({ play, stop });
</script>

<style scoped>
.bear-stage {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
  user-select: none;
}

.bear-motion-wrapper {
  will-change: transform;
  transform-origin: bottom center;
}

.bear-motion-wrapper.is-playing {
  animation-name: bear-smooth-physics;
  animation-timing-function: ease-in-out;
}

.bear-summit-sprite {
  background-repeat: no-repeat;
  background-position: 0% 50%;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.14));
}

.bear-summit-sprite.is-playing {
  animation-name: bear-climb-and-jump;
  animation-timing-function: steps(5, end);
}

@keyframes bear-climb-and-jump {
  0% {
    background-position: 0% 50%;
  }
  100% {
    background-position: 100% 50%;
  }
}

@keyframes bear-smooth-physics {
  0% {
    transform: translateY(6px) rotate(-2deg) scale(0.98);
  }
  16% {
    transform: translateY(0px) rotate(2deg) scale(1);
  }
  33% {
    transform: translateY(4px) rotate(-1.5deg) scale(0.99);
  }
  50% {
    transform: translateY(4px) rotate(0deg) scale(1.04, 0.94);
  }
  68% {
    transform: translateY(-16px) rotate(0deg) scale(0.96, 1.06);
  }
  84% {
    transform: translateY(3px) rotate(0deg) scale(1.03, 0.96);
  }
  100% {
    transform: translateY(0px) rotate(0deg) scale(1, 1);
  }
}
</style>
