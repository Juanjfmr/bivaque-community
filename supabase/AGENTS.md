# Supabase — regras do Bivaque

Vale para `supabase/**` e para toda mudança que dependa de banco, Auth, Storage, RLS, RPC, grants,
Cron ou `pg_net`. As regras gerais estão em [AGENTS.md](../AGENTS.md).

Este arquivo guarda só o que é próprio do Bivaque. Para prática geral, use as skills oficiais de
[supabase/agent-skills](https://github.com/supabase/agent-skills) (`supabase` e
`supabase-postgres-best-practices`) e a documentação atual, porque o Supabase muda rápido. Em conflito,
as decisões de produto e segurança do Bivaque valem primeiro.

A CLI é a `2.107.0` instalada no repositório (`npx pnpm@11.18.0 exec supabase`). Atualizar a versão é uma
mudança separada.

## Onde está a verdade

- Esquema: `supabase/migrations/`. Testes: `supabase/tests/*.sql`. Dados locais: `supabase/seed.sql`.
- Tipos públicos: `supabase/database.generated.ts`, gerados só da schema `public`
  (`npx pnpm@11.18.0 generate:types`).
- Quem pode o quê: `docs/LANCAMENTO.md` e as ADRs aceitas em `docs/decisions/` e `docs/decisoes/`.

Tipo gerado, plano antigo e código do app não provam o estado do banco.

## Migrations

- São imperativas; não existe `supabase/schemas/`.
- Experimente no banco **local** com `supabase db query` ou `execute_sql`. Não use `apply_migration` para
  experimentar: ele grava histórico e suja o diff.
- Crie o arquivo com `supabase migration new <nome>`, nunca com horário inventado, ou gere com
  `supabase db pull <nome> --local --yes`. Leia o SQL gerado antes de commitar.
- Antes do commit: `supabase db advisors`, `supabase migration list --local` e replay em banco limpo.
- Migration aplicada não muda; crie outra.
- Coluna de escopo e as políticas que a leem entram juntas.
- Não afrouxe grant, RLS ou função privilegiada só para um teste ou uma tela passar.
- Comando remoto (`--linked`) só de leitura.
- Não persista CPF cru, payload do Portal, OM ou posto onde são proibidos, endereço residencial, nem
  documento de verificação além do prazo permitido.

## `service_role` não é quem chamou

Numa RPC chamada com `service_role`, `auth.uid()` e `auth.jwt()` podem vir vazios. Por isso:

1. resolva a pessoa pela sessão autenticada no servidor;
2. passe só o que a RPC precisa;
3. autorize de novo no servidor ou no banco;
4. prove o caso permitido e o negado.

O `user_id` do objeto alvo não identifica quem chamou.

## Dois estados do banco local

O pgTAP roda sem seed, com fixtures próprias em `supabase/tests/fixtures/`. O E2E e o app usam o seed.
Não junte os dois, nem use UUID de fixture no E2E.

```sh
# pgTAP: sem seed
npx pnpm@11.18.0 exec supabase db reset --local --no-seed
npx pnpm@11.18.0 test:db
npx pnpm@11.18.0 db:lint

# E2E e app: com seed
npx pnpm@11.18.0 exec supabase db reset --local
```

Entre o reset sem seed e o `test:db`, não rode dev server, captura nem nada que grave linhas. O reset
apaga o banco local: confira antes se outra sessão está usando a mesma stack.

## Pronto

pgTAP verde não basta quando a mudança atravessa para o app. Prove também a camada mais próxima onde ainda
pode falhar: assinatura da RPC, grant do papel real, identidade de quem chama e erro do banco que chega à
tela como erro, não como lista vazia.
