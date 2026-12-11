import { type NextFunction, type Request, type Response } from "express";
import type { ApiErrorResponse } from "../../shared/analysis";
import { config } from "../config";
import { AppError } from "../utils/AppError";

function isJsonSyntaxError(error: unknown): error is SyntaxError & { status: number } {
  return error instanceof SyntaxError && "body" in error;
}

export function notFoundHandler(_req: Request, res: Response): void {
  const payload: ApiErrorResponse = {
    error: {
      code: "NOT_FOUND",
      message: "Recurso não encontrado.",
    },
  };
  res.status(404).json(payload);
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    return;
  }

  if (error instanceof AppError) {
    const payload: ApiErrorResponse = {
      error: { code: error.code, message: error.message },
    };
    res.status(error.status).json(payload);
    return;
  }

  if (isJsonSyntaxError(error)) {
    res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "O corpo da requisição não contém um JSON válido.",
      },
    } satisfies ApiErrorResponse);
    return;
  }

  if (typeof error === "object" && error !== null && "type" in error) {
    if ((error as { type: string }).type === "entity.too.large") {
      res.status(413).json({
        error: {
          code: "PAYLOAD_TOO_LARGE",
          message: "A imagem enviada é grande demais. Use uma imagem de até 5 MB.",
        },
      } satisfies ApiErrorResponse);
      return;
    }
  }

  console.error("[server] Erro inesperado:", error);
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Ocorreu um erro inesperado no servidor. Tente novamente.",
    },
  } satisfies ApiErrorResponse);

  if (config.nodeEnv === "development") {
    console.error("[server] Detalhes disponíveis apenas no terminal do servidor.");
  }
}
