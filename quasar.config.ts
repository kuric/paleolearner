import { defineConfig } from "#q-app/wrappers";

export default defineConfig(() => ({
  boot: ["app"],
  css: ["app.scss"],
  extras: ["material-icons"],
  build: {
    target: { browser: ["es2022"], node: "node20" },
    vueRouterMode: "history",
  },
  devServer: { port: 9000, open: false },
  framework: { config: {}, plugins: ["Notify"] },
}));
