# apps/app — app logado

A SPA React serve `/app`; Capacitor 8 usa o mesmo build.
As regras gerais estão em [AGENTS.md](../../AGENTS.md).

- Siga o [guia visual](../../docs/GUIA-VISUAL.md) para peças, cor, tipografia e acessibilidade.
- `src/pecas/` é a biblioteca ativa; a migração gradual de `components/bivaque/` é autorizada.
- O lançamento usa apenas o tema claro.
- Navegação V1: Início · Comunidade · [Criar] · Mercado · Você; Conversas no topo.
- Preserve histórico, foco, filtros e rolagem ao navegar e fechar sobreposições.
- Estados assíncronos distinguem carregamento, vazio, negação, erro recuperável e dados.
- Não exponha Força ou OM de membros; aplique os contratos de sessão e dados do servidor.
- Consulte [LANCAMENTO.md](../../docs/LANCAMENTO.md) e [BACKLOG.md](../../docs/BACKLOG.md).

Valide com `npx pnpm@11.18.0 gate` e, para fluxos do app,
`npx pnpm@11.18.0 --filter @bivaque/app test:e2e`.
