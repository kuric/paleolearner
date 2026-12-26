import { createI18n } from 'vue-i18n';
import uk from './uk-UA';
import en from './en-US';
export const i18n = createI18n({
  legacy: false,
  locale: 'uk-UA',
  fallbackLocale: 'en-US',
  messages: { 'uk-UA': uk, 'en-US': en },
});
