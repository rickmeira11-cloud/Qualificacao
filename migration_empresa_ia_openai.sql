-- Libera 'openai' como provedor de IA selecionável por empresa (Equipe > Integrações).
-- Rode depois de migration_empresa_ia.sql.
alter table public.empresa_ia drop constraint if exists empresa_ia_provedor_check;
alter table public.empresa_ia add constraint empresa_ia_provedor_check check (provedor in ('padrao','groq','gemini','anthropic','openai'));

create or replace function public.salvar_ia_config(p_empresa uuid, p_provedor text, p_modelo text, p_api_key text default null, p_limpar_chave boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_gestor_em(p_empresa) then raise exception 'apenas gestor' using errcode = '42501'; end if;
  if p_provedor not in ('padrao','groq','gemini','anthropic','openai') then raise exception 'provedor inválido'; end if;
  insert into public.empresa_ia (empresa_id, provedor, modelo, api_key)
  values (p_empresa, p_provedor, nullif(btrim(p_modelo), ''), nullif(btrim(p_api_key), ''))
  on conflict (empresa_id) do update set
    provedor = excluded.provedor,
    modelo = excluded.modelo,
    api_key = case when p_limpar_chave then null when nullif(btrim(p_api_key), '') is not null then btrim(p_api_key) else public.empresa_ia.api_key end,
    atualizado_por = auth.uid(), updated_at = now();
end $$;
