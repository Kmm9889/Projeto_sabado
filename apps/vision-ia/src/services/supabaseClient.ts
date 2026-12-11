import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? "";
const rawKey =
  (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  )?.trim() ?? "";

const looksLikePlaceholder = (value: string): boolean =>
  !value ||
  /sua[_-]?chave|seu[_-]|changeme|placeholder/i.test(value);

const url = looksLikePlaceholder(rawUrl) ? "" : rawUrl;
const key = looksLikePlaceholder(rawKey) ? "" : rawKey;

/** Supabase configurado no frontend com chave pública (publishable/anon). */
export const isSupabaseConfigured = Boolean(url && key);

/**
 * Somente chaves públicas podem chegar ao navegador. A chave de serviço
 * (service_role) fica exclusivamente no servidor Node.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: "visual-ai.auth",
      },
    })
  : null;
