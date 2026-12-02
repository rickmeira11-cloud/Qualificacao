-- Migração: metas mensais por vendedor e probabilidades por etapa (previsão de receita).
-- Rodar no SQL editor do Supabase. Escrita só para o gestor (public.is_gestor()).

create table if not exists public.metas (
  vendedor text not null,
  mes date not null,
  valor numeric(14,2) not null check (valor >= 0),
  updated_at timestamptz not null default now(),
  primary key (vendedor, mes)
);
create table if not exists public.config_comercial (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.metas enable row level security;
alter table public.config_comercial enable row level security;
revoke all on public.metas, public.config_comercial from anon;
grant select, insert, update on public.metas, public.config_comercial to authenticated;

drop policy if exists metas_select on public.metas;
create policy metas_select on public.metas for select to authenticated using (true);
drop policy if exists metas_ins on public.metas;
create policy metas_ins on public.metas for insert to authenticated with check (public.is_gestor());
drop policy if exists metas_upd on public.metas;
create policy metas_upd on public.metas for update to authenticated using (public.is_gestor()) with check (public.is_gestor());

drop policy if exists config_select on public.config_comercial;
create policy config_select on public.config_comercial for select to authenticated using (true);
drop policy if exists config_ins on public.config_comercial;
create policy config_ins on public.config_comercial for insert to authenticated with check (public.is_gestor());
drop policy if exists config_upd on public.config_comercial;
create policy config_upd on public.config_comercial for update to authenticated using (public.is_gestor()) with check (public.is_gestor());
