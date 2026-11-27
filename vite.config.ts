import { defineConfig } from "vite";

// Two pages: the landing page at / and the editor at /app/ (paths are relative to this folder)
export default defineConfig({
  build: {
    rollupOptions: {
      input: { main: "index.html", app: "app/index.html" },
    },
  },
});
