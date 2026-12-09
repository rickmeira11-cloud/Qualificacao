-- Detalhe do que mudou (antes → depois) no registro de modificações.
alter table public.log_atividade add column if not exists detalhe text;
alter table public.log_atividade drop constraint if exists log_atividade_detalhe_chk;
alter table public.log_atividade add constraint log_atividade_detalhe_chk check (detalhe is null or char_length(detalhe) <= 1500);
