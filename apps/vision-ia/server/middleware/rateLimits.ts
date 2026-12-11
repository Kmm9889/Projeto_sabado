import { rateLimit } from "express-rate-limit";
import type { ApiErrorResponse } from "../../shared/analysis";

const rateLimitPayload: ApiErrorResponse = {
  error: {
    code: "RATE_LIMITED",
    message:
      "Muitas requisições em pouco tempo. Aguarde alguns minutos antes de tentar novamente.",
  },
};

export const globalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 180,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: rateLimitPayload,
});

export const analyzeLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 24,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "AI_RATE_LIMITED",
      message:
        "Limite de análises atingido. Aguarde alguns minutos para analisar novas imagens.",
    },
  } satisfies ApiErrorResponse,
});

export const researchLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 18,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "SEARCH_RATE_LIMITED",
      message:
        "Muitas pesquisas de preço em pouco tempo. Aguarde alguns minutos antes de tentar novamente.",
    },
  } satisfies ApiErrorResponse,
});

export const chatLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 40,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "CHAT_RATE_LIMITED",
      message:
        "Muitas mensagens em pouco tempo. Aguarde alguns instantes antes de continuar a conversa.",
    },
  } satisfies ApiErrorResponse,
});
