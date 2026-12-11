-- Visual AI · plataforma de reconhecimento de objetos
-- Migração inicial: perfis, análises, objetos detectados, pesquisa de preços,
-- ofertas, conversas e mensagens. Todas as tabelas usam RLS por dono.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Perfis
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Análises
-- ---------------------------------------------------------------------------
create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('object', 'scene')),
  title text not null,
  category text,
  summary text,
  image_path text,
  confidence numeric(4, 3)
    check (confidence is null or (confidence >= 0 and confidence <= 1)),
  model text,
  analysis jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists analyses_user_created_idx
  on public.analyses (user_id, created_at desc);
create index if not exists analyses_kind_idx
  on public.analyses (kind);

-- ---------------------------------------------------------------------------
-- 3. Objetos detectados dentro de uma análise
-- ---------------------------------------------------------------------------
create table if not exists public.detected_objects (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analyses (id) on delete cascade,
  label text not null,
  display_name text,
  category text,
  confidence numeric(4, 3)
    check (confidence is null or (confidence >= 0 and confidence <= 1)),
  bbox jsonb,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists detected_objects_analysis_idx
  on public.detected_objects (analysis_id, position);

-- ---------------------------------------------------------------------------
-- 4. Consultas de preço
-- ---------------------------------------------------------------------------
create table if not exists public.price_searches (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analyses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  query text not null,
  provider text not null,
  status text not null default 'ok'
    check (status in ('ok', 'empty', 'unconfigured', 'error')),
  result_count integer not null default 0,
  message text,
  raw jsonb,
  created_at timestamptz not null default now()
);

create index if not exists price_searches_analysis_idx
  on public.price_searches (analysis_id, created_at desc);
create index if not exists price_searches_user_idx
  on public.price_searches (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Ofertas encontradas
-- ---------------------------------------------------------------------------
create table if not exists public.price_offers (
  id uuid primary key default gen_random_uuid(),
  search_id uuid not null references public.price_searches (id) on delete cascade,
  title text not null,
  store text,
  price numeric(12, 2)
    check (price is null or price >= 0),
  currency text not null default 'BRL',
  condition text not null default 'nao_informado'
    check (condition in ('novo', 'usado', 'recondicionado', 'nao_informado')),
  availability text not null default 'nao_informado'
    check (availability in ('em_estoque', 'esgotado', 'nao_informado')),
  url text not null,
  source text,
  snippet text,
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists price_offers_search_idx
  on public.price_offers (search_id, price);
create index if not exists price_offers_url_idx
  on public.price_offers (url);

-- ---------------------------------------------------------------------------
-- 6. Conversas por objeto
-- ---------------------------------------------------------------------------
create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analyses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_threads_analysis_idx
  on public.chat_threads (analysis_id, updated_at desc);
create index if not exists chat_threads_user_idx
  on public.chat_threads (user_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- 7. Mensagens
-- ---------------------------------------------------------------------------
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_thread_idx
  on public.chat_messages (thread_id, created_at);

-- ---------------------------------------------------------------------------
-- Funções e gatilhos
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists analyses_set_updated_at on public.analyses;
create trigger analyses_set_updated_at
  before update on public.analyses
  for each row execute function public.set_updated_at();

drop trigger if exists chat_threads_set_updated_at on public.chat_threads;
create trigger chat_threads_set_updated_at
  before update on public.chat_threads
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.analyses enable row level security;
alter table public.detected_objects enable row level security;
alter table public.price_searches enable row level security;
alter table public.price_offers enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "analyses_owner_all" on public.analyses;
create policy "analyses_owner_all" on public.analyses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "detected_objects_owner_all" on public.detected_objects;
create policy "detected_objects_owner_all" on public.detected_objects
  for all
  using (
    exists (
      select 1 from public.analyses a
      where a.id = detected_objects.analysis_id and a.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.analyses a
      where a.id = detected_objects.analysis_id and a.user_id = auth.uid()
    )
  );

drop policy if exists "price_searches_owner_all" on public.price_searches;
create policy "price_searches_owner_all" on public.price_searches
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "price_offers_owner_all" on public.price_offers;
create policy "price_offers_owner_all" on public.price_offers
  for all
  using (
    exists (
      select 1 from public.price_searches s
      where s.id = price_offers.search_id and s.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.price_searches s
      where s.id = price_offers.search_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "chat_threads_owner_all" on public.chat_threads;
create policy "chat_threads_owner_all" on public.chat_threads
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "chat_messages_owner_all" on public.chat_messages;
create policy "chat_messages_owner_all" on public.chat_messages
  for all
  using (
    exists (
      select 1 from public.chat_threads t
      where t.id = chat_messages.thread_id and t.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.chat_threads t
      where t.id = chat_messages.thread_id and t.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Storage privado para imagens de análise
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'analysis-images',
  'analysis-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "analysis_images_select_own" on storage.objects;
create policy "analysis_images_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'analysis-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "analysis_images_insert_own" on storage.objects;
create policy "analysis_images_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'analysis-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "analysis_images_update_own" on storage.objects;
create policy "analysis_images_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'analysis-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'analysis-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "analysis_images_delete_own" on storage.objects;
create policy "analysis_images_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'analysis-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
