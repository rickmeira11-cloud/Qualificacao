-- Leads para agir hoje (só leitura). Rode no SQL Editor do projeto do Mira.

-- A) Follow-up atrasado em leads em trabalho (não rascunho), do mais atrasado ao menos.
select l.empresa, coalesce(nullif(l.vendedor, ''), '(sem vendedor)') as vendedor, l.status, l.etapa,
       l.proxima_contato, (current_date - l.proxima_contato) as dias_atraso, l.proximo_passo
from public.leads l
where l.deleted_at is null and l.status not in ('Perdida', 'Rascunho') and l.proxima_contato < current_date
order by dias_atraso desc;

-- B) Leads sem vendedor (ninguém os enxerga como seus).
select l.id, l.empresa, l.status, l.etapa, l.proxima_contato, l.created_at::date as criado_em
from public.leads l
where l.deleted_at is null and (l.vendedor is null or l.vendedor = '') and l.status <> 'Perdida';

-- C) Rascunhos parados há 14 dias ou mais (candidatos a completar, perder ou excluir).
select l.empresa, coalesce(nullif(l.vendedor, ''), '(sem vendedor)') as vendedor,
       l.updated_at::date as ultima_atualizacao, (current_date - l.updated_at::date) as dias_parado, l.proxima_contato
from public.leads l
where l.deleted_at is null and l.status = 'Rascunho' and l.updated_at < now() - interval '14 days'
order by dias_parado desc;
