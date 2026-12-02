-- Migração: registro de contatos por ficha (histórico das conversas).
-- Rodar no SQL editor do Supabase. Detecta o tipo de leads.id automaticamente.

do $$
declare t text;
begin
  select format_type(a.atttypid, a.atttypmod) into t
    from pg_attribute a where a.attrelid = 'public.leads'::regclass and a.attname = 'id';
  execute format('create table if not exists public.lead_contatos (
    id bigint generated always as identity primary key,
    lead_id %s not null references public.leads(id) on delete cascade,
    texto text not null check (char_length(texto) between 1 and 500),
    created_by uuid not null default auth.uid(),
    created_at timestamptz not null default now())', t);
end $$;

create index if not exists lead_contatos_lead_idx on public.lead_contatos (lead_id, created_at desc);

alter table public.lead_contatos enable row level security;
revoke all on public.lead_contatos from anon;
grant select, insert on public.lead_contatos to authenticated;

drop policy if exists contatos_select on public.lead_contatos;
create policy contatos_select on public.lead_contatos for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_contatos.lead_id));

drop policy if exists contatos_insert on public.lead_contatos;
create policy contatos_insert on public.lead_contatos for insert to authenticated
  with check (created_by = auth.uid() and exists (select 1 from public.leads l where l.id = lead_contatos.lead_id));
