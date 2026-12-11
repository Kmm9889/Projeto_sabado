import basicSsl from "@vitejs/plugin-basic-ssl";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const https = env.HTTPS === "true";
  const apiTarget = env.API_PROXY_TARGET?.trim() || "http://127.0.0.1:8787";

  return {
    // Caminhos relativos permitem servir o dist de qualquer subpasta
    // (por exemplo, quando o Live Server abre a pasta pai do projeto).
    base: "./",
    plugins: [react(), ...(https ? [basicSsl()] : [])],
    server: {
      host: true,
      port: 5173,
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: true,
      port: 4173,
    },
    build: {
      target: "es2020",
      chunkSizeWarningLimit: 1800,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules/@mediapipe/tasks-vision")) {
              return "mediapipe";
            }
            if (
              id.includes("node_modules/react/") ||
              id.includes("node_modules/react-dom/") ||
              id.includes("node_modules/scheduler/")
            ) {
              return "react";
            }
            return undefined;
          },
        },
      },
    },
  };
});
