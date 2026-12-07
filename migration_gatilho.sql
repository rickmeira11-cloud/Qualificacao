-- Gatilho de compra (motivo concreto para conversar agora).
alter table public.leads add column if not exists gatilho text;
