---
name: gate-before-done
description: >
  Run the repository gate and read its real output before claiming any work is
  done, fixed, or passing. Use before saying "pronto", before committing, before
  opening a PR, and whenever a check goes red and you need to classify the
  failure instead of guessing.
---

# gate-before-done

"Verifiquei" é um comando, não uma impressão.

```sh
npx pnpm@11.18.0 gate          # lint, tipos, build, testes e segredos; para no primeiro vermelho
npx pnpm@11.18.0 gate --fast   # lint + typecheck; loop de edição
```

`pnpm` não está no PATH da máquina de dev — sempre `npx pnpm@11.18.0`.

## Regras

1. **`--fast` não autoriza declarar pronto.** Ele não roda teste nenhum.
2. **Leia a saída.** "Deve estar passando" não é evidência; a saída lida é.
3. **Leia as ressalvas do resumo.** Sem `apps/web/.env.local` o gate sai com 0, mas pula o build
   integrado e diz `PULOU build`. Relate isso junto com o resultado.
4. **Uma vez basta.** Se passou e nenhum arquivo mudou, use esse resultado.

## Vermelho: classifique antes de consertar

Antes de atribuir a falha ao seu diff, confirme que ela reproduz num estado limpo.
Duas armadilhas conhecidas deste repo se parecem exatamente com regressão real:

- **`dev-server.pid` / `dev-server.log` velhos** — apague e tente de novo.
- **Docker parado** — comando Supabase exige `supabase start` antes.
- **Dev server ou captura entre o reset sem seed e o `test:db`** — grava linhas e quebra asserts.

Classifique toda falha como: **causada pelo meu diff / pré-existente / armadilha conhecida**.
Consertar o que não está quebrado é o modo de falha mais caro de um agente autônomo.

## O que o gate não cobre

`test:db` e `test:e2e` **não** estão no gate (exigem Docker, banco em estado
específico, browser). Se a tarefa pede prova de banco ou de fluxo, o gate verde é
necessário e insuficiente — veja a skill `runtime-proof`.
