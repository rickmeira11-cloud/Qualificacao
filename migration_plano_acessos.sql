-- Plano, limite e quem está online agora (para o gestor da empresa).
create or replace function public.plano_acessos(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare r jsonb;
begin
  if not public.pode_gerir_empresa(p_empresa) then raise exception 'sem permissão' using errcode = '42501'; end if;
  select jsonb_build_object(
    'plano', e.plano,
    'limite', public.limite_simultaneos(p_empresa),
    'cadastrados', (select count(*) from public.empresa_membros m where m.empresa_id = p_empresa and m.ativo),
    'online', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'email', u.email, 'desde', s.last_seen) order by s.last_seen desc)
                          from public.sessoes_ativas s join auth.users u on u.id = s.user_id
                         where s.empresa_id = p_empresa and s.last_seen > now() - interval '3 minutes'), '[]'::jsonb))
    into r from public.empresas e where e.id = p_empresa;
  return r;
end $$;
revoke all on function public.plano_acessos(uuid) from public, anon;
grant execute on function public.plano_acessos(uuid) to authenticated;
