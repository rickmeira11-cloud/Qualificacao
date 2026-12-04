-- Catálogo de tipos de negócio (verticais) com segmentos, mantido pelo administrador da plataforma.
create table if not exists public.verticais (
  codigo text primary key check (codigo ~ '^[a-z0-9-]{2,40}$'),
  nome text not null,
  descricao text not null default '',
  segmentos jsonb not null default '[]'::jsonb,
  ativo boolean not null default true,
  ordem int not null default 100
);
alter table public.verticais enable row level security;
drop policy if exists verticais_sel on public.verticais;
create policy verticais_sel on public.verticais for select to authenticated using (true);
drop policy if exists verticais_adm on public.verticais;
create policy verticais_adm on public.verticais for all to authenticated using (public.is_plataforma_admin()) with check (public.is_plataforma_admin());
grant select, insert, update, delete on public.verticais to authenticated;

insert into public.verticais (codigo, nome, descricao, segmentos, ordem) values
 ('textil','Indústria têxtil','Gestão para a cadeia têxtil e da moda: confecção, tecelagem, beneficiamento e fiação.','["Confecção","Tecelagem plana","Tecelagem circular","Beneficiamento","Fiação","Verticalizada","Outro"]',10),
 ('agro','Agro','Soluções para gestão agrícola, pecuária e cadeias do agronegócio.','["Agricultura","Pecuária","Agroindústria","Cooperativa","Insumos e revenda","Outro"]',20),
 ('logistica','Logística','Controle de operações logísticas, frotas e armazenagem.','["Transportadora","Operador logístico","Armazenagem / WMS","Gestão de frotas","Courier / last mile","Outro"]',30),
 ('manufatura','Manufatura','Gestão de produção, custos e chão de fábrica para indústrias.','["Metalmecânico","Plásticos e embalagens","Alimentos e bebidas","Químico","Eletroeletrônico","Móveis","Outro"]',40),
 ('distribuicao','Distribuição','Forte atuação no setor atacadista distribuidor, incluindo gestão de armazéns (WMS).','["Atacado","Varejo","E-commerce","Indústria / fabricante","Distribuidor regional","Importador","Outro"]',50),
 ('varejo','Varejo','Gestão omnichannel, retaguarda, PDV e soluções para supermercados, moda, home centers, redes, franquias, postos e setor automotivo.','["Supermercado","Moda e vestuário","Home center / materiais","Rede / franquia","Posto de combustível","Automotivo","Outro"]',60),
 ('servicos','Prestadores de serviços','Ferramentas administrativas, financeiras e operacionais para empresas de serviços.','["Consultoria","TI e software","Manutenção e assistência","Facilities","Contabilidade / BPO","Outro"]',70),
 ('educacional','Educacional','Gestão acadêmica, financeira e administrativa para instituições de ensino.','["Escola básica","Ensino superior","Curso técnico / idiomas","EAD","Outro"]',80),
 ('hospitalidade','Hospitalidade','Soluções voltadas a hotéis, resorts e meios de hospedagem.','["Hotel","Resort","Pousada","Hostel / alojamento","Outro"]',90),
 ('construcao','Construção','Gestão de obras, incorporadoras e construtoras.','["Construtora","Incorporadora","Empreiteira","Engenharia / obras","Outro"]',100),
 ('saude','Saúde','Sistemas para hospitais, clínicas e operadoras.','["Hospital","Clínica","Laboratório","Operadora de saúde","Odontologia","Outro"]',110),
 ('juridico','Jurídico','Gestão de processos, escritórios e departamentos jurídicos.','["Escritório de advocacia","Departamento jurídico","Cartório","Outro"]',120),
 ('financeiro','Financial Services','Soluções para instituições financeiras e serviços de crédito.','["Banco / cooperativa de crédito","Financeira / fintech","Seguradora","Corretora","Factoring / securitizadora","Outro"]',130),
 ('generico','Genérico','Perfil neutro para empresas de qualquer setor.','["Indústria","Comércio","Serviços","Tecnologia","Outro"]',900)
on conflict (codigo) do nothing;

-- empresas.vertical passa a referenciar o catálogo (em vez de lista fixa)
alter table public.empresas drop constraint if exists empresas_vertical_chk;
alter table public.empresas drop constraint if exists empresas_vertical_fk;
alter table public.empresas add constraint empresas_vertical_fk foreign key (vertical) references public.verticais(codigo);

select codigo, nome, jsonb_array_length(segmentos) as segmentos from public.verticais order by ordem;
