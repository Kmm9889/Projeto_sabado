#!/usr/bin/env node
/**
 * Aplica a migração idempotente do Supabase compartilhado.
 *
 * Uso: npm run setup:supabase
 *
 * Credenciais são lidas do .env da raiz. Nada é impresso além do resultado da
 * migração. A senha do banco nunca é enviada ao frontend.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv(file) {
  const values = {};
  if (!fs.existsSync(file)) return values;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match) values[match[1]] = match[2].trim();
  }
  return values;
}

const env = loadEnv(path.join(repoRoot, '.env'));
const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const password = env.SUPABASE_DB_PASSWORD;

if (!url) {
  console.error('SUPABASE_URL ausente no .env da raiz.');
  process.exit(1);
}
if (!password && !env.DATABASE_URL) {
  console.error('Defina SUPABASE_DB_PASSWORD (ou DATABASE_URL) no .env da raiz.');
  process.exit(1);
}

const ref = new URL(url).hostname.split('.')[0];
const migrationFile = path.join(repoRoot, 'supabase', 'migrations', '001_shared_creations.sql');
const sql = fs.readFileSync(migrationFile, 'utf8');

const client = new pg.Client(
  env.DATABASE_URL
    ? { connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } }
    : {
        host: `db.${ref}.supabase.co`,
        port: 5432,
        user: 'postgres',
        password,
        database: 'postgres',
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 15000,
      }
);

try {
  await client.connect();
  await client.query(sql);

  const table = await client.query(
    `select column_name, data_type from information_schema.columns
     where table_schema = 'public' and table_name = 'creations'
     order by ordinal_position`
  );
  const realtime = await client.query(
    `select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'creations'`
  );
  const policies = await client.query(
    `select policyname, cmd from pg_policies
     where schemaname = 'public' and tablename = 'creations' order by policyname`
  );

  console.log('Supabase compartilhado pronto.');
  console.log(`Tabela public.creations: ${table.rows.length} colunas.`);
  console.log(`Realtime: ${realtime.rowCount ? 'publicado' : 'não publicado'}.`);
  console.log(`Políticas RLS: ${policies.rows.map((p) => `${p.policyname} (${p.cmd})`).join(', ') || 'nenhuma'}.`);
} catch (error) {
  console.error('Falha ao aplicar a migração:', error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
