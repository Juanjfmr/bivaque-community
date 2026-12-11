# apps/app — sessão, dados e nativo

Casca mínima em `/app`; Capacitor 8 usa o mesmo build. A interface será reconstruída sobre o Design System Bivaque.
As regras gerais estão em [AGENTS.md](../../AGENTS.md).

- Sessão e dados passam pelos contratos do servidor (`lib/api`, `lib/dados`); não reimplemente regra de acesso no cliente.
- Não exponha Força ou OM de membros.
- Nativo (`lib/nativo`, `android/`, `ios/`): token e PKCE no cofre do aparelho; links, push e foto seguem o que já existe.
- Estados assíncronos distinguem carregamento, vazio, negação, erro recuperável e dados.
- Consulte [LANCAMENTO.md](../../docs/LANCAMENTO.md) e [BACKLOG.md](../../docs/BACKLOG.md).

Valide com `npx pnpm@11.18.0 gate` e, para fluxos do app,
`npx pnpm@11.18.0 --filter @bivaque/app test:e2e`.
