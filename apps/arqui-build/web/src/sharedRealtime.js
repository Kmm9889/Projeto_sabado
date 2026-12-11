/**
 * Assinatura em tempo real da tabela pública `creations` do Supabase.
 *
 * Usa somente a chave publicável (sb_publishable_...), que é segura para o
 * navegador e só permite leitura por causa da política RLS. A chave secreta
 * continua exclusivamente no servidor (scripts/shared-api.mjs).
 *
 * Se as variáveis não estiverem configuradas, retorna uma função vazia e o
 * ArquiBuild continua funcionando com a atualização periódica da API.
 */
export function connectSharedRealtime(onChange) {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return () => {};
  }

  let disposed = false;
  let client = null;

  import('@supabase/supabase-js')
    .then(({ createClient }) => {
      if (disposed) return;
      client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      client
        .channel('public:creations')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'creations' },
          () => {
            if (!disposed) onChange();
          }
        )
        .subscribe();
    })
    .catch(() => {
      // Sem Realtime o polling da API compartilhada assume o controle.
    });

  return () => {
    disposed = true;
    if (client) {
      try {
        client.removeAllChannels();
      } catch {
        /* ignore */
      }
    }
  };
}
