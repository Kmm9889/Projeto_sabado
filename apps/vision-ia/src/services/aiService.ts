import type {
  AnalysisResponse,
  AnalyzeRequest,
  HealthResponse,
} from "../../shared/analysis";

declare global {
  interface Window {
    __VISUAL_AI_API_URL__?: string;
  }
}

// A config.js permite apontar para outro backend sem recompilar o frontend.
// Quando vazia, a API é descoberta automaticamente: primeira a origem atual
// (produção) e depois o backend local padrão (Live Server + Node).
const LOCAL_BACKEND = "http://127.0.0.1:8787";
const runtimeBase =
  typeof window !== "undefined" && window.__VISUAL_AI_API_URL__
    ? window.__VISUAL_AI_API_URL__
    : "";
const rawBase = runtimeBase || import.meta.env.VITE_API_URL || "";

let apiBase = rawBase.replace(/\/$/, "");
let apiBaseResolved = Boolean(apiBase);

export class AiServiceError extends Error {
  readonly code: string;
  readonly status: number | null;

  constructor(code: string, message: string, status: number | null = null) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.status = status;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    error instanceof AiServiceError
      ? error.code === "ABORTED"
      : error instanceof DOMException && error.name === "AbortError"
  );
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const handleExternalAbort = () => controller.abort();
  if (externalSignal?.aborted) {
    throw new AiServiceError("ABORTED", "Análise cancelada.");
  }
  externalSignal?.addEventListener("abort", handleExternalAbort, { once: true });

  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    return response;
  } catch (error) {
    if (timedOut) {
      throw new AiServiceError(
        "AI_TIMEOUT",
        "A análise demorou demais para responder. Tente novamente.",
      );
    }
    if (externalSignal?.aborted) {
      throw new AiServiceError("ABORTED", "Análise cancelada.");
    }
    if (error instanceof TypeError) {
      throw new AiServiceError(
        "SERVER_OFFLINE",
        "Não foi possível conectar ao servidor de IA. Verifique se o backend está em execução.",
      );
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", handleExternalAbort);
  }
}

async function readErrorMessage(
  response: Response,
): Promise<{ code: string; message: string }> {
  try {
    const payload = (await response.json()) as {
      error?: { code?: unknown; message?: unknown };
    };
    const code =
      typeof payload.error?.code === "string" ? payload.error.code : "UNKNOWN";
    const message =
      typeof payload.error?.message === "string" && payload.error.message
        ? payload.error.message
        : "Não foi possível concluir a análise.";
    return { code, message };
  } catch {
    if (response.status === 429) {
      return {
        code: "RATE_LIMITED",
        message: "Muitas análises em pouco tempo. Aguarde um instante.",
      };
    }
    return {
      code: `HTTP_${response.status}`,
      message: "O servidor não conseguiu concluir a análise. Tente novamente.",
    };
  }
}

async function probeHealth(
  base: string,
  signal?: AbortSignal,
): Promise<HealthResponse | null> {
  try {
    const response = await fetchWithTimeout(
      `${base}/api/health`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      },
      4_000,
      signal,
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as HealthResponse;
    return payload && payload.ok === true && payload.ai ? payload : null;
  } catch {
    return null;
  }
}

async function discoverApiBase(
  signal?: AbortSignal,
): Promise<{ base: string; health: HealthResponse | null }> {
  if (apiBaseResolved) {
    return { base: apiBase, health: null };
  }

  // Ordem: mesma origem (Express servindo dist) e depois backend local.
  for (const candidate of ["", LOCAL_BACKEND]) {
    const health = await probeHealth(candidate, signal);
    if (health) {
      apiBase = candidate;
      apiBaseResolved = true;
      return { base: apiBase, health };
    }
  }

  return { base: apiBase, health: null };
}

export async function resolveApiBase(signal?: AbortSignal): Promise<string> {
  if (!apiBaseResolved) {
    await discoverApiBase(signal);
  }
  return apiBase;
}

export async function fetchAiHealth(
  signal?: AbortSignal,
): Promise<HealthResponse> {
  const discovered = await discoverApiBase(signal);
  if (discovered.health) {
    return discovered.health;
  }

  const response = await fetchWithTimeout(
    `${apiBase}/api/health`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    },
    8_000,
    signal,
  );

  if (!response.ok) {
    throw new AiServiceError(
      "HEALTH_UNAVAILABLE",
      "O servidor de IA respondeu com um erro.",
      response.status,
    );
  }

  const payload = (await response.json()) as HealthResponse;
  if (!payload || payload.ok !== true || !payload.ai) {
    throw new AiServiceError(
      "HEALTH_INVALID",
      "O servidor retornou uma resposta inesperada.",
      response.status,
    );
  }

  return payload;
}

export async function analyzeImage(
  request: AnalyzeRequest,
  signal?: AbortSignal,
): Promise<AnalysisResponse> {
  await discoverApiBase(signal);
  const response = await fetchWithTimeout(
    `${apiBase}/api/analyze`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(request),
    },
    82_000,
    signal,
  );

  if (!response.ok) {
    const { code, message } = await readErrorMessage(response);
    throw new AiServiceError(code, message, response.status);
  }

  const payload = (await response.json()) as AnalysisResponse;
  if (
    !payload ||
    (payload.kind !== "object" && payload.kind !== "scene") ||
    !payload.analysis ||
    !payload.meta
  ) {
    throw new AiServiceError(
      "INVALID_RESPONSE",
      "O servidor retornou uma análise incompleta. Tente novamente.",
      response.status,
    );
  }

  return payload;
}

export async function analyzeObjectImage(
  image: string,
  detection?: { label: string; score: number },
  signal?: AbortSignal,
  contextImage?: string,
  correction?: string,
): Promise<Extract<AnalysisResponse, { kind: "object" }>> {
  const request: AnalyzeRequest = { kind: "object", image };
  if (detection) request.detection = detection;
  if (contextImage) request.contextImage = contextImage;
  if (correction && correction.trim()) request.correction = correction.trim().slice(0, 120);
  const response = await analyzeImage(request, signal);
  if (response.kind !== "object") {
    throw new AiServiceError("INVALID_RESPONSE", "Tipo de análise inesperado.");
  }
  return response;
}

export async function analyzeSceneImage(
  image: string,
  signal?: AbortSignal,
): Promise<Extract<AnalysisResponse, { kind: "scene" }>> {
  const response = await analyzeImage({ kind: "scene", image }, signal);
  if (response.kind !== "scene") {
    throw new AiServiceError("INVALID_RESPONSE", "Tipo de análise inesperado.");
  }
  return response;
}

export function getAnalysisErrorMessage(error: unknown): {
  message: string;
  code: string;
} {
  if (error instanceof AiServiceError) {
    return { message: error.message, code: error.code };
  }
  if (error instanceof Error && error.message) {
    return { message: error.message, code: "UNKNOWN" };
  }
  return {
    message: "A análise não pôde ser concluída. Tente novamente.",
    code: "UNKNOWN",
  };
}
