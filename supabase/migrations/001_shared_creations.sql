-- Integração ArquiDesign <-> ArquiBuild
-- Tabela única e compartilhada de criações/formas.
--
-- A migração é idempotente: pode ser executada mais de uma vez sem apagar dados.
-- O banco inspecionado não possuía tabelas no schema public; por isso a tabela
-- `creations` é criada aqui. Se ela já existir, apenas as colunas ausentes são
-- adicionadas (nunca há DROP de colunas ou de linhas).

create extension if not exists pgcrypto;

create table if not exists public.creations (
  id uuid primary key default gen_random_uuid(),
  project_id text not null default '',
  object_id text not null default '',
  name text not null,
  description text,
  category text,
  mode text,
  shape_type text not null default 'project',
  coordinates jsonb not null default '{}'::jsonb,
  dimensions jsonb not null default '{}'::jsonb,
  geometry jsonb not null default '{}'::jsonb,
  reconstruction jsonb not null default '{}'::jsonb,
  project jsonb not null default '{}'::jsonb,
  thumbnail_data_url text,
  favorite boolean not null default false,
  source text not null default 'arquidesign',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Compatibilidade com instalações anteriores que já tinham uma tabela
-- `creations` com o subconjunto antigo de colunas.
alter table public.creations add column if not exists project_id text not null default '';
alter table public.creations add column if not exists object_id text not null default '';
alter table public.creations add column if not exists name text;
alter table public.creations add column if not exists description text;
alter table public.creations add column if not exists category text;
alter table public.creations add column if not exists mode text;
alter table public.creations add column if not exists shape_type text not null default 'project';
alter table public.creations add column if not exists coordinates jsonb not null default '{}'::jsonb;
alter table public.creations add column if not exists dimensions jsonb not null default '{}'::jsonb;
alter table public.creations add column if not exists geometry jsonb not null default '{}'::jsonb;
alter table public.creations add column if not exists reconstruction jsonb not null default '{}'::jsonb;
alter table public.creations add column if not exists project jsonb not null default '{}'::jsonb;
alter table public.creations add column if not exists thumbnail_data_url text;
alter table public.creations add column if not exists favorite boolean not null default false;
alter table public.creations add column if not exists source text not null default 'arquidesign';
alter table public.creations add column if not exists created_at timestamptz not null default now();
alter table public.creations add column if not exists updated_at timestamptz not null default now();

-- Chave natural do upsert: uma linha por objeto de um projeto.
-- object_id = '' representa o registro do projeto/desenho 2D.
create unique index if not exists creations_project_object_key
  on public.creations (project_id, object_id);

create index if not exists creations_updated_at_idx
  on public.creations (updated_at desc);

create or replace function public.set_creations_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists creations_set_updated_at on public.creations;
create trigger creations_set_updated_at
  before update on public.creations
  for each row execute function public.set_creations_updated_at();

alter table public.creations enable row level security;

-- Leitura pública apenas para o Realtime e para o fallback de consulta no
-- navegador. Escritas passam pelo backend (service role), que não expõe a
-- chave secreta no frontend.
drop policy if exists "creations_public_read" on public.creations;
create policy "creations_public_read"
  on public.creations
  for select
  using (true);

grant select on public.creations to anon, authenticated;
grant all privileges on public.creations to service_role;

-- Publicação do Realtime (idempotente).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'creations'
    ) then
      execute 'alter publication supabase_realtime add table public.creations';
    end if;
  else
    execute 'create publication supabase_realtime for table public.creations';
  end if;
end;
$$;

comment on table public.creations is
  'Criações/formas compartilhadas entre ArquiDesign (escrita) e ArquiBuild (leitura).';
