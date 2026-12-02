-- Migração: campos do Dashboard Comercial (etapa, próximo passo, risco, pendência interna).
-- Rodar no SQL editor do Supabase.

alter table leads add column if not exists etapa text;
alter table leads add column if not exists proximo_passo text;
alter table leads add column if not exists risco_motivo text;
alter table leads add column if not exists pendencia_interna text;

alter table leads drop constraint if exists leads_etapa_chk;
alter table leads add constraint leads_etapa_chk check (
  etapa is null or etapa in ('Primeiro contato','Demonstração','Negociação','Proposta enviada','Aguardando assinatura')
);
