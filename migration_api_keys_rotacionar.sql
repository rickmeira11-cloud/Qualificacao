-- Gerar novas credenciais: revoga as chaves ativas da empresa e cria uma nova, na mesma transação.
-- Só o gestor da empresa (is_gestor_em). Devolve o secret uma única vez.
drop function if exists public.rotacionar_api_key(uuid);
create function public.rotacionar_api_key(p_empresa uuid)
returns table(client_id text, client_secret text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_gestor_em(p_empresa) then raise exception 'apenas gestor' using errcode = '42501'; end if;
  update public.api_keys k set ativo = false, revoked_at = now() where k.empresa_id = p_empresa and k.ativo;
  return query select c.client_id, c.client_secret from public.criar_api_key(p_empresa, 'API') c;
end $$;
revoke all on function public.rotacionar_api_key(uuid) from public, anon;
grant execute on function public.rotacionar_api_key(uuid) to authenticated;
