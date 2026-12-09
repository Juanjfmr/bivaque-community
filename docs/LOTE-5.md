# Lote 5 — contrato de execução

Base: `950ad9e75` (`origin/main`, merge do #377). Referência: `.visual/referencia/v5.5/`.
Paper-Cut Signature V5.5 governa a aparência; o app governa dados, ações e navegação.

## Fase 0 — inventário

Reutilizar `Avatar`, `Carrossel`, `Vazio`, `Segmentos` e `Folha` de `apps/app/src/pecas/`, além
dos tokens existentes. Os primitivos shadcn ficam em `apps/app/components/ui/` (não
`src/components/ui/`). Já há Avatar nas duas bibliotecas: nenhuma instalação necessária.

## Fase 1 — escopos exclusivos

Todos os caminhos abaixo são relativos a `apps/app`. Trabalho isolado por checkout; não executar
build, lint, testes ou Playwright nesta fase. Não alterar peças compartilhadas, casca, entrada,
Início, Guia, `styles.css`, `components/ui`, bibliotecas de dados, dependências ou roteamento.

| Lane | Allowed paths | Critério |
| --- | --- | --- |
| Mercado | `src/mercado/**`, `src/negocios/**`, `src/meu-negocio/**`, `src/telas/{Mercado,Anuncio,Negocio,Dono,MeusAnuncios,AlertasDeImovel}.tsx` | Três visões e folhas; nomes de categoria só na apresentação, ícones Lucide, singular e detalhes legíveis. Preservar filtros, fichas, reivindicação e moderação. |
| Busca | `src/busca/**`, `src/telas/Busca.tsx` | Busca e histórico reais, campo ≥16 px, limpar ≥44×44, categorias e ícones coerentes com Mercado. |
| Conversas | `src/conversas/**`, `src/telas/{Conversas,Conversa}.tsx` | Lista e chat reais; contexto real quando disponível, horário ≥11 px e AA sem opacidade. |
| Você | `src/voce/**`, `src/telas/{Voce,Salvos,Avisos,Bloqueados,Ocultados,ApagarConta,Ajuda,Privacidade,Termos,Conduta,Contato}.tsx` | Iniciais do nome autenticado; perfil, família, salvos e configurações funcionais; não reintroduzir a aba Meus chamados. |

Preservar títulos semânticos de vazios, aplicar contenção real às folhas e respeitar safe-area.
Não inventar dados ou alterar domínio/API para encaixar a referência. Reportar dependências
fora do escopo antes de editar.

## Fase 2 — validação

Um Luna valida o diff, termos proibidos, typecheck, lint, build, teste `base-pwa.test.ts` e
E2E afetados, sequencialmente e com um worker. Capturar e medir rotas e folhas em 375×812,
768×1024 e 1440×900, no tema claro (escuro fora do lançamento desde 14/11).
Sol inspeciona os PNGs e o diff: overflow de documento e folha, alvos ≥44×44, campos ≥16 px,
contraste dos horários e distância entre último item e botão Criar. Usar fixtures sintéticas.
Publicar o PR contra `main` somente com resultados reais e desvios registrados; revisão
independente e CI completo precedem o merge.
