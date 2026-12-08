-- API pública do Mira (/v1): chaves por empresa, webhooks de status e limite de requisições.
-- Rodar no SQL Editor do Supabase (idempotente). Depois: implantar a function "api-leads" (ver docs/api/README.md).
-- Sem extensões extras: usa sha256() e gen_random_uuid() nativos do Postgres.

-- 1. Campo para guardar ids de sistemas externos (HubSpot, Pipedrive, ...): {"hubspot_deal_id":"123"}.
alter table public.leads add column if not exists ids_externos jsonb not null default '{}'::jsonb;
-- Leads criados pela API podem não ter dono (created_by). Só o gestor os enxerga até serem reatribuídos.
alter table public.leads alter column created_by drop not null;

-- 2. Credenciais de API por empresa: client_id + client_secret. Cada credencial enxerga só os dados da própria empresa.
--    O secret aparece uma única vez, ao ser criado (só o hash fica no banco).
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null,
  client_id text not null unique,   -- identificador público da credencial (pode aparecer em logs)
  key_hash text not null unique,    -- sha256 do client_secret (o secret em si nunca é guardado)
  limite_min integer not null default 60 check (limite_min between 1 and 6000),
  ativo boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists api_keys_empresa_idx on public.api_keys (empresa_id);
alter table public.api_keys enable row level security;   -- sem policies: só service_role e funções security definer

