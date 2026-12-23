# Bivaque Community

Comunidade de acesso verificado para militares federais, veteranos, pensionistas e famílias,
organizada por cidade, em todo o Brasil. App em React (`apps/app`) sobre um servidor Next.js
(`apps/web`) e Supabase. A interface de `/app` está em reconstrução.

Não é pacote publicado: não existe `npm install bivaque-community`.

**Estado: pré-lançamento.** O que falta para lançar, e o que é "pronto", está em
[`docs/LANCAMENTO.md`](docs/LANCAMENTO.md).

## Onde está a documentação

Este README é um roteador. Nada de produto vive aqui.

| Pergunta | Documento |
|---|---|
| o que entra no lançamento, o que é pronto, a ordem | [`docs/LANCAMENTO.md`](docs/LANCAMENTO.md) |
| regras para quem trabalha no repositório: comandos, fronteiras, evidência | [`AGENTS.md`](AGENTS.md) |
| o que o produto faz, jornada por jornada | [`docs/produto/`](docs/produto/) |
| decisões caras de desfazer, e o porquê | [`docs/decisoes/`](docs/decisoes/) |
| procedimentos de operação | [`docs/operacao/`](docs/operacao/) |
| decisões antigas e a régua de risco, valendo até a migração | [`docs/decisions/`](docs/decisions/) |
| aparência: telas, componentes e identidade | Design System Bivaque (fonte única da aparência) |
| pendências, até virarem issues | [`docs/BACKLOG.md`](docs/BACKLOG.md) |
| o banco: ambientes, migrations, RLS | [`supabase/README.md`](supabase/README.md) |
| textos que o membro aceita | [`docs/legal/`](docs/legal/) |
| como relatar vulnerabilidade | [`SECURITY.md`](SECURITY.md) |
| o que saiu na limpeza e como recuperar | [`docs/LEGADO.md`](docs/LEGADO.md) |

## Rodar

Node 22 ou superior. **`pnpm` e `corepack` não estão no PATH** — sempre via `npx`.

```sh
npx pnpm@11.18.0 install
npx pnpm@11.18.0 gate          # porta única: lint, typecheck, typecheck:e2e, build, testes e varredura de segredo
npx pnpm@11.18.0 gate --fast   # lint, typecheck e typecheck:e2e, para o loop de edição
npx pnpm@11.18.0 gate --release # exige o mesmo build integrado da publicação
```

O `gate` é o que autoriza dizer que algo está pronto. Nenhum comando isolado substitui ele.

Para o banco é preciso Docker e a stack local de pé:

```sh
npx pnpm@11.18.0 exec supabase start
```

O conjunto completo de comandos, incluindo os do banco, está no
[`AGENTS.md`](AGENTS.md). As armadilhas de ambiente que fazem teste falhar sem relação
com a mudança estão em [`gate-before-done`](.claude/skills/gate-before-done/SKILL.md).

## Licença

Nenhuma licença declarada: todos os direitos reservados. O `package.json` marca
`private: true` só para impedir publicação no npm.
