-- Migração: upload de arquivos nas fichas (Supabase Storage, bucket privado "anexos").
-- Rodar no SQL editor do Supabase.

insert into storage.buckets (id, name, public, file_size_limit)
values ('anexos', 'anexos', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

do $$
declare t text;
begin
  select format_type(a.atttypid, a.atttypmod) into t
    from pg_attribute a where a.attrelid = 'public.leads'::regclass and a.attname = 'id';
  execute format('create table if not exists public.lead_arquivos (
    id bigint generated always as identity primary key,
    lead_id %s not null references public.leads(id) on delete cascade,
    nome text not null check (char_length(nome) between 1 and 200),
    path text not null unique,
    tamanho bigint,
    created_by uuid not null default auth.uid(),
    created_at timestamptz not null default now())', t);
end $$;

create index if not exists lead_arquivos_lead_idx on public.lead_arquivos (lead_id, created_at desc);

alter table public.lead_arquivos enable row level security;
revoke all on public.lead_arquivos from anon;
grant select, insert, delete on public.lead_arquivos to authenticated;

drop policy if exists arquivos_select on public.lead_arquivos;
create policy arquivos_select on public.lead_arquivos for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_arquivos.lead_id));

drop policy if exists arquivos_insert on public.lead_arquivos;
create policy arquivos_insert on public.lead_arquivos for insert to authenticated
  with check (created_by = auth.uid() and exists (select 1 from public.leads l where l.id = lead_arquivos.lead_id));

drop policy if exists arquivos_delete on public.lead_arquivos;
create policy arquivos_delete on public.lead_arquivos for delete to authenticated
  using (created_by = auth.uid() or public.is_gestor());

-- Storage: só quem enxerga a ficha lê/envia; apaga quem enviou ou o gestor.
drop policy if exists anexos_storage_select on storage.objects;
create policy anexos_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and exists (select 1 from public.lead_arquivos a where a.path = storage.objects.name));

drop policy if exists anexos_storage_insert on storage.objects;
create policy anexos_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and owner = auth.uid());

drop policy if exists anexos_storage_delete on storage.objects;
create policy anexos_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and (owner = auth.uid() or public.is_gestor()));
