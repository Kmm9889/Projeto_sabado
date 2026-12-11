import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config, isSupabaseConfigured } from "../config";
import { AppError } from "../utils/AppError";

let adminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new AppError(
      503,
      "SUPABASE_NOT_CONFIGURED",
      "O armazenamento em nuvem ainda não está configurado. Adicione SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY ao .env do servidor.",
    );
  }

  if (!adminClient) {
    adminClient = createClient(
      config.supabaseUrl,
      config.supabaseServiceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: { "X-Client-Info": "visual-ai-server" },
        },
      },
    );
  }

  return adminClient;
}

export async function verifyAccessToken(token: string): Promise<{
  id: string;
  email: string | null;
}> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(token);

  if (error || !data.user) {
    throw new AppError(
      401,
      "INVALID_SESSION",
      "Sua sessão expirou ou é inválida. Entre novamente para continuar.",
    );
  }

  return { id: data.user.id, email: data.user.email ?? null };
}

const DATA_URL_PATTERN =
  /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

function extensionFor(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

/**
 * Envia a imagem para o bucket privado e devolve o caminho salvo.
 * Nunca grava a imagem em base64 no banco.
 */
export async function storeAnalysisImage(
  userId: string,
  analysisId: string,
  dataUrl: string,
): Promise<string | null> {
  const match = DATA_URL_PATTERN.exec(dataUrl);
  if (!match) return null;

  const mime = match[1] === "image/jpg" ? "image/jpeg" : match[1];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.byteLength === 0 || buffer.byteLength > config.maxImageBytes) {
    return null;
  }

  const path = `${userId}/${analysisId}.${extensionFor(mime)}`;
  const admin = getSupabaseAdmin();
  const { error } = await admin.storage
    .from(config.supabaseStorageBucket)
    .upload(path, buffer, { contentType: mime, upsert: true });

  if (error) {
    console.warn("[supabase] Falha ao enviar imagem:", error.message);
    return null;
  }

  return path;
}

export async function removeAnalysisImage(path: string): Promise<void> {
  try {
    const admin = getSupabaseAdmin();
    await admin.storage.from(config.supabaseStorageBucket).remove([path]);
  } catch (error) {
    console.warn(
      "[supabase] Falha ao remover imagem:",
      error instanceof Error ? error.message : error,
    );
  }
}

export async function createSignedImageUrls(
  paths: string[],
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(paths.filter(Boolean)));
  if (unique.length === 0) return {};

  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.storage
      .from(config.supabaseStorageBucket)
      .createSignedUrls(unique, 60 * 60);

    if (error || !data) return {};

    const map: Record<string, string> = {};
    for (const item of data) {
      if (item.path && item.signedUrl) {
        map[item.path] = item.signedUrl;
      }
    }
    return map;
  } catch (error) {
    console.warn(
      "[supabase] Falha ao assinar URLs:",
      error instanceof Error ? error.message : error,
    );
    return {};
  }
}
