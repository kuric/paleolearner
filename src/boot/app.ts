import { createPinia } from 'pinia';
import { i18n } from 'src/i18n';
import { installGlobalButtonSounds } from 'src/composables/useSoundEffects';

export default async ({ app }: any) => {
  // QA-діагностика: пишемо помилки/логи у logcat (Android, тег AynuItakJS).
  // (Нативний лог через println!/eprintln! ловить logcat-тег AynuItakJS; JS-бік — через console.error/warn.)
  const w = globalThis as any;
  if (w.__TAURI_INTERNALS__) {
    const log = (...args: unknown[]) => {
      try {
        (w.__TAURI_INTERNALS__.invoke as any)('log_js', {
          message: args
            .map((a) => (typeof a === 'string' ? a : JSON.stringify(a)))
            .join(' ')
            .slice(0, 2000),
        }).catch(() => {});
      } catch {
        /* ignore */
      }
    };
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      origError.apply(console, args as any);
      log('ERR', ...args);
    };
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      origWarn.apply(console, args as any);
      log('WARN', ...args);
    };
    log('boot: locale', `${navigator.language} / ${location.href}`);
  }

  app.use(createPinia());
  app.use(i18n);
  // Звук натискання для всіх кнопок застосунку (делегований слухач на document)
  installGlobalButtonSounds();
};
