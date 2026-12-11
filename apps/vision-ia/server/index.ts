import { config, isAiConfigured, isSearchConfigured, isSearchProviderSupported, isSupabaseConfigured } from "./config";
import { app } from "./app";

const server = app.listen(config.port, config.host, () => {
  console.info("");
  console.info("  ▸ Visual AI — servidor iniciado");
  console.info(`  ▸ API: http://${config.host === "0.0.0.0" ? "localhost" : config.host}:${config.port}/api`);
  console.info(`  ▸ Ambiente: ${config.nodeEnv}`);
  console.info(
    isAiConfigured()
      ? `  ▸ IA: ${config.aiProvider} / ${config.openaiModel}`
      : "  ▸ IA: NÃO CONFIGURADA — defina OPENAI_API_KEY no arquivo .env",
  );
  console.info(
    isSupabaseConfigured()
      ? `  ▸ Supabase: conectado (${config.supabaseStorageBucket})`
      : "  ▸ Supabase: NÃO CONFIGURADO — histórico remoto, imagens e chat ficam indisponíveis",
  );
  console.info(
    isSearchConfigured() && isSearchProviderSupported()
      ? `  ▸ Busca de preços: ${config.searchProvider}`
      : "  ▸ Busca de preços: NÃO CONFIGURADA — defina SEARCH_PROVIDER e SEARCH_API_KEY",
  );
  console.info("");
});

server.requestTimeout = 90_000;

function shutdown(signal: string): void {
  console.info(`\n[server] ${signal} recebido. Encerrando...`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("[server] Promise rejeitada sem tratamento:", reason);
});
