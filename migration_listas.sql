-- Listas compartilhadas de ERP atual e Concorrente (novos valores digitados em "Outro" entram aqui).
create table if not exists public.lista_opcoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('erp','concorrente')),
  valor text not null,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);
create unique index if not exists lista_opcoes_uq on public.lista_opcoes (tipo, lower(btrim(valor)));
alter table public.lista_opcoes enable row level security;
drop policy if exists lista_opcoes_sel on public.lista_opcoes;
drop policy if exists lista_opcoes_ins on public.lista_opcoes;
drop policy if exists lista_opcoes_del on public.lista_opcoes;
create policy lista_opcoes_sel on public.lista_opcoes for select to authenticated using (true);
create policy lista_opcoes_ins on public.lista_opcoes for insert to authenticated with check (created_by = auth.uid());
create policy lista_opcoes_del on public.lista_opcoes for delete to authenticated using (public.is_gestor());

-- Aproveita os valores já digitados nos leads (mantém a grafia mais frequente).
insert into public.lista_opcoes (tipo, valor)
select 'erp', v from (select btrim(erp) v from public.leads where coalesce(btrim(erp),'')<>'' group by 1) x
on conflict do nothing;
insert into public.lista_opcoes (tipo, valor)
select 'concorrente', v from (select btrim(concorrente) v from public.leads where coalesce(btrim(concorrente),'')<>'' group by 1) x
on conflict do nothing;