-- 3. Webhooks e fila de entregas.
create table if not exists public.api_webhooks (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  api_key_id uuid not null references public.api_keys(id) on delete cascade,
  url text not null check (url ~ '^https://'),
  segredo text not null,   -- usado para assinar (HMAC); retornado só na criação
  eventos text[] not null default array['lead.criado','lead.classificacao_alterada','lead.status_alterado'],
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists api_webhooks_empresa_idx on public.api_webhooks (empresa_id) where ativo;
alter table public.api_webhooks enable row level security;

create table if not exists public.api_webhook_entregas (
  id bigserial primary key,
  webhook_id uuid not null references public.api_webhooks(id) on delete cascade,
  empresa_id uuid not null,
  evento text not null,
  payload jsonb not null,
  tentativas integer not null default 0,
  proxima_tentativa timestamptz not null default now(),
  entregue_em timestamptz,
  ultimo_status integer,
  ultimo_erro text,
  created_at timestamptz not null default now()
);
create index if not exists api_entregas_pendentes_idx on public.api_webhook_entregas (proxima_tentativa) where entregue_em is null;
alter table public.api_webhook_entregas enable row level security;

-- 4. Limite de requisições por chave (janela de 1 minuto).
create table if not exists public.api_rate (
  key_id uuid not null references public.api_keys(id) on delete cascade,
  janela timestamptz not null,
  n integer not null default 0,
  primary key (key_id, janela)
);
alter table public.api_rate enable row level security;

drop function if exists public.api_hit(uuid);
create function public.api_hit(p_key uuid)
returns table(hits integer, janela_ini timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_j timestamptz := date_trunc('minute', now());
begin
  if random() < 0.02 then delete from public.api_rate x where x.janela < now() - interval '10 minutes'; end if;
  return query
    insert into public.api_rate as r (key_id, janela, n) values (p_key, v_j, 1)
    on conflict on constraint api_rate_pkey do update set n = r.n + 1
    returning r.n, r.janela;
end $$;

-- 5. Gestão de chaves. Gestores chamam por RPC; no SQL Editor (sem login) funciona direto.
drop function if exists public.criar_api_key(uuid, text, integer);
create function public.criar_api_key(p_empresa uuid, p_nome text, p_limite integer default 60)
returns table(client_id text, client_secret text)
language plpgsql security definer set search_path = public as $$
declare v_id text; v_secret text;
begin
  if auth.uid() is not null and not public.is_gestor_em(p_empresa) then raise exception 'apenas gestor' using errcode = '42501'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'nome obrigatório'; end if;
  if p_empresa is null or not exists (select 1 from public.empresas where id = p_empresa) then raise exception 'empresa não encontrada (confira o código em: select id, codigo, nome from public.empresas)'; end if;
  v_id := 'mira_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  v_secret := 'mira_sk_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.api_keys (empresa_id, nome, client_id, key_hash, limite_min)
    values (p_empresa, trim(p_nome), v_id, encode(sha256(convert_to(v_secret, 'UTF8')), 'hex'), greatest(1, least(coalesce(p_limite, 60), 6000)));
  return query select v_id, v_secret;   -- única vez em que o secret aparece
end $$;

create or replace function public.revogar_api_key(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare v_emp uuid;
begin
  select empresa_id into v_emp from public.api_keys where id = p_id;
  if v_emp is null then raise exception 'chave não encontrada'; end if;
  if auth.uid() is not null and not public.is_gestor_em(v_emp) then raise exception 'apenas gestor' using errcode = '42501'; end if;
  update public.api_keys set ativo = false, revoked_at = now() where id = p_id;
end $$;

-- 6. Dono do lead criado pela API: resolve e-mail do vendedor dentro da empresa da chave.
create or replace function public.api_resolver_vendedor(p_empresa uuid, p_email text)
returns table(id uuid, nome text)
language sql stable security definer set search_path = public, auth as $$
  select u.id, initcap(lower((regexp_split_to_array(split_part(u.email::text, '@', 1), '[._+-]+'))[1]))
    from auth.users u join public.empresa_membros m on m.user_id = u.id
   where m.empresa_id = p_empresa and m.ativo and lower(u.email::text) = lower(trim(p_email))
   limit 1;
$$;

-- 7. Eventos de webhook: criação, mudança de classificação e de status. Nunca bloqueia a gravação do lead.
create or replace function public.api_lead_evento()
returns trigger
language plpgsql security definer set search_path = public as $$
declare ev text[] := '{}'; e text; w record; d jsonb;
begin
  if not exists (select 1 from public.api_webhooks where empresa_id = new.empresa_id and ativo) then return new; end if;
  if tg_op = 'INSERT' then ev := array['lead.criado'];
  else
    if new.classificacao is distinct from old.classificacao then ev := array_append(ev, 'lead.classificacao_alterada'); end if;
    if new.status is distinct from old.status then ev := array_append(ev, 'lead.status_alterado'); end if;
  end if;
  if array_length(ev, 1) is null then return new; end if;
  d := jsonb_build_object('empresa', new.empresa, 'classificacao', new.classificacao, 'status', new.status, 'etapa', new.etapa,
         'total', new.total, 'vendedor', new.vendedor, 'valor_oportunidade', new.valor_oportunidade, 'ids_externos', new.ids_externos);
  if tg_op = 'UPDATE' then d := d || jsonb_build_object('classificacao_anterior', old.classificacao, 'status_anterior', old.status); end if;
  foreach e in array ev loop
    for w in select id from public.api_webhooks where empresa_id = new.empresa_id and ativo and e = any (eventos) loop
      insert into public.api_webhook_entregas (webhook_id, empresa_id, evento, payload)
      values (w.id, new.empresa_id, e, jsonb_build_object('lead_id', new.id, 'evento', e, 'timestamp', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'dados', d));
    end loop;
  end loop;
  return new;
exception when others then
  raise warning 'api_lead_evento: %', sqlerrm;
  return new;
end $$;

drop trigger if exists api_lead_evento_tg on public.leads;
create trigger api_lead_evento_tg after insert or update of classificacao, status on public.leads
  for each row execute function public.api_lead_evento();

-- 8. Permissões: tabelas só pela service_role; criar/revogar chave só para logados (gestor) e SQL Editor.
revoke all on public.api_keys, public.api_webhooks, public.api_webhook_entregas, public.api_rate from public, anon, authenticated;
revoke all on function public.api_hit(uuid), public.api_resolver_vendedor(uuid, text), public.api_lead_evento() from public, anon, authenticated;
revoke all on function public.criar_api_key(uuid, text, integer), public.revogar_api_key(uuid) from public, anon;
grant execute on function public.criar_api_key(uuid, text, integer), public.revogar_api_key(uuid) to authenticated;
grant execute on function public.api_hit(uuid), public.api_resolver_vendedor(uuid, text) to service_role;
grant select, insert, update, delete on public.api_keys, public.api_webhooks, public.api_webhook_entregas, public.api_rate to service_role;
grant usage, select on sequence public.api_webhook_entregas_id_seq to service_role;
