import type {
  PriceComparison,
  PriceOffer,
  PriceSearchResult,
  SourceReference,
} from "../../shared/analysis";
import {
  config,
  isSearchConfigured,
  isSearchProviderSupported,
} from "../config";
import { AppError } from "../utils/AppError";

interface RawWebResult {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string;
}

const REQUEST_TIMEOUT_MS = 20_000;

function cleanText(value: unknown, max = 600): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function configuredProviderName(): string {
  return isSearchProviderSupported() ? config.searchProvider : "nao_configurado";
}

async function fetchJson(
  url: string,
  init: RequestInit,
): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = cleanText(await response.text().catch(() => ""), 300);
    throw new AppError(
      response.status === 401 || response.status === 403 ? 503 : 502,
      "SEARCH_PROVIDER_ERROR",
      response.status === 401 || response.status === 403
        ? "A chave do provedor de pesquisa foi recusada. Verifique SEARCH_API_KEY no servidor."
        : `O provedor de pesquisa respondeu com erro (${response.status}).${detail ? ` ${detail}` : ""}`,
    );
  }

  return response.json();
}

async function searchTavily(query: string): Promise<RawWebResult[]> {
  const payload = (await fetchJson("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${config.searchApiKey}`,
    },
    body: JSON.stringify({
      api_key: config.searchApiKey,
      query,
      search_depth: "advanced",
      include_answer: false,
      include_raw_content: false,
      max_results: 10,
      country: "brazil",
    }),
  })) as { results?: unknown };

  if (!Array.isArray(payload.results)) return [];

  return payload.results
    .map((item) => {
      const raw = (item ?? {}) as Record<string, unknown>;
      const url = safeHttpUrl(raw.url);
      const title = cleanText(raw.title, 220);
      if (!url || !title) return null;
      return {
        title,
        url,
        snippet: cleanText(raw.content, 700),
      } satisfies RawWebResult;
    })
    .filter((item): item is RawWebResult => item !== null);
}

async function searchBrave(query: string): Promise<RawWebResult[]> {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", "10");
  url.searchParams.set("country", "br");
  url.searchParams.set("search_lang", "pt-br");

  const payload = (await fetchJson(url.toString(), {
    method: "GET",
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": config.searchApiKey,
    },
  })) as { web?: { results?: unknown } };

  const results = payload.web?.results;
  if (!Array.isArray(results)) return [];

  return results
    .map((item): RawWebResult | null => {
      const raw = (item ?? {}) as Record<string, unknown>;
      const link = safeHttpUrl(raw.url);
      const title = cleanText(raw.title, 220);
      if (!link || !title) return null;
      return {
        title,
        url: link,
        snippet: cleanText(raw.description, 700),
        publishedAt:
          typeof raw.age === "string" ? cleanText(raw.age, 40) : undefined,
      };
    })
    .filter((item): item is RawWebResult => item !== null);
}

async function searchSerpApi(query: string): Promise<RawWebResult[]> {
  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google");
  url.searchParams.set("q", query);
  url.searchParams.set("api_key", config.searchApiKey);
  url.searchParams.set("num", "10");
  url.searchParams.set("gl", "br");
  url.searchParams.set("hl", "pt-br");

  const payload = (await fetchJson(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
  })) as {
    organic_results?: unknown;
    shopping_results?: unknown;
  };

  const output: RawWebResult[] = [];
  const collect = (items: unknown) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const raw = (item ?? {}) as Record<string, unknown>;
      const link = safeHttpUrl(raw.link ?? raw.url);
      const title = cleanText(raw.title, 220);
      if (!link || !title) continue;
      const priceText =
        typeof raw.price === "string" ? cleanText(raw.price, 60) : "";
      const snippet = cleanText(raw.snippet ?? raw.description, 700);
      output.push({
        title,
        url: link,
        snippet: priceText ? `${snippet} ${priceText}`.trim() : snippet,
      });
    }
  };

  collect(payload.organic_results);
  collect(payload.shopping_results);
  return output;
}

async function searchWeb(query: string): Promise<RawWebResult[]> {
  switch (config.searchProvider) {
    case "brave":
      return searchBrave(query);
    case "serpapi":
      return searchSerpApi(query);
    case "tavily":
      return searchTavily(query);
    default:
      throw new AppError(
        503,
        "SEARCH_PROVIDER_UNSUPPORTED",
        `Provedor de pesquisa "${config.searchProvider}" não suportado. Use tavily, brave ou serpapi.`,
      );
  }
}

