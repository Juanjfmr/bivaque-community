# Supabase development baseline

This directory is the source of truth for the Bivaque Community database. It is
independent from every other Supabase project and contains no project reference,
database password, access token, provider credential, or application secret.

## Environment contract

- Local development uses `config.toml` and the Docker-backed CLI stack.
- Test, development, and production must be separate hosted Supabase projects.
- Link only the intended hosted project through an environment-provided project
  reference. Never commit the generated `.temp` link state or credentials.
- Run destructive reset commands only against the local stack. Do not use
  `--linked` with `db reset`.

The future deployment workflow should keep distinct secret variables for each
hosted environment and run `db push --dry-run` before `db push`. This baseline
does not create or link any hosted project.

## Migration workflow

Migrations are imperative and replay in timestamp order:

1. `20260802000100_locality_profile_foundation.sql` creates the public locality,
   membership, and coarse-profile contract and inserts Manaus.
2. `20260802000200_private_trust_family_foundation.sql` creates normalized private
   verification outcomes plus hashed family invitation and account-link records.
3. `20260802000300_foundation_rls.sql` enables RLS, grants minimum privileges, and
   adds locality/profile policies.

Create later changes with:

```sh
npx supabase migration new <short_name>
npx supabase db reset --local
npx supabase test db
npx supabase db lint --local --level error
```

Do not edit an applied migration. Add a later migration instead.

## Privacy boundary

The Data API exposes only `public` and `graphql_public`. Public profiles contain
display name, locality, visibility, timestamps, and bio among other fields. Verification outcomes,
family invitations, and family account links live in the unexposed `private`
schema. Neither `anon` nor `authenticated` has private table privileges; the
authenticated role can execute authorized helpers, including `private.is_locality_member` and `private.is_operator`.

Portal source data is not part of this baseline. The server-only mapper classifies
the source label `reformado` transiently to the private `veteran` value;
the source label itself must never be stored or exposed as a public label. Raw
identifiers, source payloads, military organization, rank, personal address, and
documents must never be persisted.

Accepted family accounts remain ordinary independent Auth users. The private
link records invitation provenance only; it does not transfer ownership or grant
access to another account's profile or data.

## Fixture-safe database tests

`tests/fixtures/foundation.inc` contains synthetic `example.invalid` identities
and fixed UUIDs. It is included inside each pgTAP transaction, so the CLI test
runner rolls it back. Do not copy hosted data, use live Portal calls, or add
real personal data to fixtures.

`seed.sql` is a separate concept and **does carry users**: it is the durable
LOCAL development seed (the E2E account plus whatever the operator and the
§10.2 visual capture need), running only on `supabase db reset --local`, with
credentials that are public and disposable by design. pgTAP fixtures stay
transactional and stay in `supabase/tests/*` — the two must not be merged.

```sh
npx supabase start
npx supabase db reset --local
npx supabase test db
```

## Dados de demonstração (só local)

`supabase/dev/demo-manaus.sql` põe conteúdo fictício de Manaus no banco local
para desenvolvimento local: 25 membros com famílias,
30 anúncios no Mercado, 15 perguntas de Indicação com respostas, 8 negócios com
catálogo, 6 grupos com publicações, 10 conversas, 4 encontros na Agenda e alguns
avisos. A interface `/app` está em reconstrução. Nada de CPF, documento, OM, posto ou graduação; sem vila/comunidade e
sem foto (mídia exigiria upload no Storage).

Roda à mão, **depois** de `supabase db reset --local` (o banco local com seed):

```sh
npx pnpm@11.18.0 exec supabase start
npx pnpm@11.18.0 exec supabase db reset --local
node scripts/dev/popular-local.mjs
```

O script recusa qualquer alvo que não seja o contêiner local
`supabase_db_bivaque-community` e não aceita URL remota, chave nem `--linked`.
O SQL é uma transação idempotente: rodar duas vezes não duplica nada.

Persona principal: `demo-ana@bivaque.example.invalid` — senha sintética
`bivaque-demo-local`, igual para todas as contas de demonstração. **Nunca** roda
em CI nem em banco hospedado.

## Generated types

Generate client types from the local database with the root command:

```sh
npx pnpm@11.18.0 generate:types
```

The command generates only the `public` schema and restores the nullable
`set_community_image.p_path` argument that the generator cannot express. Never
generate the private trust schema into client-facing types.
