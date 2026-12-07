-- Sessões simultâneas v2: a vaga conta só quem bateu o coração nos últimos 3 min, mas o acesso aos dados
-- tolera 15 min de inatividade (notebook em repouso, fila offline). Não apaga mais a sessão de quem está parado.
create or replace function public.abrir_sessao(p_empresa uuid, p_device text) returns text
language plpgsql security definer set search_path = public as $$
declare v_lim int; v_n int;
begin
  if not exists (select 1 from public.minhas_empresas() x where x = p_empresa) then
    raise exception 'sem acesso a esta empresa' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_empresa::text));
  delete from public.sessoes_ativas where empresa_id = p_empresa and last_seen < now() - interval '1 day';
  v_lim := public.limite_simultaneos(p_empresa);
  select count(*) into v_n from public.sessoes_ativas
   where empresa_id = p_empresa and last_seen > now() - interval '3 minutes'
     and not (user_id = auth.uid() and device = p_device);
  if v_lim is not null and v_n >= v_lim then raise exception 'limite_simultaneos' using errcode = 'P0001'; end if;
  insert into public.sessoes_ativas (empresa_id, user_id, device) values (p_empresa, auth.uid(), p_device)
    on conflict (empresa_id, user_id, device) do update set last_seen = now();
  return 'ok';
end $$;

create or replace function public.tem_sessao(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sessoes_ativas s
                  where s.empresa_id = p_empresa and s.user_id = auth.uid() and s.last_seen > now() - interval '15 minutes')
$$;
