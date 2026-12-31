-- A carga das perguntas do "Resumo do Bivaque" (scripts/seed-perguntas.mjs) cria
-- a pergunta com a chave de serviço, que só tinha leitura nesta tabela. Libera
-- apenas a criação, e apenas das colunas que a carga preenche.

grant insert (author_id, locality_id, title, body, category)
  on public.recommendation_requests to service_role;
