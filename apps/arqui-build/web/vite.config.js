import { defineConfig } from 'vite';

// O ArquiBuild (TELECINESE) consulta as formas criadas no ArquiDesign através
// da API compartilhada. O proxy mantém a chave secreta do Supabase apenas no
// servidor Node (scripts/shared-api.mjs); o navegador só enxerga /shared.
export default defineConfig({
  // Carrega o .env da raiz do repositório (somente variáveis VITE_ são
  // expostas ao navegador; a chave secreta continua no servidor).
  envDir: '../../..',
  server: {
    port: 5174,
    open: false,
    proxy: {
      '/shared': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/shared/, '/api'),
      },
    },
  },
});
