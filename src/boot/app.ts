import { createPinia } from 'pinia';
import { i18n } from 'src/i18n';
import { installGlobalButtonSounds } from 'src/composables/useSoundEffects';

export default async ({ app }: any) => {
  app.use(createPinia());
  app.use(i18n);
  // Звук натискання для всіх кнопок застосунку (делегований слухач на document)
  installGlobalButtonSounds();
};
