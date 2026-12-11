/**
 * Cliente opcional do Supabase.
 *
 * O projeto original importava este módulo, mas os arquivos não existiam no
 * repositório, o que quebrava a página do Estúdio no Vite. Esta implementação
 * mantém o comportamento esperado: sem as variáveis de ambiente configuradas,
 * o app funciona apenas com o armazenamento local (IndexedDB).
 *
 * Para habilitar a sincronização remota, defina no ambiente do Vite:
 *   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
 *   VITE_SUPABASE_ANON_KEY=sua-chave-anon
 */

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

export function getSupabase(): SupabaseConfig | null {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return { url: supabaseUrl.replace(/\/+$/, ""), anonKey: supabaseAnonKey };
}
