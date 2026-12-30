-- Endereço público de postos, hospitais e escolas (decisão 0004). Vem das bases
-- oficiais pela carga (service_role) e segue a RLS que a tabela já tem: só membro
-- da cidade lê. A lista e a busca não o levam; só a página do lugar. Linhas de uma
-- carga anterior ficam nulas até a carga rodar de novo.

alter table public.local_services
  add column address text check (char_length(address) between 2 and 200);

comment on column public.local_services.address is
  'Rua e número do lugar na base pública (CNES ou INEP). Nulo quando a carga não o leva.';
