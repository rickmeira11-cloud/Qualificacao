-- Nova etapa "Diagnóstico" (reunião de ~30 min com o decisor), entre Primeiro contato e Demonstração.
-- Rodar no SQL Editor do Supabase ANTES de usar a etapa na ficha.
alter table public.leads drop constraint if exists leads_etapa_chk;
alter table public.leads add constraint leads_etapa_chk check (
  etapa is null or etapa in ('Primeiro contato','Diagnóstico','Demonstração','Negociação','Proposta enviada','Aguardando assinatura')
);
