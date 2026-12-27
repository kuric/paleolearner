<template>
  <transition name="fade-overlay">
    <div v-if="modelValue" class="climb-overlay" @click="finish">
      <!-- Фонове сяйво та гори -->
      <div class="climb-overlay__backdrop" />

      <div class="climb-overlay__content">
        <div class="climb-overlay__badge">
          <q-icon name="hiking" color="amber-4" size="22px" />
          <span>{{ t('lesson.climbingNext') }}</span>
        </div>

        <!-- Сцена: похила дорога + анімований ведмідь -->
        <div class="climb-stage">
          <!-- Похила стежка -->
          <div class="climb-road">
            <div class="climb-road__dashes" />
          </div>

          <!-- Попередній чекпоїнт (позаду) -->
          <div class="stage-node stage-node--prev">
            <q-icon name="check" size="16px" color="dark" />
          </div>

          <!-- Новий чекпоїнт (попереду на вершині схилу) -->
          <div class="stage-node stage-node--next">
            <span>{{ nextLessonNumber }}</span>
          </div>

          <!-- Ведмідь, що йде вгору по стежці -->
          <div class="bear-walker">
            <img :src="bearWalkAnim" alt="Bear walking" class="bear-walker__img" />
          </div>
        </div>

        <div class="climb-overlay__title">
          {{ lessonTitle }}
        </div>
        <div class="climb-overlay__sub">
          {{ t('lesson.tapToContinue') }}
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { onUnmounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import bearWalkAnim from 'src/assets/map/bear-walk.webp';

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    nextLessonNumber: number;
    lessonTitle: string;
    autoCloseMs?: number;
  }>(),
  { autoCloseMs: 2800 },
);

const emit = defineEmits<{
  (e: 'update:modelValue', val: boolean): void;
  (e: 'finished'): void;
}>();

const { t } = useI18n();
let timer: ReturnType<typeof setTimeout> | null = null;

function finish() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  emit('update:modelValue', false);
  emit('finished');
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      timer = setTimeout(() => {
        finish();
      }, props.autoCloseMs);
    } else if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  if (timer) clearTimeout(timer);
});
</script>

<style scoped lang="scss">
.climb-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  user-select: none;

  &__backdrop {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 40%, #1e293b 0%, #0f172a 75%, #090d16 100%);
    opacity: 0.96;
  }

  &__content {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 400px;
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
    margin-bottom: 24px;
  }

  &__title {
    font-size: 1.3rem;
    font-weight: 800;
    color: #ffffff;
    margin-top: 20px;
  }

  &__sub {
    font-size: 0.8rem;
    color: rgba(255, 255, 255, 0.55);
    margin-top: 8px;
  }
}

.climb-stage {
  position: relative;
  width: 100%;
  height: 240px;
  overflow: hidden;
  border-radius: 24px;
  background: linear-gradient(180deg, rgba(45, 212, 191, 0.08) 0%, rgba(15, 23, 42, 0.6) 100%);
  border: 1px solid rgba(255, 255, 255, 0.12);
}

/* Похила дорога знизу-зліва вгору-вправо */
.climb-road {
  position: absolute;
  bottom: 35px;
  left: -10%;
  width: 120%;
  height: 36px;
  background: #334155;
  border-top: 3px solid #2dd4bf;
  border-bottom: 3px solid #2dd4bf;
  box-shadow: 0 0 20px rgba(45, 212, 191, 0.4);
  transform: rotate(-18deg);
  transform-origin: center;
  overflow: hidden;

  &__dashes {
    width: 200%;
    height: 100%;
    background-image: repeating-linear-gradient(
      90deg,
      rgba(255, 255, 255, 0.35) 0px,
      rgba(255, 255, 255, 0.35) 18px,
      transparent 18px,
      transparent 36px
    );
    background-size: 36px 3px;
    background-repeat: repeat-x;
    background-position: center;
    animation: roadScroll 1.2s linear infinite;
  }
}

.stage-node {
  position: absolute;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  z-index: 3;

  &--prev {
    bottom: 42px;
    left: 14%;
    background: #10b981;
    border: 2px solid #ecfdf5;
  }

  &--next {
    top: 48px;
    right: 14%;
    background: radial-gradient(circle at 30% 30%, #fde68a, #f59e0b);
    border: 2.5px solid #ffffff;
    color: #451a03;
    box-shadow: 0 0 16px rgba(251, 191, 36, 0.8);
  }
}

/* Ведмідь рухається від нижнього лівого кута до верхнього правого.
   Анімований .webp (4 кадри) грає сам, без steps(4)/background-position.
   Рух — через transform: translate3d (GPU), щоб не було мікроривків від left/bottom.
   Координати: від left:14% / bottom:58px — старт на чекпоінті 1,
   кінець на новому чекпоінті (верх-право). */
.bear-walker {
  position: absolute;
  width: 96px;
  height: 96px;
  z-index: 5;
  left: 14%;
  bottom: 30px;
  transform: translate3d(0, 0, 0);
  transform-origin: bottom center;
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.65));
  animation: climbProgress 2.6s cubic-bezier(0.25, 0.1, 0.25, 1) forwards;

  &__img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
}

@keyframes roadScroll {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-36px);
  }
}

@keyframes climbProgress {
  0% {
    transform: translate3d(0px, 0px, 0);
  }
  100% {
    transform: translate3d(170px, 38px, 0);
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
