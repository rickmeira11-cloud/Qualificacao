update public.leads set erp = 'ERP próprio' where lower(btrim(erp)) in ('erp próprio','erp proprio','sistema próprio','sistema proprio');
update public.leads set concorrente = 'ERP próprio' where lower(btrim(concorrente)) in ('erp próprio','erp proprio','sistema próprio','sistema proprio');
update public.leads set erp = 'TOTVS Moda' where lower(btrim(erp)) = 'totvs moda';
update public.leads set concorrente = 'TOTVS Moda' where lower(btrim(concorrente)) = 'totvs moda';
delete from public.lista_opcoes where lower(btrim(valor)) in ('erp próprio','erp proprio','sistema próprio','sistema proprio','totvs moda');
insert into public.lista_opcoes (tipo, valor) values ('erp','ERP próprio'),('concorrente','ERP próprio'),('erp','TOTVS Moda'),('concorrente','TOTVS Moda') on conflict do nothing;
select tipo, valor from public.lista_opcoes order by tipo, valor;
