-- Baykuş – Soru Defteri: Supabase kurulumu
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Birden fazla kez çalıştırmak güvenlidir.

-- 1) Sorular ve dersler tek tabloda tutulur (data = JSON)
create table if not exists public.items (
  id         text        not null,
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('question', 'subject')),
  data       jsonb       not null,
  updated_at bigint      not null,
  deleted    boolean     not null default false,
  synced_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists items_user_synced on public.items (user_id, synced_at);

-- Her yazmada sunucu saatini damgala (cihazlar bu damgaya göre yeni kayıtları çeker)
create or replace function public.items_touch_synced_at()
returns trigger language plpgsql as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists items_touch on public.items;
create trigger items_touch before insert or update on public.items
for each row execute function public.items_touch_synced_at();

-- 2) Güvenlik: herkes sadece kendi kayıtlarını görür
alter table public.items enable row level security;

drop policy if exists "items_own" on public.items;
create policy "items_own" on public.items
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 3) Fotoğraflar için özel (herkese kapalı) depolama alanı, dosya başı en fazla 5 MB
insert into storage.buckets (id, name, public, file_size_limit)
values ('images', 'images', false, 5242880)
on conflict (id) do nothing;

drop policy if exists "images_select_own" on storage.objects;
drop policy if exists "images_insert_own" on storage.objects;
drop policy if exists "images_update_own" on storage.objects;
drop policy if exists "images_delete_own" on storage.objects;

create policy "images_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
