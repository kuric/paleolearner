Ідея чудова! Це створює класну нагороду за пройдений урок: замість дрібної анімації десь збоку на карті, користувач бачить повноекранний святковий оверлей (модальне вікно / сцену), де ведмідь радісно крокує вгору по гірській стежці, показується прогрес (наприклад, «Урок 12 пройдено! Піднімаємось вище!»), і за пару секунд або по натисканню кнопки відкривається мапа, де він вже стоїть на новій точці.
Найкраще це реалізувати як окремий компонент BearClimbOverlay.vue, який можна викликати одразу після завершення уроку (або перед редіректом на /map).

Як це виглядатиме візуально:

1. Напівпрозорий або тематичний гірський фон на весь екран (100vw x 100vh, z-index: 9999).
2. По центру — похила світиться стежка, по якій вгору крокує ваш анімований ведмідь (використовуємо той самий 4-кадровий спрайт bear-walk.png, який я згенерував вище).
3. Знизу або зверху — плашка з результатом («Крок до вершини! Урок №... пройдено») та автоматичне закриття через 2.5 секунди (або кнопка «Далі»).

Код компонента src/components/lesson/BearClimbOverlay.vue

Створіть цей файл і підключіть його в кінці уроку (наприклад, у LessonSummary.vue при натисканні «Продовжити»).

Частина 1: <template>

html
<template>
  <transition name="fade-overlay">
    <div v-if="modelValue" class="climb-overlay" @click="finish">
      <!-- Фонове сяйво та гори -->
      <div class="climb-overlay__backdrop" />

      <div class="climb-overlay__content">
        <div class="climb-overlay__badge">
          <q-icon name="hiking" color="amber-4" size="22px" />
          <span>{{ t('lesson.climbingNext') || 'Піднімаємось вище!' }}</span>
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
            <div
              class="bear-walker__sprite"
              :style="{ backgroundImage: `url(${bearWalkSprite})` }"
            />
          </div>
        </div>

        <div class="climb-overlay__title">
          {{ lessonTitle }}
        </div>
        <div class="climb-overlay__sub">
          {{ t('lesson.tapToContinue') || 'Натисніть, щоб перейти на мапу' }}
        </div>
      </div>
    </div>
  </transition>
</template>
Будьте обачні, використовуючи код.

Частина 2: <script setup lang="ts">

typescript
<script setup lang="ts">
import { onUnmounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import bearWalkSprite from 'src/assets/map/bear-walk.png';

const props = defineProps<{
  modelValue: boolean;
  nextLessonNumber: number;
  lessonTitle: string;
  autoCloseMs?: number;
}>();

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
      }, props.autoCloseMs ?? 2800);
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
Будьте обачні, використовуючи код.

Частина 3: <style scoped lang="scss">

scss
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

/* Ведмідь рухається від нижнього лівого кута до верхнього правого */
.bear-walker {
  position: absolute;
  width: 96px;
  height: 96px;
  z-index: 5;
  /* Спрайт дивиться вліво, тому розвертаємо його вправо (вгору по схилу) */
  transform: scaleX(-1);
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.65));
  animation: climbProgress 2.6s ease-in-out forwards;

  &__sprite {
    width: 100%;
    height: 100%;
    background-size: 400% 100%;
    background-repeat: no-repeat;
    animation: spriteSteps 0.5s steps(4) infinite;
  }
}

@keyframes spriteSteps {
  from {
    background-position: 0% 0%;
  }
  to {
    background-position: 100% 0%;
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
    left: 14%;
    bottom: 58px;
  }
  100% {
    left: 64%;
    bottom: 118px;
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
Будьте обачні, використовуючи код.

Як підключити у LessonSummary.vue (або в кінці уроку):

vue
<template>
  <!-- Ваш екран підсумків уроку -->
  <q-btn label="Продовжити" @click="showClimb = true" />

  <!-- Повноекранна анімація переходу ведмедя -->
  <BearClimbOverlay
    v-model="showClimb"
    :next-lesson-number="nextLessonNum"
    :lesson-title="nextLessonTitle"
    @finished="router.push('/map')"
  />
</template>
Будьте обачні, використовуючи код.
Коли користувач завершує урок і тисне «Продовжити», відкривається ця сцена на весь екран на 2.8 секунди (або закривається миттєво по тапу), ведмідь проходить по похилій дорозі до нового чекпоїнта, а після finished відкривається MapPage.vue, де він вже стоїть на новій позиції.