function parsePrice(text: string): number | null {
  const brl = /R\$\s*([\d.]{1,12},\d{2})/i.exec(text);
  const bare = /([\d.]{1,6},\d{2})\s*(?:reais|BRL)\b/i.exec(text);
  const match = brl ?? bare;
  if (!match) return null;

  const normalized = match[1].replace(/\./g, "").replace(",", ".");
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

function detectCondition(text: string): PriceOffer["condition"] {
  const value = text.toLocaleLowerCase("pt-BR");
  if (/\brecondicionad[oa]s?\b/.test(value)) return "recondicionado";
  if (/\busad[oa]s?\b|\bseminov[oa]s?\b/.test(value)) return "usado";
  if (/\bnov[oa]s?\b|\blacrad[oa]s?\b/.test(value)) return "novo";
  return "nao_informado";
}

function detectAvailability(text: string): PriceOffer["availability"] {
  const value = text.toLocaleLowerCase("pt-BR");
  if (/esgotad[oa]|fora de estoque|indispon[ií]vel/.test(value)) {
    return "esgotado";
  }
  if (/em estoque|dispon[ií]vel|pronta entrega|comprar agora/.test(value)) {
    return "em_estoque";
  }
  return "nao_informado";
}

function storeFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "");
    const first = host.split(".")[0] || host;
    return first
      .split(/[-_]/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  } catch {
    return "Loja não informada";
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[middle - 1] + sorted[middle]) / 2) * 100) / 100
    : sorted[middle];
}

function buildOffers(results: RawWebResult[]): PriceOffer[] {
  const seen = new Set<string>();
  const offers: PriceOffer[] = [];
  const observedAt = new Date().toISOString();

  for (const result of results) {
    const normalizedUrl = result.url.replace(/[#?].*$/, "").replace(/\/$/, "");
    if (seen.has(normalizedUrl)) continue;
    seen.add(normalizedUrl);

    const text = `${result.title} ${result.snippet}`;
    const price = parsePrice(text);

    offers.push({
      id: normalizedUrl,
      title: result.title,
      store: storeFromUrl(result.url),
      price,
      currency: "BRL",
      condition: detectCondition(text),
      availability: detectAvailability(text),
      url: result.url,
      source: configuredProviderName(),
      observedAt,
      snippet: result.snippet || undefined,
    });
  }

  return offers.sort((a, b) => {
    if (a.price === null && b.price === null) return 0;
    if (a.price === null) return 1;
    if (b.price === null) return -1;
    return a.price - b.price;
  });
}

function buildComparison(offers: PriceOffer[]): PriceComparison | null {
  const prices = offers
    .map((offer) => offer.price)
    .filter((price): price is number => price !== null);
  if (prices.length < 2) return null;

  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
    median: median(prices),
    currency: "BRL",
    sampleSize: prices.length,
  };
}

function buildSources(results: RawWebResult[]): SourceReference[] {
  const accessedAt = new Date().toISOString();
  const seen = new Set<string>();
  return results
    .filter((result) => {
      if (seen.has(result.url)) return false;
      seen.add(result.url);
      return true;
    })
    .slice(0, 10)
    .map((result) => ({
      title: result.title,
      url: result.url,
      publisher: storeFromUrl(result.url),
      snippet: result.snippet || undefined,
      accessedAt,
    }));
}

export async function researchPrices(
  title: string,
  category: string | null | undefined,
): Promise<PriceSearchResult> {
  const query = [title, category, "preço onde comprar Brasil"]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);

  const searchedAt = new Date().toISOString();

  if (!isSearchConfigured()) {
    return {
      status: "unconfigured",
      query,
      provider: "nao_configurado",
      searchedAt,
      offers: [],
      comparison: null,
      sources: [],
      message:
        "A pesquisa de preços ainda não está configurada. Defina SEARCH_PROVIDER e SEARCH_API_KEY no .env do servidor para consultar ofertas reais.",
    };
  }

  if (!isSearchProviderSupported()) {
    return {
      status: "unconfigured",
      query,
      provider: config.searchProvider,
      searchedAt,
      offers: [],
      comparison: null,
      sources: [],
      message: `Provedor "${config.searchProvider}" não é suportado. Use tavily, brave ou serpapi.`,
    };
  }

  const results = await searchWeb(query);
  const offers = buildOffers(results);

  return {
    status: offers.length > 0 ? "ok" : "empty",
    query,
    provider: config.searchProvider,
    searchedAt,
    offers,
    comparison: buildComparison(offers),
    sources: buildSources(results),
    message:
      offers.length === 0
        ? "Nenhuma oferta foi encontrada para este objeto. Tente refinar o nome ou pesquisar novamente mais tarde."
        : undefined,
  };
}

/**
 * Pesquisa complementar usada pelo chat quando a pergunta depende de
 * informações atuais (preço, lançamento, disponibilidade).
 */
export async function researchForChat(
  query: string,
): Promise<{ context: string; sources: SourceReference[] }> {
  if (!isSearchConfigured() || !isSearchProviderSupported()) {
    return { context: "", sources: [] };
  }

  try {
    const results = await searchWeb(query);
    return {
      context: results
        .slice(0, 5)
        .map(
          (result, index) =>
            `[${index + 1}] ${result.title}\n${result.snippet}\nFonte: ${result.url}`,
        )
        .join("\n\n"),
      sources: buildSources(results).slice(0, 5),
    };
  } catch (error) {
    console.warn(
      "[search] Pesquisa complementar do chat falhou:",
      error instanceof Error ? error.message : error,
    );
    return { context: "", sources: [] };
  }
}

export function searchCapabilities(): {
  configured: boolean;
  provider: string;
  supported: boolean;
} {
  return {
    configured: isSearchConfigured(),
    provider: configuredProviderName(),
    supported: isSearchProviderSupported(),
  };
}
