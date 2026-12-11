import { getSupabase } from "./client";

export interface RemoteCreationResult {
  ok: boolean;
  error?: string;
}

/**
 * Envia uma criação para a tabela `creations` do Supabase (opcional).
 *
 * A gravação local no IndexedDB continua sendo a fonte principal: se o
 * Supabase não estiver configurado ou a requisição falhar, o Estúdio apenas
 * informa o usuário e mantém o projeto salvo localmente.
 */
export async function upsertRemoteCreation(item: unknown): Promise<RemoteCreationResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: "não configurado" };

  const record = item as Record<string, unknown>;

  try {
    const response = await fetch(`${supabase.url}/rest/v1/creations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabase.anonKey,
        Authorization: `Bearer ${supabase.anonKey}`,
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        id: record.id,
        name: record.name,
        description: record.description,
        project: record.project,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
        favorite: record.favorite,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      return { ok: false, error: detail || `HTTP ${response.status}` };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
