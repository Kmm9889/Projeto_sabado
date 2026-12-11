import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Servidor de desenvolvimento sobe na porta 5173 e faz proxy reverso
// para o backend FastAPI (processamento local de frames via WebSocket).
export default defineConfig({
  plugins: [react()],
  // Carrega o .env da raiz do repositório (somente variáveis VITE_ são
  // expostas ao navegador).
  envDir: '../..',
  server: {
    port: 5173,
    // A abertura do navegador é feita pelo orquestrador da aplicação integrada
    // (scripts/dev.mjs), evitando várias abas ao subir todos os projetos.
    open: false,
    proxy: {
      // API compartilhada (formas do ArquiDesign -> ArquiBuild -> Supabase).
      // Fica no backend Node para que a chave secreta nunca chegue ao navegador.
      "/shared": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/shared/, "/api"),
      },
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:8000",
        ws: true,
      },
    },
  },
});
