# PAINEL-001 — prova do Lote 2

Escopo restrito a `supabase/config.toml`, migration nova, `supabase/tests/**`,
`apps/web/lib/admin/operator.ts`, `(admin)/**`, APIs de admin e `tests/**`.
Nenhuma migration aplicada foi alterada. Nenhuma mudança em `/app` ou no job
`/api/admin/document-removals`.

## Fronteiras

- `requireOperatorId`: valida usuário, exige `currentLevel === "aal2"`, depois
  consulta vínculo ativo. Erro, exceção, ausência de nível e aal1 recusam acesso.
- Layout e todas as nove páginas operacionais verificam o resolvedor. As páginas
  recusadas retornam `null` antes de ler dados: o layout sozinho não impediria
  execução paralela nem dados no payload RSC.
- Ações de admissões, denúncias, suspensões, negócios e curadoria do Guia usam a
  mesma guarda, inclusive ações internas das páginas por delegação.
- APIs de sessão: admissions, reports/[id], portal-health e rls-health usam o
  resolvedor de sessão compartilhado (cookie/bearer, conflito recusado) e aal2.
  A escrita de reports mantém a proteção de Origin e cabeçalho do app.
- `private.is_operator()` e a sobrecarga por UUID exigem aal2. A RPC pública
  `is_current_user_operator(uuid)` mantém o grant exclusivo de service_role.
- Exceção deliberada: document-removals é cron, continua exigindo o segredo de
  worker. Teste executa a rota real sem esse segredo e comprova 403 sem operação.
- A pendência de MFA só permite renderizar cadastro/desafio. QR, segredo manual
  e código ficam no estado efêmero do componente, sem logs ou persistência da
  aplicação; requisições de MFA são feitas diretamente ao Supabase Auth.

## Validação

- Dependências conferidas com `npx pnpm@11.18.0 install --frozen-lockfile`.
- `npx pnpm@11.18.0 exec vitest run tests/unit/admin`: 158 testes passaram.
- `node --test tests/browser/operator-mfa.test.mjs`: passou no Edge instalado,
  com `BIVAQUE_TEST_BROWSER_CHANNEL=msedge`. Chromium padrão não estava instalado.
  Testa componente real com transporte sintético: cadastro, QR/chave, desafio,
  seis dígitos com zero inicial, falha genérica, foco, limpeza do código e
  recarga após sucesso. Não substitui um E2E contra GoTrue real.
- `npx pnpm@11.18.0 gate`: verde incluindo build integrado Vite + Next.
  Build usa URL local `http://127.0.0.1:54321` e chave pública placeholder;
  nenhuma credencial real ou arquivo de ambiente foi necessário.
- Novo pgTAP: 15 asserções, UUIDs fixos, e-mails example.invalid e rollback;
  cobre helpers, RLS real de operator_actions, revogação e privilégios.
  Fixtures antigas de operador foram atualizadas para declarar aal2.

## Impedimento local do banco (Windows)

O CLI fixado no projeto falhou antes de executar comandos com:

```text
EPERM: operation not permitted, open
C:\Users\juana\.supabase\telemetry.json.tmp.<timestamp>
```

Afetou `supabase migration new operator_aal2`, `supabase db reset --local --no-seed`,
`test:db` e `db:lint`. Sem servidor de desenvolvimento rodando nessas tentativas;
nenhum comando remoto ou `--linked` foi usado. O nome da migration foi criado
com o relógio UTC da máquina após a falha do gerador. SQL revisado, mas prova de
execução do banco depende do CI ou de ambiente local sem esse EPERM.

## Referências de implementação

- [Supabase TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp).
- Documentação de autenticação do Next instalada: checagem por layout não protege
  execução dos filhos, por isso as guardas permanecem nas páginas e ações.
- [Referência de formulário 2FA](https://21st.dev/@diarmuradi/components/two-factor-1),
  mantendo tokens e componentes do projeto, sem instalar código do catálogo.
- Modern Web Guidance, `forms`: campo único textual com teclado numérico,
  rótulo visível, mensagem anunciada e controles de 48 px; preserva zeros iniciais.
