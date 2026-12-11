import type {
  ChatMessage,
  ObjectAnalysis,
  ObjectChatResponse,
  PriceSearchResult,
  StoredAnalysisRecord,
} from "../types";
import type { HistoryRecord, HistoryRecordInput } from "../types";
import { resolveApiBase } from "./aiService";
import { isSupabaseConfigured, supabase } from "./supabaseClient";

export class PlatformApiError extends Error {
  readonly code: string;
  readonly status: number | null;

  constructor(code: string, message: string, status: number | null = null) {
    super(message);
    this.name = "PlatformApiError";
    this.code = code;
    this.status = status;
  }
}

export function isCloudHistoryAvailable(): boolean {
  return isSupabaseConfigured;
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function sendRequest<T>(
  path: string,
  init: RequestInit,
  timeoutMs: number,
  requireToken: boolean,
): Promise<T> {
  const token = await getAccessToken();
  if (!token && requireToken) {
    throw new PlatformApiError(
      "AUTH_REQUIRED",
      "Entre na sua conta para usar o histórico em nuvem, preços e chat.",
      401,
    );
  }

  const base = await resolveApiBase();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${base}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) {
      let code = `HTTP_${response.status}`;
      let message = "Não foi possível concluir a operação.";
      try {
        const payload = (await response.json()) as {
          error?: { code?: unknown; message?: unknown };
        };
        if (typeof payload.error?.code === "string") code = payload.error.code;
        if (typeof payload.error?.message === "string") {
          message = payload.error.message;
        }
      } catch {
        // Mantém a mensagem padrão.
      }
      throw new PlatformApiError(code, message, response.status);
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof PlatformApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new PlatformApiError(
        "TIMEOUT",
        "A operação demorou demais para responder. Tente novamente.",
      );
    }
    throw new PlatformApiError(
      "NETWORK_ERROR",
      "Não foi possível conectar ao servidor. Verifique sua conexão.",
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

async function authorizedRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 45_000,
): Promise<T> {
  return sendRequest<T>(path, init, timeoutMs, true);
}

async function optionalAuthRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 45_000,
): Promise<T> {
  return sendRequest<T>(path, init, timeoutMs, false);
}

function mapRemoteRecord(record: StoredAnalysisRecord): HistoryRecord {
  const base = {
    id: record.id,
    title: record.title,
    category: record.category,
    image: record.imageUrl,
    summary: record.summary,
    createdAt: Date.parse(record.createdAt) || Date.now(),
    confidence: record.confidence,
    model: record.model,
    remote: true,
  };

  if (record.kind === "object") {
    return {
      ...base,
      kind: "object",
      analysis: record.analysis as ObjectAnalysis,
    };
  }

  return {
    ...base,
    kind: "scene",
    analysis: record.analysis as import("../types").SceneAnalysis,
  };
}

export async function fetchRemoteHistory(): Promise<HistoryRecord[]> {
  const payload = await authorizedRequest<{ records: StoredAnalysisRecord[] }>(
    "/api/history",
    { method: "GET" },
    20_000,
  );
  return (payload.records ?? []).map(mapRemoteRecord);
}

export async function saveRemoteHistory(
  input: HistoryRecordInput,
): Promise<HistoryRecord> {
  const payload = await authorizedRequest<{ record: StoredAnalysisRecord }>(
    "/api/history",
    {
      method: "POST",
      body: JSON.stringify({
        kind: input.kind,
        title: input.title,
        category: input.category,
        summary: input.summary,
        image: input.image,
        confidence: input.confidence,
        model: input.model,
        analysis: input.analysis,
      }),
    },
    40_000,
  );

  return mapRemoteRecord(payload.record);
}

export async function deleteRemoteHistory(id: string): Promise<void> {
  await authorizedRequest<{ ok: boolean }>(`/api/history/${id}`, {
    method: "DELETE",
  });
}

export async function clearRemoteHistory(): Promise<void> {
  await authorizedRequest<{ ok: boolean }>("/api/history", {
    method: "DELETE",
  });
}

export async function researchObjectPrices(input: {
  analysisId?: string | null;
  title: string;
  category?: string;
  analysis?: ObjectAnalysis;
}): Promise<PriceSearchResult> {
  return optionalAuthRequest<PriceSearchResult>(
    "/api/research",
    {
      method: "POST",
      body: JSON.stringify({
        analysisId: input.analysisId ?? undefined,
        title: input.title,
        category: input.category,
        analysis: input.analysis,
      }),
    },
    60_000,
  );
}

export async function fetchChatMessages(
  analysisId: string,
): Promise<ChatMessage[]> {
  const payload = await authorizedRequest<{ messages: ChatMessage[] }>(
    `/api/chat/${analysisId}/messages`,
    { method: "GET" },
    20_000,
  );
  return payload.messages ?? [];
}

export async function askObjectChat(input: {
  analysisId?: string | null;
  analysis: ObjectAnalysis;
  title: string;
  message: string;
}): Promise<ObjectChatResponse> {
  return optionalAuthRequest<ObjectChatResponse>(
    "/api/chat",
    {
      method: "POST",
      body: JSON.stringify({
        analysisId: input.analysisId ?? undefined,
        analysis: input.analysis,
        title: input.title,
        message: input.message,
      }),
    },
    90_000,
  );
}

export { getAccessToken };
