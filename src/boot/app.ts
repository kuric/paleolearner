import { createPinia } from "pinia";
import { i18n } from "src/i18n";

export default async ({ app }: any) => {
  app.use(createPinia());
  app.use(i18n);
};
