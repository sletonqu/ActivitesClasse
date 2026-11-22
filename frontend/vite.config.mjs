import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode = "development" }) => {
  const env = {
    ...process.env,
    ...loadEnv(mode, process.cwd(), ""),
    ...loadEnv(mode, path.resolve(__dirname, ".."), ""),
  };

  const rawAllowedHosts = env.VITE_ALLOWED_HOSTS;
  const allowedHosts = rawAllowedHosts
    ? rawAllowedHosts.split(",").map((h) => h.trim()).filter(Boolean)
    : undefined;

  return {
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
        "/vocabulary-images": "http://backend:4000",
      },
    },
    test: {
      globals: true,
      environment: "node",
    },
  };
});
