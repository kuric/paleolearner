<template>
  <transition name="fade-overlay">
    <div
      v-if="modelValue"
      class="summit-overlay"
      role="dialog"
      aria-modal="true"
      tabindex="0"
      :aria-label="t('lesson.allDoneTitle')"
      @click="finish"
      @keydown.enter.prevent="finish"
      @keydown.escape="finish"
    >
      <!-- Фонове сяйво -->
      <div class="summit-overlay__backdrop" aria-hidden="true" />
      <div class="summit-overlay__glow" aria-hidden="true" />

      <div class="summit-overlay__content">
        <div class="summit-overlay__badge">
          <q-icon name="emoji_events" color="amber-4" size="22px" />
          <span>{{ t('lesson.allDoneBadge') }}</span>
        </div>

        <!-- Ведмідь підіймається на вершину гори і радісно підстрибує -->
        <div class="summit-stage">
          <BearSummitSprite
            ref="bearRef"
            :size="spriteSize"
            :duration="duration"
            :loop="false"
            @finished="onAnimationFinished"
          />
        </div>

        <div class="summit-overlay__title">{{ t('lesson.allDoneTitle') }}</div>
        <div class="summit-overlay__sub">{{ t('lesson.allDoneSub') }}</div>

        <div class="summit-overlay__actions">
          <q-btn
            flat
            no-caps
            color="amber-3"
            icon="replay"
            :label="t('lesson.replayAnimation')"
            @click.stop="replay"
          />
          <q-btn
            class="btn-gold q-px-lg"
            rounded
            :label="t('common.continue')"
            @click.stop="finish"
          />
        </div>

        <div class="summit-overlay__hint">{{ t('common.tapToContinue') }}</div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BearSummitSprite from 'src/components/common/BearSummitSprite.vue';

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    /** Тривалість анімації підйому на вершину (мс) */
    duration?: number;
    /** Автозакриття оверлея (мс). 0 — не закривати автоматично */
    autoCloseMs?: number;
  }>(),
  { duration: 2400, autoCloseMs: 5200 },
);

const emit = defineEmits<{
  (e: 'update:modelValue', val: boolean): void;
  (e: 'finished'): void;
}>();

const { t } = useI18n();
const bearRef = ref<InstanceType<typeof BearSummitSprite> | null>(null);
const spriteSize = ref(240);
let closeTimer: ReturnType<typeof setTimeout> | null = null;

function clearCloseTimer() {
  if (closeTimer !== null) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
}

function armCloseTimer() {
  clearCloseTimer();
  if (props.autoCloseMs > 0) {
    closeTimer = setTimeout(finish, props.autoCloseMs);
  }
}

function finish() {
  clearCloseTimer();
  emit('update:modelValue', false);
  emit('finished');
}

function replay() {
  armCloseTimer();
  bearRef.value?.play();
}

function onAnimationFinished() {
  // Анімація завершилась — можна, наприклад, додати звук/ефект.
  // Автозакриття вже заплановане в armCloseTimer().
}

function updateSpriteSize() {
  if (typeof window === 'undefined') return;
  spriteSize.value = Math.max(160, Math.min(280, Math.round(window.innerWidth * 0.62)));
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      updateSpriteSize();
      armCloseTimer();
    } else {
      clearCloseTimer();
    }
  },
  { immediate: true },
);

onMounted(() => {
  updateSpriteSize();
  window.addEventListener('resize', updateSpriteSize);
});

onUnmounted(() => {
  clearCloseTimer();
  window.removeEventListener('resize', updateSpriteSize);
});
</script>

<style scoped lang="scss">
.summit-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  user-select: none;
  outline: none;

  &__backdrop {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 38%, #1e293b 0%, #0f172a 72%, #090d16 100%);
  }

  &__glow {
    position: absolute;
    top: 34%;
    left: 50%;
    width: 340px;
    height: 340px;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: radial-gradient(circle, rgba(251, 191, 36, 0.28) 0%, transparent 68%);
    pointer-events: none;
    animation: summitPulse 3s ease-in-out infinite;
  }

  &__content {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 420px;
    padding: 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  &__badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 16px;
    border-radius: 999px;
    background: rgba(251, 191, 36, 0.15);
    border: 1px solid rgba(251, 191, 36, 0.4);
    color: #fde68a;
    font-weight: 700;
    font-size: 0.9rem;
    margin-bottom: 18px;
  }

  &__title {
    font-size: 1.4rem;
    font-weight: 800;
    color: #ffffff;
    margin-top: 16px;
  }

  &__sub {
    font-size: 0.9rem;
    color: rgba(255, 255, 255, 0.7);
    margin-top: 8px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 10px;
    margin-top: 20px;
  }

  &__hint {
    margin-top: 16px;
    font-size: 0.78rem;
    color: rgba(255, 255, 255, 0.5);
    letter-spacing: 0.02em;
  }
}

.summit-stage {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}

@keyframes summitPulse {
  0%,
  100% {
    opacity: 0.7;
    transform: translate(-50%, -50%) scale(0.94);
  }
  50% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1.08);
  }
}

.fade-overlay-enter-active,
.fade-overlay-leave-active {
  transition: opacity 0.3s ease;
}
.fade-overlay-enter-from,
.fade-overlay-leave-to {
  opacity: 0;
}
</style>
