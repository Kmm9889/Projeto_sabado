import "dotenv/config";

function parseOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

function cleanValue(value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return "";
  const normalized = trimmed.toLowerCase();
  if (
    normalized.includes("sua_chave") ||
    normalized.includes("sua-chave") ||
    normalized.includes("seu_") ||
    normalized === "changeme" ||
    normalized === "sk-sua-chave-aqui" ||
    normalized === "gsk_sua_chave_aqui"
  ) {
    return "";
  }
  return trimmed;
}

const rawKey =
  cleanValue(process.env.GROQ_API_KEY) || cleanValue(process.env.OPENAI_API_KEY);
const isPlaceholder = rawKey.length === 0;

// Groq é o provedor principal quando GROQ_API_KEY está definida ou quando a base URL aponta para Groq.
const explicitBaseUrl =
  cleanValue(process.env.OPENAI_BASE_URL) ||
  cleanValue(process.env.GROQ_BASE_URL) ||
  undefined;
const baseUrl =
  explicitBaseUrl ||
  (cleanValue(process.env.GROQ_API_KEY)
    ? "https://api.groq.com/openai/v1"
    : undefined);

function detectProvider(url: string | undefined): string {
  if (cleanValue(process.env.GROQ_API_KEY)) return "groq";
  if (!url) return "openai";
  if (url.includes("groq.com")) return "groq";
  if (url.includes("openrouter.ai")) return "openrouter";
  if (url.includes("localhost") || url.includes("127.0.0.1")) return "local";
  return "openai-compatible";
}

const supabaseUrl = cleanValue(process.env.SUPABASE_URL);
const supabaseServiceRoleKey = cleanValue(
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_KEY,
);
const supabasePublishableKey = cleanValue(
  process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY,
);

const searchProviderRaw = cleanValue(process.env.SEARCH_PROVIDER).toLowerCase();
const searchApiKey = cleanValue(
  process.env.SEARCH_API_KEY ??
    process.env.TAVILY_API_KEY ??
    process.env.BRAVE_API_KEY ??
    process.env.SERPAPI_API_KEY,
);
const searchProvider = searchProviderRaw || "tavily";

export const config = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT) || 8787,
  host: process.env.HOST?.trim() || "127.0.0.1",
  openaiApiKey: isPlaceholder ? "" : rawKey,
  openaiModel:
    cleanValue(process.env.OPENAI_MODEL) ||
    (cleanValue(process.env.GROQ_API_KEY)
      ? "meta-llama/llama-4-scout-17b-16e-instruct"
      : "gpt-4o-mini"),
  openaiBaseUrl: baseUrl,
  aiProvider: detectProvider(baseUrl),
  allowedOrigins: parseOrigins(process.env.ALLOWED_ORIGINS),
  supabaseUrl,
  supabaseServiceRoleKey,
  supabasePublishableKey,
  supabaseStorageBucket: "analysis-images",
  searchProvider,
  searchApiKey,
  maxImageBytes: 5 * 1024 * 1024,
  requestTimeoutMs: 65_000,
  version: "1.1.0",
} as const;

export function isAiConfigured(): boolean {
  return config.openaiApiKey.length >= 20;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    config.supabaseUrl &&
      /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.supabaseUrl) &&
      config.supabaseServiceRoleKey.length >= 40,
  );
}

export function isSearchConfigured(): boolean {
  return Boolean(config.searchApiKey && config.searchProvider);
}

export function isSearchProviderSupported(): boolean {
  return ["tavily", "brave", "serpapi"].includes(config.searchProvider);
}
