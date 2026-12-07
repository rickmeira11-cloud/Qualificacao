-- Dor → Impacto → Prioridade por lead (lista em JSON).
alter table public.leads add column if not exists dores jsonb;
