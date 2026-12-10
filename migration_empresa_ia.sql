-- Configuração de IA por empresa (provedor, modelo e, opcionalmente, chave própria).
-- Padrão ('padrao') = IA da plataforma (secrets da Edge Function ia-sugestao).
-- A chave NUNCA é devolvida ao navegador: a tabela não tem policy de leitura (só a Edge Function, com service role, lê).
create table if not exists public.empresa_ia (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  provedor text not null default 'padrao' check (provedor in ('padrao','groq','gemini','anthropic')),
  modelo text check (modelo is null or char_length(modelo) <= 100),
  api_key text,
  atualizado_por uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.empresa_ia enable row level security;
revoke all on public.empresa_ia from anon, authenticated;

create or replace function public.obter_ia_config(p_empresa uuid)
returns table (provedor text, modelo text, tem_chave boolean)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_gestor_em(p_empresa) then raise exception 'apenas gestor' using errcode = '42501'; end if;
  return query select coalesce(e.provedor, 'padrao'), e.modelo, (e.api_key is not null and e.api_key <> '')
    from (select 1) x left join public.empresa_ia e on e.empresa_id = p_empresa;
end $$;

create or replace function public.salvar_ia_config(p_empresa uuid, p_provedor text, p_modelo text, p_api_key text default null, p_limpar_chave boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_gestor_em(p_empresa) then raise exception 'apenas gestor' using errcode = '42501'; end if;
  if p_provedor not in ('padrao','groq','gemini','anthropic') then raise exception 'provedor inválido'; end if;
  insert into public.empresa_ia (empresa_id, provedor, modelo, api_key)
  values (p_empresa, p_provedor, nullif(btrim(p_modelo), ''), nullif(btrim(p_api_key), ''))
  on conflict (empresa_id) do update set
    provedor = excluded.provedor,
    modelo = excluded.modelo,
    api_key = case when p_limpar_chave then null when nullif(btrim(p_api_key), '') is not null then btrim(p_api_key) else public.empresa_ia.api_key end,
    atualizado_por = auth.uid(), updated_at = now();
end $$;

revoke all on function public.obter_ia_config(uuid), public.salvar_ia_config(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.obter_ia_config(uuid), public.salvar_ia_config(uuid, text, text, text, boolean) to authenticated;
