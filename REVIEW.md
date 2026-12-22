# Instruções de revisão

O pior erro aqui é uma pessoa ver dado de outra que não deveria: Força, OM, CPF, endereço, documento,
conversa ou conteúdo de outro escopo. Isso é sempre Important.

- Afirmação sobre comportamento precisa de arquivo e linha como prova.
- Se o erro faz parte de um padrão, diga, para que todos os casos sejam corrigidos.
- Migration com coluna de escopo: a política que a lê vem na mesma migration, com teste do caso permitido
  e do negado. Migration já aplicada não muda.
- Função chamada por `service_role`: quem chama vem da sessão no servidor, nunca de parâmetro do cliente.
- Consulta nova: o `error` é lido? Falha exibida como lista vazia já foi para produção.
- Embed do PostgREST: existe chave estrangeira entre as duas tabelas?
- Mudou comportamento: a especificação em `docs/produto` muda no mesmo PR.
- Ignore lockfile, `supabase/database.generated.ts` e o que o CI já confere (formatação, tipos).
- Estilo e nomes são Nit. No máximo cinco por revisão.
