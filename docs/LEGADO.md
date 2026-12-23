# Legado removido

Tudo o que saiu na limpeza de dezembro de 2026 (branch `limpeza/legado`). O último commit em que cada item existia é `adb8939` (commit datado de 09/12/2026; a data em que a main apontava para ele não foi confirmada).

Para recuperar um arquivo: `git show adb8939:<caminho>`. Uma pasta inteira: `git checkout adb8939 -- <pasta>`.

A aparência nova vem só do Design System Bivaque.

| Caminho | Arquivos | Último commit | Motivo |
|---|---|---|---|
| `.claude/agents/implementer.md` | 1 | `adb8939` | depende de contrato e de allowed_paths/forbidden como fronteira dura (implementer.md:7, :22-23, :30, :38 baseline/retry_budget); chama a ski… |
| `.claude/skills/execute-task/` | 1 | `adb8939` | unico chamador e .claude/agents/implementer.md:18 (sai na mesma mudanca); texto generico sem uso proprio |
| `.claude/skills/plan-execution/` | 1 | `adb8939` | executa fases de docs/LANCAMENTO.md em lotes: :37-39 'loop visual unico' e serial no banco; :43-45 criterios com captura 375/768/1440 e 'rev… |
| `.github/workflows/bivaque-app-visual-smoke.yml` | 1 | `adb8939` | PROMPT Frente A: workflow da captura visual. |
| `ANIMATION.md` | 1 | `adb8939` | Guia de animação do legado visual (ANIMATION.md:1 "# ANIMATION.md — regra animation"); citado só por ADR-20261122-entrada-enxuta.md:37 (DÚVI… |
| `apps/app/components.json` | 1 | `adb8939` | configuração do shadcn; só serve a apps/app/components/ui (removido); sem importador em apps/app; citado fora: .github/workflows/bivaque-app… |
| `apps/app/components/` | 52 | `adb8939` | Camada visual antiga (vários motivos; ver o plano de limpeza). |
| `apps/app/lib/icones.ts` | 1 | `adb8939` | inventário de 100 ícones da interface antiga (apresentação); importado por componentes, telas e pecas removidos e por apps/app/src/guia/comu… |
| `apps/app/lib/movimento.ts` | 1 | `adb8939` | constantes de movimento e duração (apresentação); importado só por apps/app/components/bivaque, apps/app/src/casca e sobreposicao, que saem;… |
| `apps/app/lib/navegacao/abas.ts` | 1 | `adb8939` | histórico, foco e rolagem do roteador antigo, com DOM: camada de apresentação pelo critério do PROMPT. rotas.ts fica. |
| `apps/app/lib/navegacao/dom.ts` | 1 | `adb8939` | histórico, foco e rolagem do roteador antigo, com DOM: camada de apresentação pelo critério do PROMPT. rotas.ts fica. |
| `apps/app/lib/navegacao/foco.ts` | 1 | `adb8939` | histórico, foco e rolagem do roteador antigo, com DOM: camada de apresentação pelo critério do PROMPT. rotas.ts fica. |
| `apps/app/lib/navegacao/listas.ts` | 1 | `adb8939` | histórico, foco e rolagem do roteador antigo, com DOM: camada de apresentação pelo critério do PROMPT. rotas.ts fica. |
| `apps/app/lib/navegacao/origem.ts` | 1 | `adb8939` | histórico, foco e rolagem do roteador antigo, com DOM: camada de apresentação pelo critério do PROMPT. rotas.ts fica. |
| `apps/app/lib/navegacao/react.tsx` | 1 | `adb8939` | histórico, foco e rolagem do roteador antigo, com DOM: camada de apresentação pelo critério do PROMPT. rotas.ts fica. |
| `apps/app/lib/navegacao/restauracao.ts` | 1 | `adb8939` | histórico, foco e rolagem do roteador antigo, com DOM: camada de apresentação pelo critério do PROMPT. rotas.ts fica. |
| `apps/app/lib/navegacao/transicoes.ts` | 1 | `adb8939` | histórico, foco e rolagem do roteador antigo, com DOM: camada de apresentação pelo critério do PROMPT. rotas.ts fica. |
| `apps/app/lib/utils.ts` | 1 | `adb8939` | cn() = clsx + tailwind-merge, helper de classes do shadcn; 44 importadores, todos em apps/app/components/ui, apps/app/components/bivaque e a… |
| `apps/app/playwright.config.ts` | 1 | `adb8939` | configuração só do E2E de telas, que sai; scripts/agents/merge-seguro.mjs:73 lista este arquivo; sem importador em apps/app; citado fora: .g… |
| `apps/app/public/editorial/` | 24 | `adb8939` | só usado por src/editorial/acervo.ts e pelo teste dele, que saem. |
| `apps/app/public/fonts/` | 5 | `adb8939` | fonte web legada (Plus Jakarta, Noto, IBM Plex, Material Symbols) citada em apps/app/src/styles.css e scripts/app/capturar.mjs, que saem (5 … |
| `apps/app/public/ilustracoes/` | 19 | `adb8939` | ilustração legada, listada no prompt para remoção; consumidores em apps/app/src/pecas/pecas.tsx:224-226 e apps/app/src/telas/Conversas.tsx:1… |
| `apps/app/src/avisos/` | 2 | `adb8939` | Camada visual antiga (vários motivos; ver o plano de limpeza). |
| `apps/app/src/casca/` | 13 | `adb8939` | Camada visual antiga (vários motivos; ver o plano de limpeza). |
| `apps/app/src/contexto/` | 2 | `adb8939` | providers React da casca antiga; casca.tsx depende de src/modo-de-prova.ts, que sai. A lógica de dados fica em lib/. |
| `apps/app/src/conversas/CabecaDoItem.tsx` | 1 | `adb8939` | componente visual (JSX) da conversa; importado por apps/app/src/telas/Conversa.tsx:32 |
| `apps/app/src/criar/Desapego.tsx` | 1 | `adb8939` | tela de criação (JSX); importado por apps/app/src/casca/MenuCriar.tsx:11; teste: apps/app/tests/rascunho-da-cidade.test.ts; citado fora de a… |
| `apps/app/src/criar/Perguntar.tsx` | 1 | `adb8939` | tela de criação (JSX); importado por apps/app/src/telas/Comunidade.tsx:30; teste: apps/app/tests/rascunho-da-cidade.test.ts; citado fora de … |
| `apps/app/src/editorial/` | 1 | `adb8939` | mapeia categorias para capas visuais (ArteEditorial); pasta editorial é visual no prompt; importado por apps/app/src/negocios/Negocios.tsx:1… |
| `apps/app/src/entrada/AceiteDeConviteDePrestador.tsx` | 1 | `adb8939` | tela de entrada (JSX) importada pelo roteador antigo; a lógica de sessão continua em servidor.ts, estado.ts e fluxo.ts; importado por apps/a… |
| `apps/app/src/entrada/TelaDeEntrada.tsx` | 1 | `adb8939` | tela de entrada (JSX) importada pelo roteador antigo; a lógica de sessão continua em servidor.ts, estado.ts e fluxo.ts; importado por apps/a… |
| `apps/app/src/entrada/cidade-canonica.tsx` | 1 | `adb8939` | tela de entrada (JSX) importada pelo roteador antigo; a lógica de sessão continua em servidor.ts, estado.ts e fluxo.ts; importado por apps/a… |
| `apps/app/src/entrada/contexto.tsx` | 1 | `adb8939` | provider React da entrada antiga. |
| `apps/app/src/entrada/estrutura/entrada-dados.ts` | 1 | `adb8939` | importa src/pecas, que sai; texto de prévia da entrada antiga. |
| `apps/app/src/entrada/estrutura/etapas-conta.tsx` | 1 | `adb8939` | tela de entrada (JSX) importada pelo roteador antigo; a lógica de sessão continua em servidor.ts, estado.ts e fluxo.ts; importado por apps/a… |
| `apps/app/src/entrada/estrutura/moldura.tsx` | 1 | `adb8939` | tela de entrada (JSX) importada pelo roteador antigo; a lógica de sessão continua em servidor.ts, estado.ts e fluxo.ts; importado por apps/a… |
| `apps/app/src/entrada/estrutura/previa-f01.css` | 1 | `adb8939` | CSS da prévia F01 (interface antiga); importado por apps/app/src/entrada/TelaDeEntrada.tsx |
| `apps/app/src/entrada/estrutura/telas.ts` | 1 | `adb8939` | mapa de etapas para componentes React da tela antiga (importa etapas-enxutas.tsx); importado por apps/app/src/entrada/TelaDeEntrada.tsx:14; … |
| `apps/app/src/entrada/etapas-enxutas.tsx` | 1 | `adb8939` | tela de entrada (JSX) importada pelo roteador antigo; a lógica de sessão continua em servidor.ts, estado.ts e fluxo.ts; importado por apps/a… |
| `apps/app/src/eventos/EstadosDeAcesso.tsx` | 1 | `adb8939` | tela ou formulário visual (JSX) de eventos; importado por apps/app/src/grupos/EstadoDaLeitura.tsx:3, apps/app/src/guia/Verbete.tsx:20, apps/… |
| `apps/app/src/eventos/FormularioDeEncontro.tsx` | 1 | `adb8939` | tela ou formulário visual (JSX) de eventos; importado por apps/app/src/casca/MenuCriar.tsx:12, apps/app/src/telas/Agenda.tsx:15, apps/app/sr… |
| `apps/app/src/grupos/AcoesDaPublicacao.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/telas/Grupo.tsx:27, apps/app/src/telas/Publicacao.tsx:23 |
| `apps/app/src/grupos/AdministrarGrupo.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/roteador.tsx:15 |
| `apps/app/src/grupos/ConviteEAvisos.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/telas/Grupo.tsx:28 |
| `apps/app/src/grupos/CriarGrupo.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/grupos/Diretorio.tsx:8 |
| `apps/app/src/grupos/Diretorio.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/telas/Comunidade.tsx:34; citado fora de apps/app: tests/scope/grupos-p… |
| `apps/app/src/grupos/Escrever.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/telas/Grupo.tsx:29 |
| `apps/app/src/grupos/EstadoDaLeitura.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/grupos/Diretorio.tsx:9, apps/app/src/telas/Grupo.tsx:30, apps/app/src/… |
| `apps/app/src/grupos/Participacao.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/telas/Grupo.tsx:37 |
| `apps/app/src/grupos/Pedidos.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de grupos; importado por apps/app/src/grupos/AdministrarGrupo.tsx:23 |
| `apps/app/src/grupos/grupo-coluna.css` | 1 | `adb8939` | CSS da coluna de grupo (interface antiga); importado por apps/app/src/grupos/AdministrarGrupo.tsx, apps/app/src/telas/Grupo.tsx |
| `apps/app/src/guia/EstruturaDoGuia.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) do Guia; importado por apps/app/src/telas/Guia.tsx:37 |
| `apps/app/src/guia/SugerirLugar.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) do Guia; importado por apps/app/src/telas/Guia.tsx:39 |
| `apps/app/src/guia/Verbete.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) do Guia; importado por apps/app/src/telas/VerbeteDoGuia.tsx:8; citado fora de apps/app: tests/scope/app-port… |
| `apps/app/src/guia/comum.ts` | 1 | `adb8939` | dependem de lib/icones.ts, que sai. |
| `apps/app/src/guia/secoes.ts` | 1 | `adb8939` | dependem de lib/icones.ts, que sai. |
| `apps/app/src/inicio/CartaoDaPublicacao.tsx` | 1 | `adb8939` | componente visual (JSX) do Início; importado por apps/app/src/telas/Inicio.tsx:42 |
| `apps/app/src/inicio/CartaoDeChegada.tsx` | 1 | `adb8939` | componente visual (JSX) do Início; importado por apps/app/src/telas/Inicio.tsx:43 |
| `apps/app/src/inicio/ComeceNoBivaque.tsx` | 1 | `adb8939` | componente visual (JSX) do Início; importado por apps/app/src/telas/Inicio.tsx:44 |
| `apps/app/src/inicio/FolhaDeFoto.tsx` | 1 | `adb8939` | componente visual (JSX) do Início; importado por apps/app/src/inicio/ComeceNoBivaque.tsx:13 |
| `apps/app/src/mercado/FormularioMudanca.tsx` | 1 | `adb8939` | componente visual (JSX) do Mercado; importado por apps/app/src/telas/Mercado.tsx:45 |
| `apps/app/src/mercado/gerenciar.tsx` | 1 | `adb8939` | componente visual (JSX) do Mercado; importado por apps/app/src/telas/MeusAnuncios.tsx:24 |
| `apps/app/src/meu-negocio/` | 3 | `adb8939` | tela de Meu negócio (JSX) (3 arquivos); exemplos de uso: apps/app/src/meu-negocio/MeuNegocio.tsx:48, apps/app/src/roteador.tsx:16, apps/app/… |
| `apps/app/src/modo-de-prova.ts` | 1 | `adb8939` | modo de prova visual (prompt); importado por apps/app/src/casca, apps/app/src/contexto/casca.tsx e apps/app/src/roteador.tsx; importado por … |
| `apps/app/src/negocios/FalhaDaLeitura.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de negócios; importado por apps/app/src/entrada/AceiteDeConviteDePrestador.tsx:10, apps/app/src/meu-negocio/… |
| `apps/app/src/negocios/FormularioDePedido.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de negócios; importado por apps/app/src/negocios/PedidoNovo.tsx:10 |
| `apps/app/src/negocios/Negocios.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de negócios; importado por apps/app/src/roteador.tsx:143, apps/app/src/telas/Mercado.tsx:49; teste: apps/app… |
| `apps/app/src/negocios/NotasDaVizinhanca.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de negócios; importado por apps/app/src/telas/Negocio.tsx:27 |
| `apps/app/src/negocios/PedidoNovo.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de negócios; importado por apps/app/src/roteador.tsx:18; citado fora de apps/app: tests/scope/f07-porta-de-d… |
| `apps/app/src/negocios/RelatarNegocio.tsx` | 1 | `adb8939` | tela ou componente visual (JSX) de negócios; importado por apps/app/src/telas/Negocio.tsx:28 |
| `apps/app/src/negocios/filtros.css` | 1 | `adb8939` | CSS da tela de negócios; importado por apps/app/src/negocios/Negocios.tsx |
| `apps/app/src/pecas/` | 9 | `adb8939` | biblioteca de peças visual (JSX/CSS) que o AGENTS trata como ativa; sai pelo critério de galeria de peças e de componentes visuais (9 arquiv… |
| `apps/app/src/styles.css` | 1 | `adb8939` | CSS legado (4.001 linhas) com tokens duplicados e @import de tailwind e tw-animate-css; importado por apps/app/src/main.tsx; citado fora de … |
| `apps/app/src/telas/Agenda.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:128; citado fora de a… |
| `apps/app/src/telas/Ajuda.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:19 |
| `apps/app/src/telas/AlertasDeImovel.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:20 |
| `apps/app/src/telas/Anuncio.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:21; citado fora de ap… |
| `apps/app/src/telas/ApagarConta.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:22; citado fora de ap… |
| `apps/app/src/telas/Avisos.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:23 |
| `apps/app/src/telas/Bloqueados.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:24; citado fora de ap… |
| `apps/app/src/telas/Busca.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:25 |
| `apps/app/src/telas/Chamados.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:26 |
| `apps/app/src/telas/CidadeConsulta.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:27 |
| `apps/app/src/telas/Comunidade.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:28; citado fora de ap… |
| `apps/app/src/telas/Conduta.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:29 |
| `apps/app/src/telas/Contato.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:30 |
| `apps/app/src/telas/Conversa.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:31; citado fora de ap… |
| `apps/app/src/telas/Conversas.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:32, apps/app/src/tela… |
| `apps/app/src/telas/Dono.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:119 |
| `apps/app/src/telas/Evento.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:33; citado fora de ap… |
| `apps/app/src/telas/Grupo.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:15; citado fora de ap… |
| `apps/app/src/telas/Guia.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:35; citado fora de ap… |
| `apps/app/src/telas/Inicio.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:36; citado fora de ap… |
| `apps/app/src/telas/Mercado.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:136; citado fora de a… |
| `apps/app/src/telas/MeusAnuncios.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:37; citado fora de ap… |
| `apps/app/src/telas/Minhas.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:38; citado fora de ap… |
| `apps/app/src/telas/Negocio.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:16; citado fora de ap… |
| `apps/app/src/telas/Ocultados.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:40; citado fora de ap… |
| `apps/app/src/telas/Pedido.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:41; citado fora de ap… |
| `apps/app/src/telas/Pedidos.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:42; citado fora de ap… |
| `apps/app/src/telas/PerfilDeMembro.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:43 |
| `apps/app/src/telas/Pergunta.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:44; citado fora de ap… |
| `apps/app/src/telas/Privacidade.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:45 |
| `apps/app/src/telas/Publicacao.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:46; citado fora de ap… |
| `apps/app/src/telas/Salvos.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:147; teste: apps/app/… |
| `apps/app/src/telas/TelaDeProva.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:154 |
| `apps/app/src/telas/TelaIndisponivel.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/grupos/EstadoDaLeitura.tsx:4, apps… |
| `apps/app/src/telas/Termos.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:48 |
| `apps/app/src/telas/VerbeteDoGuia.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:49 |
| `apps/app/src/telas/Voce.tsx` | 1 | `adb8939` | tela visual (JSX) importada só por apps/app/src/roteador.tsx, que é reescrito; importado por apps/app/src/roteador.tsx:50; teste: apps/app/t… |
| `apps/app/src/titulos.ts` | 1 | `adb8939` | títulos de tela (apresentação); importado só por apps/app/src/casca/Casca.tsx e TelaDeProva.tsx; importado por apps/app/src/casca/Casca.tsx:… |
| `apps/app/src/voce/` | 5 | `adb8939` | componente visual (JSX) da seção Você (5 arquivos); exemplos de uso: apps/app/src/telas/Voce.tsx:34, apps/app/src/telas/Voce.tsx:35, apps/ap… |
| `apps/app/tests/ajuda.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/base-pwa.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/base-shadcn.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/brasa-so-no-criar.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/casca-progresso.test.ts` | 1 | `adb8939` | testa o provider da casca, que sai. |
| `apps/app/tests/e2e/abas.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/acessibilidade-jornadas.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/acessibilidade.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/andaime-de-prova.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/andaime.publicado.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/anuncio-contato.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/apoio.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/avisos.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/base-pwa.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/base-visual.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/bugcid-001-entrada-grupos.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/busca-resultado-ficha.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/busca-termo-url.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/casca-titulo-alinhado.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/casca-visual.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/casca.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/cegas/` | 2 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/cidade-consulta-painel.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/componentes.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/conversa-item-e-denuncia.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/conversas-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/conversas-grupos-mobile.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/conversas-grupos-visual.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/conversas-leitura.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/conversas-paginacao.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/criar-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/endurece-a.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/f03-criar.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/f04-grupo-pergunta.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/f04-grupos.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/f07-lista-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/f07-lista-negocios.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/f07-meu-negocio.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/f07-negocios.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/f09-f10-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/filtros.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/fontes.spec.ts` | 1 | `adb8939` | E2E de fontes legadas (linha 82) |
| `apps/app/tests/e2e/grupos-administracao.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/grupos-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/grupos-publicar.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/guia-estrutura.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/guia-filtros-url.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/icones.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/inicio-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/inicio-busca-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/inicio-busca-primeira-entrada.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/jornadas-reais.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/link-direto.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/materializacao-entrada.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/menu-criar-fluxos.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/mercado-cep.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/mercado-filtros.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/mercado-gestao.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/mercado-salvos.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/mobile-first.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/movimento.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/mutacoes-concorrentes.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/nav-001.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/nav-002-mercado.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/paginacao-concorrente.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/paginacao.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/pergunta-ciclo.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/perguntas-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/pr116-historico.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/preferencias-avisos-salvamento.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/recibo-exclusao.publicado.spec.ts` | 1 | `adb8939` | E2E de telas que saem. BLOCK-AFFILIATION segue coberto no banco (supabase/tests/profile-affiliations.sql); a nova interface recria a checage… |
| `apps/app/tests/e2e/resumo-cidade.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/rolagem-foco.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/rotas.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/run-140-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/run-140-formularios-destinos.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/salvar-glyph.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/salvos.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/sessao-inicio-busca.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/sobreposicoes.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/tema.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/troca-005-ajuda.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/troca-005-convite.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/troca-005-meu-negocio.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/v1-002-lentes-chegada.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/v1-003-ficha-rica.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/v1-005-mudanca-e-relatos.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/visual-capture.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/voce-ajuda.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/voce-cep-sem-coordenada.spec.ts` | 1 | `adb8939` | E2E ou captura visual de telas (prompt: E2E/visuais das telas) |
| `apps/app/tests/e2e/voce-cidade.spec.ts` | 1 | `adb8939` | E2E de telas que saem. BLOCK-AFFILIATION segue coberto no banco (supabase/tests/profile-affiliations.sql); a nova interface recria a checage… |
| `apps/app/tests/e2e/voce.spec.ts` | 1 | `adb8939` | E2E de telas que saem. BLOCK-AFFILIATION segue coberto no banco (supabase/tests/profile-affiliations.sql); a nova interface recria a checage… |
| `apps/app/tests/editorial-acervo.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/src/editorial/acervo.ts |
| `apps/app/tests/entrada-codigo-componente.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/src/entrada/servidor.ts,… |
| `apps/app/tests/entrada-reparos.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/entrada-reteste.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/estado-vazio-nivel.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/components/bivaque/estad… |
| `apps/app/tests/folha.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/src/pecas/gesto-da-folha… |
| `apps/app/tests/guia-secoes.test.ts` | 1 | `adb8939` | dependem de lib/icones.ts, que sai. |
| `apps/app/tests/icones.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/lib/icones.ts |
| `apps/app/tests/inicio-progresso.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/src/inicio/progresso.ts |
| `apps/app/tests/mercado-enderecos.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/movimento.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/lib/movimento.ts |
| `apps/app/tests/navegacao/abas.test.ts` | 1 | `adb8939` | testes da navegação antiga, que sai. |
| `apps/app/tests/navegacao/avisos-destinos.test.ts` | 1 | `adb8939` | testes da navegação antiga, que sai. |
| `apps/app/tests/navegacao/listas.test.ts` | 1 | `adb8939` | testes da navegação antiga, que sai. |
| `apps/app/tests/navegacao/restauracao.test.ts` | 1 | `adb8939` | testes da navegação antiga, que sai. |
| `apps/app/tests/navegacao/rotas.test.ts` | 1 | `adb8939` | testes da navegação antiga, que sai. |
| `apps/app/tests/navegacao/transicoes.test.ts` | 1 | `adb8939` | testes da navegação antiga, que sai. |
| `apps/app/tests/negocios-paginacao.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/lib/dados/negocios.ts, a… |
| `apps/app/tests/origem-roteador.test.ts` | 1 | `adb8939` | segue lib/navegacao (roteador antigo). |
| `apps/app/tests/pecas.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/lib/texto.ts, apps/app/s… |
| `apps/app/tests/preferencias-canais.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/lib/dados/avisos.ts, app… |
| `apps/app/tests/rascunho-da-cidade.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/src/criar/Desapego.tsx, … |
| `apps/app/tests/rolagem-da-raiz.test.ts` | 1 | `adb8939` | segue lib/navegacao (roteador antigo). |
| `apps/app/tests/salvos-remover.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/lib/acao-otimista.ts, ap… |
| `apps/app/tests/sobreposicao-generica.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/teclado.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/src/casca/teclado.ts |
| `apps/app/tests/troca-005-ajuda.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/troca-005-convite.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/troca-005-meu-negocio.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); não importa módulo de apps/app (lê arqui… |
| `apps/app/tests/voce-contadores.test.ts` | 1 | `adb8939` | teste de tela ou componente visual removido, ou que lê código de tela (readFileSync/import de JSX); testa: apps/app/lib/dados/voce.ts, apps/… |
| `apps/web/app/(preauth)/conta-apagada/conta-apagada.css` | 1 | `adb8939` | apps/web/app/(preauth)/conta-apagada/page.tsx:5 |
| `apps/web/app/(preauth)/login/components/entry-auth.css` | 1 | `adb8939` | apps/web/app/(preauth)/consent/consent-form.tsx:12 |
| `apps/web/app/(preauth)/privacidade/legal.css` | 1 | `adb8939` | apps/web/app/(preauth)/privacidade/page.tsx:6 |
| `apps/web/app/(public)/ajuda/ajuda.css` | 1 | `adb8939` | CSS antigo da Ajuda; a página fica em HTML semântico. |
| `apps/web/app/auth/confirmar-email/confirmar-email.module.css` | 1 | `adb8939` | apps/web/app/auth/confirmar-email/confirmar-email-client.tsx:18 |
| `apps/web/app/brand-tokens.css` | 1 | `adb8939` | apps/web/app/components/entry/entry-shell.tsx:6 |
| `apps/web/app/components/entry/entry.css` | 1 | `adb8939` | apps/web/app/components/entry/entry-shell.tsx:7 |
| `apps/web/app/components/material/` | 8 | `adb8939` | importado por apps/web/app/(preauth)/consent/consent-form.tsx:8, apps/web/app/(preauth)/login/components/entry-consent.tsx:4; @material/web … |
| `apps/web/app/fonts/` | 9 | `adb8939` | fontes da identidade antiga (Public Sans, Noto, Material Symbols); o Design System usa Archivo e ícones em SVG. |
| `apps/web/app/landing/` | 4 | `adb8939` | apps/web/app/page.tsx:4 importa LandingPage de ./landing/landing; cobertura em tests/e2e/landing-v8.spec.ts |
| `apps/web/app/ui-theme.css` | 1 | `adb8939` | apps/web/app/globals.css:6 |
| `apps/web/public/landing/` | 9 | `adb8939` | apps/web/next.config.ts:125-127 e apps/web/lib/security/route-surface.ts:16 citam estes assets da landing |
| `apps/web/types/` | 1 | `adb8939` | lido por tests/unit/ui/entry-material-adapters.test.ts:37; importado por components/material/*.tsx |
| `docs/CONTRATO-VISUAL-UI.md` | 1 | `adb8939` | Bloco de prompt de lote de UI (docs/CONTRATO-VISUAL-UI.md:3); usa scripts/captura-beta.mjs e .visual/, ambos removidos. |
| `docs/GUIA-VISUAL.md` | 1 | `adb8939` | Guia visual que substitui as regras dos ADRs superseded (docs/GUIA-VISUAL.md:7); é o assunto da frente visual. |
| `docs/LOTE-5.md` | 1 | `adb8939` | Registro do lote 5 de interface (docs/LOTE-5.md:3 "Base: 950ad9e75 ... Referência: .visual/referencia/v5.5/"): processo de lote de UI. |
| `docs/decisions/ADR-20260907-login-com-senha.md` | 1 | `adb8939` | substituído pelo ADR-20261101 (linha 142), mas segue "approved"; mantê-lo induz agentes ao erro. |
| `docs/decisions/superseded/` | 6 | `adb8939` | Camada visual antiga (vários motivos; ver o plano de limpeza). |
| `packages/tokens/src/` | 3 | `adb8939` | packages/tokens/package.json |
| `packages/tokens/tsconfig.json` | 1 | `adb8939` | packages/tokens/package.json |
| `scripts/agents/prova-fila.mjs` | 1 | `adb8939` | serializa banco local e porta 3000 entre frentes paralelas (prova-fila.mjs:1-19); chamadores: .opencode/opencode.json:11-12, scripts/agents/… |
| `scripts/agents/prova-sequencia.mjs` | 1 | `adb8939` | so roda dentro da fila (prova-sequencia.mjs:11-12; docs/agents/LICOES.md no commit `adb8939`); existe para ordenar reset e pgTAP entre frentes paralelas… |
| `scripts/app/` | 4 | `adb8939` | tests/scope/app-instrumentos.test.mjs:9 |
| `scripts/captura-beta.mjs` | 1 | `adb8939` | docs/CONTRATO-VISUAL-UI.md:8 |
| `scripts/check-react-singleton.cjs` | 1 | `adb8939` | knip: arquivo sem uso. rg por 'check-react-singleton' em todo o repositório (package.json, .github, docs, scripts): zero referências |
| `scripts/ci/conferir-dispatch.mjs` | 1 | `adb8939` | só existem para o disparo do workflow visual, que sai. |
| `scripts/ci/dispatch.md` | 1 | `adb8939` | só existem para o disparo do workflow visual, que sai. |
| `scripts/ci/visual-enxuto.mjs` | 1 | `adb8939` | .github/workflows/bivaque-app-visual-smoke.yml:33 |
| `scripts/ci/visual-tempos.json` | 1 | `adb8939` | .github/workflows/bivaque-app-visual-smoke.yml:33 |
| `scripts/load/` | 5 | `adb8939` | Camada visual antiga (vários motivos; ver o plano de limpeza). |
| `scripts/tokens/` | 1 | `adb8939` | sem os valores antigos o gerador fica sem fonte; os tokens novos entram no primeiro lote. |
| `tests/PAINEL-001.md` | 1 | `adb8939` | prova histórica de lote (processo de interface). |
| `tests/e2e/audience-selector.spec.ts` | 1 | `adb8939` | tests/e2e/audience-selector.spec.ts:55 |
| `tests/e2e/cega-capturas-roteiro.ts` | 1 | `adb8939` | tests/e2e/cega-capturas-roteiro.ts:65 |
| `tests/e2e/cega-capturas.spec.ts` | 1 | `adb8939` | tests/e2e/cega-capturas.spec.ts |
| `tests/e2e/cidade-consulta-real.spec.ts` | 1 | `adb8939` | tests/e2e/cidade-consulta-real.spec.ts:101 |
| `tests/e2e/comece-cartao-real.spec.ts` | 1 | `adb8939` | tests/e2e/comece-cartao-real.spec.ts:17 |
| `tests/e2e/comece-rotas-reais.spec.ts` | 1 | `adb8939` | tests/e2e/comece-rotas-reais.spec.ts:81 |
| `tests/e2e/empty-locality.spec.ts` | 1 | `adb8939` | tests/e2e/empty-locality.spec.ts:136 |
| `tests/e2e/event-invites.spec.ts` | 1 | `adb8939` | tests/e2e/event-invites.spec.ts:4 |
| `tests/e2e/event-rsvp.spec.ts` | 1 | `adb8939` | tests/e2e/event-rsvp.spec.ts:78 |
| `tests/e2e/f01-entrada-real.spec.ts` | 1 | `adb8939` | E2E que dirige a tela de entrada que sai; a nova interface recria. |
| `tests/e2e/f02-inicio-real.spec.ts` | 1 | `adb8939` | tests/e2e/f02-inicio-real.spec.ts:7 |
| `tests/e2e/f03-criar-real.spec.ts` | 1 | `adb8939` | tests/e2e/f03-criar-real.spec.ts:67 |
| `tests/e2e/f03-evento-grupo-real.spec.ts` | 1 | `adb8939` | tests/e2e/f03-evento-grupo-real.spec.ts:23 |
| `tests/e2e/f04-grupos-real.spec.ts` | 1 | `adb8939` | tests/e2e/f04-grupos-real.spec.ts:185 |
| `tests/e2e/f04-perguntas-real.spec.ts` | 1 | `adb8939` | tests/e2e/f04-perguntas-real.spec.ts:99 |
| `tests/e2e/f05-eventos-real.spec.ts` | 1 | `adb8939` | tests/e2e/f05-eventos-real.spec.ts:174 |
| `tests/e2e/f06-mercado-real.spec.ts` | 1 | `adb8939` | tests/e2e/f06-mercado-real.spec.ts:94 |
| `tests/e2e/f07-negocios-real.spec.ts` | 1 | `adb8939` | tests/e2e/f07-negocios-real.spec.ts:178 |
| `tests/e2e/f08-guia-real.spec.ts` | 1 | `adb8939` | tests/e2e/f08-guia-real.spec.ts:81 |
| `tests/e2e/f09-avisos-real.spec.ts` | 1 | `adb8939` | tests/e2e/f09-avisos-real.spec.ts:57 |
| `tests/e2e/f09-conversas-real.spec.ts` | 1 | `adb8939` | tests/e2e/f09-conversas-real.spec.ts:35 |
| `tests/e2e/f09-rpc-real.spec.ts` | 1 | `adb8939` | tests/e2e/f09-rpc-real.spec.ts:33 |
| `tests/e2e/f10-voce-localizacao.spec.ts` | 1 | `adb8939` | tests/e2e/f10-voce-localizacao.spec.ts:59 |
| `tests/e2e/f10-voce-paridade-real.spec.ts` | 1 | `adb8939` | tests/e2e/f10-voce-paridade-real.spec.ts:82 |
| `tests/e2e/f10-voce-real.spec.ts` | 1 | `adb8939` | tests/e2e/f10-voce-real.spec.ts:58 |
| `tests/e2e/global-search-flow.spec.ts` | 1 | `adb8939` | tests/e2e/global-search-flow.spec.ts:51 |
| `tests/e2e/group-event-detail-denials.spec.ts` | 1 | `adb8939` | tests/e2e/group-event-detail-denials.spec.ts:132 |
| `tests/e2e/helpers/composer.ts` | 1 | `adb8939` | usado por tests/e2e/audience-selector.spec.ts, também removido. |
| `tests/e2e/helpers/pedidos.ts` | 1 | `adb8939` | importado só por tests/e2e/journey-pedir-servico.spec.ts:3, f09-rpc-real.spec.ts:3, f07-negocios-real.spec.ts:11 (todos REMOVER) |
| `tests/e2e/helpers/recon032-fixtures.ts` | 1 | `adb8939` | importado só por tests/e2e/recon-032-messages.spec.ts (todos REMOVER) |
| `tests/e2e/helpers/recon032.ts` | 1 | `adb8939` | importado só por tests/e2e/recon-032-messages.spec.ts (todos REMOVER) |
| `tests/e2e/imoveis-alertas-real.spec.ts` | 1 | `adb8939` | tests/e2e/imoveis-alertas-real.spec.ts:69 |
| `tests/e2e/indicacoes-memoria.spec.ts` | 1 | `adb8939` | tests/e2e/indicacoes-memoria.spec.ts:8 |
| `tests/e2e/journey-pedir-servico.spec.ts` | 1 | `adb8939` | tests/e2e/journey-pedir-servico.spec.ts:31 |
| `tests/e2e/landing-sem-js.spec.ts` | 1 | `adb8939` | tests/e2e/landing-sem-js.spec.ts:3 |
| `tests/e2e/landing-v8.spec.ts` | 1 | `adb8939` | tests/e2e/landing-v8.spec.ts:4 |
| `tests/e2e/link-crawl.spec.ts` | 1 | `adb8939` | tests/e2e/link-crawl.spec.ts:64 |
| `tests/e2e/locale-copy-diacritics.spec.ts` | 1 | `adb8939` | tests/e2e/locale-copy-diacritics.spec.ts:116 |
| `tests/e2e/locality-tabs-keyboard.spec.ts` | 1 | `adb8939` | tests/e2e/locality-tabs-keyboard.spec.ts:116 |
| `tests/e2e/member-profile-denials.spec.ts` | 1 | `adb8939` | tests/e2e/member-profile-denials.spec.ts:4 |
| `tests/e2e/nav-container-invariant.spec.ts` | 1 | `adb8939` | tests/e2e/nav-container-invariant.spec.ts:9 |
| `tests/e2e/provider-vitrine.spec.ts` | 1 | `adb8939` | tests/e2e/provider-vitrine.spec.ts:10 |
| `tests/e2e/question-first-order.spec.ts` | 1 | `adb8939` | tests/e2e/question-first-order.spec.ts:53 |
| `tests/e2e/recommendation-reply-notify.spec.ts` | 1 | `adb8939` | tests/e2e/recommendation-reply-notify.spec.ts:10 |
| `tests/e2e/recon-032-messages.spec.ts` | 1 | `adb8939` | tests/e2e/recon-032-messages.spec.ts:5 |
| `tests/e2e/recon-032.playwright.config.ts` | 1 | `adb8939` | tests/e2e/recon-032.playwright.config.ts |
| `tests/e2e/reports-member-flow.spec.ts` | 1 | `adb8939` | tests/e2e/reports-member-flow.spec.ts:24 |
| `tests/e2e/resumo-cidade-real.spec.ts` | 1 | `adb8939` | tests/e2e/resumo-cidade-real.spec.ts:16 |
| `tests/e2e/synthetic-people-interaction.spec.ts` | 1 | `adb8939` | tests/e2e/synthetic-people-interaction.spec.ts:279 |
| `tests/e2e/transfer-switch.spec.ts` | 1 | `adb8939` | tests/e2e/transfer-switch.spec.ts:136 |
| `tests/e2e/two-localities.spec.ts` | 1 | `adb8939` | tests/e2e/two-localities.spec.ts |
| `tests/e2e/user-group-interests.spec.ts` | 1 | `adb8939` | tests/e2e/user-group-interests.spec.ts:5 |
| `tests/scope/app-instrumentos.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/app-suite-ci.test.mjs` | 1 | `adb8939` | Invariante 3: tirar só os casos que testam o que sai, na mesma mudança e com o motivo no commit; o resto fica. |
| `tests/scope/cega-capturas.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/design-contrast.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/design-system-contract.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. Testa o gerador de tokens antigo. |
| `tests/scope/design-tokens.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/design-typography.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/design-vendor-theme.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/entrada-sem-simulado.test.mjs` | 1 | `adb8939` | Invariante 3: tirar só os casos que testam o que sai, na mesma mudança e com o motivo no commit; o resto fica. |
| `tests/scope/entrada-skin.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/landing-no-js.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/prova-fila.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/scope/visual-dispatch.test.mjs` | 1 | `adb8939` | Invariante 3: testa só o que sai; sai na mesma mudança, com o motivo no commit. |
| `tests/unit/landing/` | 1 | `adb8939` | a landing sai. |
| `tests/unit/ui/cidade-consulta.test.ts` | 1 | `adb8939` | testa interface que sai. |
| `tests/unit/ui/entry-material-adapters.test.ts` | 1 | `adb8939` | testa interface que sai. |
| `tests/unit/ui/no-dead-post-save.test.ts` | 1 | `adb8939` | testa interface que sai. |
