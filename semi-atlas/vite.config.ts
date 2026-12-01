import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: { output: { manualChunks: { echarts: ["echarts"], cytoscape: ["cytoscape"] } } },
  },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
} as never);
