import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { imageName } from "./scripts/image-name.mjs";

export default defineConfig({
  plugins: [react()],
  define: { __IMAGE__: JSON.stringify(`/images/${imageName()}`) },
  optimizeDeps: { exclude: ["unkernel"] },
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  },
  preview: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  },
});
