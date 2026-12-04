-- Trava no banco o limite de acessos simultâneos:
-- 1) abrir_sessao serializa por empresa (sem corrida entre dois logins ao mesmo tempo);
-- 2) os dados só são acessíveis por quem tem sessão ativa (batimento nos últimos 5 min).
create or replace function public.abrir_sessao(p_empresa uuid, p_device text) returns text
language plpgsql security definer set search_path = public as $$
declare v_lim int; v_n int;
begin
  if not exists (select 1 from public.minhas_empresas() x where x = p_empresa) then
    raise exception 'sem acesso a esta empresa' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_empresa::text));
  delete from public.sessoes_ativas where empresa_id = p_empresa and last_seen < now() - interval '3 minutes';
  update public.sessoes_ativas set last_seen = now() where empresa_id = p_empresa and user_id = auth.uid() and device = p_device;
  if found then return 'ok'; end if;
  v_lim := public.limite_simultaneos(p_empresa);
  select count(*) into v_n from public.sessoes_ativas where empresa_id = p_empresa;
  if v_lim is not null and v_n >= v_lim then raise exception 'limite_simultaneos' using errcode = 'P0001'; end if;
  insert into public.sessoes_ativas (empresa_id, user_id, device) values (p_empresa, auth.uid(), p_device);
  return 'ok';
end $$;

create or replace function public.tem_sessao(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sessoes_ativas s
                  where s.empresa_id = p_empresa and s.user_id = auth.uid() and s.last_seen > now() - interval '5 minutes')
$$;
revoke all on function public.tem_sessao(uuid) from public, anon;
grant execute on function public.tem_sessao(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['leads','lead_contatos','lead_etapa_hist','lead_audit','lead_arquivos','lista_opcoes','metas','config_comercial'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists sessao_ativa on public.%I', t);
      execute format('create policy sessao_ativa on public.%I as restrictive for all to authenticated using (public.tem_sessao(empresa_id)) with check (public.tem_sessao(empresa_id))', t);
    end if;
  end loop;
end $$;

-- Reverter: drop policy sessao_ativa on public.<tabela>; (em cada tabela acima)
