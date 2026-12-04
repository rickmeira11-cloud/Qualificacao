-- Padroniza o segmento dos leads existentes (texto livre -> lista) e guarda o texto original.
-- Rodar no SQL Editor do Supabase. Reversível: tabela public.leads_segmento_bkp guarda o valor anterior.
begin;

create table if not exists public.leads_segmento_bkp as
  select id, segmento, obs from public.leads where coalesce(btrim(segmento), '') <> '';
alter table public.leads_segmento_bkp enable row level security;  -- sem policies: só o dono do banco acessa

alter table public.leads disable trigger user;   -- não mexe em updated_at nem gera auditoria em massa

with m as (
  select id, segmento as orig, lower(extensions.unaccent(segmento)) as t from public.leads
   where coalesce(btrim(segmento), '') <> ''
     and segmento not in ('Confecção','Tecelagem plana','Tecelagem circular','Beneficiamento','Fiação','Verticalizada','Outro')
), c as (
  select id, orig,
    case
      when t ~ 'verticaliz' then 'Verticalizada'
      when t ~ '(circular|malha)' then 'Tecelagem circular'
      when t ~ '(beneficiament|tinturar|tingiment|estamparia|acabament|lavanderia)' then 'Beneficiamento'
      when t ~ '(tecelagem|tecido|\mtear|\mplana)' then 'Tecelagem plana'
      when t ~ '(fiac|\mfios?\M)' then 'Fiação'
      when t ~ '(confec|vestuar|\mmoda\M|roupa|private label|camis)' then 'Confecção'
      else null
    end as novo
  from m
)
update public.leads l
   set segmento = coalesce(c.novo, 'Outro'),
       obs = case when c.novo is null
                  then btrim(coalesce(l.obs, '') || E'\nSegmento (original): ' || c.orig, E'\n')
                  else l.obs end
  from c where l.id = c.id;

alter table public.leads enable trigger user;
commit;

-- Conferência:
select coalesce(segmento, '(vazio)') as segmento, count(*) from public.leads group by 1 order by 2 desc;
