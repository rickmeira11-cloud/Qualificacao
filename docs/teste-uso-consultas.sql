-- Consultas de medição do teste de uso. Rode no SQL Editor do projeto do Mira (só leitura).
-- Troque as duas datas em "periodo" para o intervalo do teste. Não alteram nada.

-- 1) Resumo por pessoa: leads criados, leads mexidos, dias de uso e completude média.
with periodo as (select date '2026-01-05' as ini, date '2026-01-19' as fim),
pessoas as (
  select u.id, u.email from auth.users u
),
criados as (
  select l.created_by as id, count(*) as leads_criados, round(avg(l.total)::numeric, 1) as pontuacao_media
  from public.leads l, periodo p
  where l.created_at::date between p.ini and p.fim and l.deleted_at is null
  group by 1
),
mexidos as (
  select l.created_by as id, count(*) as leads_atualizados
  from public.leads l, periodo p
  where l.updated_at::date between p.ini and p.fim and l.deleted_at is null
  group by 1
),
dias as (
  select id, count(distinct d) as dias_com_uso from (
    select l.created_by as id, l.updated_at::date as d from public.leads l
    union all select c.created_by, c.created_at::date from public.lead_contatos c
  ) x, periodo p
  where d between p.ini and p.fim group by id
)
select pe.email,
       coalesce(cr.leads_criados, 0)     as leads_criados,
       coalesce(mx.leads_atualizados, 0) as leads_atualizados,
       coalesce(di.dias_com_uso, 0)      as dias_com_uso,
       cr.pontuacao_media
from pessoas pe
left join criados cr using (id)
left join mexidos mx using (id)
left join dias di using (id)
where cr.id is not null or mx.id is not null or di.id is not null
order by dias_com_uso desc, leads_atualizados desc;

-- 2) Contatos registrados ("Liguei" e notas) por pessoa e por dia da semana.
with periodo as (select date '2026-01-05' as ini, date '2026-01-19' as fim)
select u.email, c.created_at::date as dia, count(*) as contatos
from public.lead_contatos c
join auth.users u on u.id = c.created_by, periodo p
where c.created_at::date between p.ini and p.fim
group by 1, 2 order by 2, 1;

-- 3) Follow-up por vendedor: rascunhos separados dos leads em trabalho (status reais: Rascunho, Em andamento,
--    Aguardando retorno cliente, Em nutrição, Perdida).
select coalesce(nullif(l.vendedor, ''), '(sem vendedor)') as vendedor,
       count(*) filter (where l.status <> 'Rascunho')                                   as em_trabalho,
       count(*) filter (where l.status <> 'Rascunho' and l.proxima_contato < current_date) as vencidos_em_trabalho,
       count(*) filter (where l.status = 'Rascunho')                                    as rascunhos,
       count(*) filter (where l.status = 'Rascunho' and l.proxima_contato < current_date)  as rascunhos_vencidos
from public.leads l
where l.deleted_at is null and l.status <> 'Perdida'
group by 1 order by vencidos_em_trabalho desc;

-- 4) Campos mais deixados em branco (onde a ficha trava). Só leads criados no período.
with periodo as (select date '2026-01-05' as ini, date '2026-01-19' as fim),
base as (select l.* from public.leads l, periodo p where l.created_at::date between p.ini and p.fim and l.deleted_at is null)
select campo, round(100.0 * sum(vazio) / nullif(count(*), 0), 0) as pct_em_branco from (
  select 'contato' as campo, (contato is null or contato = '')::int as vazio from base
  union all select 'cargo',            (cargo is null or cargo = '')::int from base
  union all select 'segmento',         (segmento is null or segmento = '')::int from base
  union all select 'erp',              (erp is null or erp = '')::int from base
  union all select 'faturamento',      (faturamento_faixa is null or faturamento_faixa = '')::int from base
  union all select 'num_usuarios',     (num_usuarios is null)::int from base
  union all select 'gatilho',          (gatilho is null or gatilho = '')::int from base
  union all select 'proximo_contato',  (proxima_contato is null)::int from base
  union all select 'etapa',            (etapa is null or etapa = '')::int from base
  union all select 'consentimento',    (consentimento is null)::int from base
) t group by campo order by pct_em_branco desc;

-- 5) Tempo entre criar o lead e o primeiro contato registrado (agilidade), em horas.
with periodo as (select date '2026-01-05' as ini, date '2026-01-19' as fim)
select u.email,
       round(avg(extract(epoch from (pc.primeiro - l.created_at)) / 3600)::numeric, 1) as horas_ate_1o_contato,
       count(*) as leads_com_contato
from public.leads l
join (select lead_id, min(created_at) as primeiro from public.lead_contatos group by 1) pc on pc.lead_id = l.id
join auth.users u on u.id = l.created_by, periodo p
where l.created_at::date between p.ini and p.fim and l.deleted_at is null
group by 1 order by 2;
