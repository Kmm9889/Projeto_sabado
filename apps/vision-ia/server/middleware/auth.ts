import type { NextFunction, Request, Response } from "express";
import { isSupabaseConfigured } from "../config";
import { verifyAccessToken } from "../services/supabaseAdmin";
import { AppError } from "../utils/AppError";

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string | null;
}

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!isSupabaseConfigured()) {
      throw new AppError(
        503,
        "SUPABASE_NOT_CONFIGURED",
        "O armazenamento em nuvem ainda não está configurado neste servidor.",
      );
    }

    const token = readBearerToken(req);
    if (!token) {
      throw new AppError(
        401,
        "AUTH_REQUIRED",
        "Entre na sua conta para acessar o histórico, preços e conversas salvas.",
      );
    }

    const user = await verifyAccessToken(token);
    req.userId = user.id;
    req.userEmail = user.email;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Permite chat e pesquisa anônimos (sem persistência), mas valida a sessão
 * quando um token é enviado. Rotas que exigem um `analysisId` continuam
 * chamando `getUserId` para garantir que o recurso pertence a alguém.
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = readBearerToken(req);
  if (!token || !isSupabaseConfigured()) {
    next();
    return;
  }

  try {
    const user = await verifyAccessToken(token);
    req.userId = user.id;
    req.userEmail = user.email;
    next();
  } catch (error) {
    next(error);
  }
}

export function getUserId(req: AuthenticatedRequest): string {
  if (!req.userId) {
    throw new AppError(401, "AUTH_REQUIRED", "Sessão não encontrada.");
  }
  return req.userId;
}
