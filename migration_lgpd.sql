-- LGPD: exportar todos os dados de um lead e apagá-lo de vez (rodar no SQL Editor).
-- Exportar: gestor da empresa ou o autor do lead (membro ativo). Apagar de vez: só o gestor.

do $$ declare c text; begin
  select conname into c from pg_constraint where conrelid = 'public.log_atividade'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%tela%';
  if c is not null then execute format('alter table public.log_atividade drop constraint %I', c); end if;
  alter table public.log_atividade add constraint log_atividade_tela_chk check (tela in ('equipe','criterios','segmentos','api','metas','lgpd'));
end $$;

create or replace function public.exportar_dados_lead(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l public.leads; r jsonb;
begin
  select * into l from public.leads where id = p_id;
  if not found then raise exception 'lead não encontrado'; end if;
  if not (public.is_gestor_em(l.empresa_id) or (l.created_by = auth.uid() and l.empresa_id in (select public.minhas_empresas()))) then
    raise exception 'sem permissão';
  end if;
  r := jsonb_build_object(
    'exportado_em', now(),
    'lead', to_jsonb(l),
    'contatos', coalesce((select jsonb_agg(to_jsonb(c)) from public.lead_contatos c where c.lead_id = p_id), '[]'::jsonb),
    'etapas', coalesce((select jsonb_agg(to_jsonb(e)) from public.lead_etapa_hist e where e.lead_id = p_id), '[]'::jsonb),
    'arquivos', coalesce((select jsonb_agg(to_jsonb(a)) from public.lead_arquivos a where a.lead_id = p_id), '[]'::jsonb),
    'alteracoes', case when public.is_gestor_em(l.empresa_id) then coalesce((select jsonb_agg(to_jsonb(u)) from public.lead_audit u where u.lead_id = p_id), '[]'::jsonb) else '[]'::jsonb end
  );
  return r;
end $$;
revoke all on function public.exportar_dados_lead(uuid) from public, anon;
grant execute on function public.exportar_dados_lead(uuid) to authenticated;

create or replace function public.apagar_lead_definitivo(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l public.leads;
begin
  select * into l from public.leads where id = p_id;
  if not found then raise exception 'lead não encontrado'; end if;
  if not public.is_gestor_em(l.empresa_id) then raise exception 'sem permissão'; end if;
  -- Os arquivos do Storage são removidos pelo app (API do Storage) antes desta chamada: o Supabase bloqueia DELETE direto em storage.objects.
  perform set_config('mira.apagando_lead', 'on', true); -- leads_audit não registra esta exclusão (nem guarda cópia do lead)
  delete from public.leads where id = p_id; -- contatos, etapas, arquivos e alterações saem por cascade
  insert into public.log_atividade(empresa_id, tela, acao) values (l.empresa_id, 'lgpd', 'Lead apagado definitivamente (LGPD)');
end $$;
revoke all on function public.apagar_lead_definitivo(uuid) from public, anon;
grant execute on function public.apagar_lead_definitivo(uuid) to authenticated;

-- Histórico de alterações: ignora a exclusão definitiva (LGPD). Resto igual ao original.
create or replace function public.leads_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('mira.apagando_lead', true), '') = 'on' then return null; end if;
  insert into public.lead_audit(lead_id, changed_by, changed_by_email, action, old_data, new_data)
  values (coalesce(new.id, old.id), auth.uid(), auth.jwt()->>'email', tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return null;
end $$;
