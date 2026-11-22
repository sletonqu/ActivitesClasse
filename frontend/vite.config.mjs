import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const allowedHosts = process.env.VITE_ALLOWED_HOSTS
  ? process.env.VITE_ALLOWED_HOSTS.split(",").map((h) => h.trim()).filter(Boolean)
  : undefined;

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/react-router")
          ) {
            return "vendor";
          }
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    ...(allowedHosts ? { allowedHosts } : {}),
    proxy: {
      "/api": "http://backend:4000",
      "/screenshots": "http://backend:4000",
      "/vocabulary-images": "http://backend:4000"
    }
  },
  test: {
    globals: true,
    environment: "node"
  }
});
