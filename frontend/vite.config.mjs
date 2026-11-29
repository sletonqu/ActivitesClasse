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
  const hostsSet = new Set(
    rawAllowedHosts
      ? rawAllowedHosts.split(",").map((h) => h.trim()).filter(Boolean)
      : []
  );

  if (env.VITE_NGROK_PUBLIC_URL) {
    try {
      const rawUrl = env.VITE_NGROK_PUBLIC_URL.trim();
      const withProto = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      const publicUrl = new URL(withProto);
      if (publicUrl.hostname) {
        hostsSet.add(publicUrl.hostname);
      }
    } catch {
      // Ignorer si l'URL est invalide
    }
  }

  const allowedHosts = hostsSet.size > 0 ? Array.from(hostsSet) : undefined;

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
