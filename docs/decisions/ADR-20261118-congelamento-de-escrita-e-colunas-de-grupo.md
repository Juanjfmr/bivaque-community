# ADR-20261118-congelamento-de-escrita-e-colunas-de-grupo

Status: Aceito por delegação — aguarda ratificação

Situação hoje: Vigente; o [ADR de veto nas demais tabelas](ADR-20261118-veto-de-escrita-nas-demais-tabelas-de-conteudo.md) complementa a proteção.

Data: 18/11/2026

## Decisão

O [ADR de suspensão](ADR-20260901-account-suspension.md) prevê bloqueio de escrita e preservação da leitura. Os grants de coluna impedem que o UPDATE direto contorne as RPCs de grupo.

1. As policies `posts_update_own`, `posts_delete_own`, `comments_update_own` e
   `comments_delete_own` passam a exigir `not public.is_account_suspended((select auth.uid()))` e
   `not private.account_deletion_requested((select auth.uid()))`, em `USING` e em `WITH CHECK`. Autoria,
   soft delete e escopo de escrita ficam como estavam. Suspensão vencida (`expires_at` no passado)
   não congela, porque o helper já a ignora.
2. O UPDATE de `authenticated` em `groups` fica só em `name`, `description`, `visibility`, `rules` e
   `pinned_post_id`. Titularidade muda pela `transfer_group_ownership`; exclusão pela `delete_group`;
   `is_default` pela `set_group_default`. `community_id` (legado), `locality_id`, `created_by`,
   `owner_user_id` e `is_deleted` não são mais escritas pela Data API.
3. A mudança vai numa migration nova, `20261118030820_authz_write_freeze_and_group_columns`, gerada
   pela CLI; nenhuma migration aplicada é editada.

## Consequências

- A recusa do soft delete direto de grupo passa de P0001 (trigger `block_soft_delete_groups`) para
  42501 (privilégio de coluna). O trigger continua como segunda barreira; `reports-denials.sql`
  passa a esperar 42501.
- Nenhuma tela grava as colunas retiradas: a web antiga exclui e transfere grupo pelas RPCs, e a
  rota do app `grupos/publicacoes/[id]/acoes` grava direto só `pinned_post_id`, que continua no grant.
- Sob RLS o UPDATE recusado pelo `USING` volta sem erro e com zero linhas. A edição de publicação da
  web antiga (`feed-post-edit.tsx`) passa a pedir a linha de volta e trata zero linhas como falha,
  para a conta congelada não ver "Alterações salvas".
- Conta com pedido de exclusão também deixa de editar e apagar o próprio conteúdo enquanto o pedido
  existir, coerente com o INSERT. Cancelar o pedido devolve a escrita.
- Suspensão sem prazo tira do titular o meio de apagar sozinho o próprio conteúdo público; o
  caminho é o suporte, como no ADR-20260914 (conteúdo público permanece depois da exclusão).
- A proteção das demais tabelas é tratada no [ADR complementar](ADR-20261118-veto-de-escrita-nas-demais-tabelas-de-conteudo.md). A decisão do dono de 18/11 permite que a pessoa suspensa peça no app a remoção do próprio conteúdo, sujeita à aprovação da moderação; a implementação permanece no [backlog](../BACKLOG.md).
- Fora deste ADR, ficam no relatório de 13/11: AUTHZ-003 (policy duplicada em `post_reactions`),
  AUTHZ-004 (grants de RPC definer a `anon`) e AUTHZ-005 (inventário por camada).
