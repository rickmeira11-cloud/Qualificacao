-- Tela Equipe > Integrações: o gestor lista, cria e revoga as chaves da própria empresa.
-- criar_api_key / revogar_api_key já exigem gestor (is_gestor_em). Esta função só lista (nunca devolve hash nem secret).
drop function if exists public.listar_api_keys(uuid);
create function public.listar_api_keys(p_empresa uuid)
returns table(id uuid, nome text, client_id text, ativo boolean, limite_min integer, created_at timestamptz, last_used_at timestamptz, revoked_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_gestor_em(p_empresa) then raise exception 'apenas gestor' using errcode = '42501'; end if;
  return query select k.id, k.nome, k.client_id, k.ativo, k.limite_min, k.created_at, k.last_used_at, k.revoked_at
    from public.api_keys k where k.empresa_id = p_empresa order by k.created_at desc;
end $$;
revoke all on function public.listar_api_keys(uuid) from public, anon;
grant execute on function public.listar_api_keys(uuid) to authenticated;
