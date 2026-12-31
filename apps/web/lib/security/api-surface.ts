/**
 * A postura de cada rota de `apps/web/app/api/**`,
 * com a guarda que a rota de fato usa e a prova negativa (ou o motivo explícito
 * de ser pública).
 *
 * O proxy libera `/api` inteiro por contrato (SPA ADR §5: cada rota resolve a
 * própria sessão), mas liberar o caminho não é declarar quem pode entrar. Este
 * manifesto é a declaração: oito posturas, cada rota com marcador de guarda no
 * próprio arquivo e uma citação verificável. `tests/unit/security/api-surface.test.ts`
 * falha quando aparece rota sem classificação, classificação órfã, marcador
 * ausente ou prova citada que não existe.
 *
 * Decisão: `docs/decisions/ADR-20261110-superficie-publica-do-proxy.md`.
 * Posturas e contrato da porta: `docs/decisions/ADR-20261024-front-react-spa.md` §5.
 */

export type IdDaPostura =
  | "sessao-pela-porta-da-rota"
  | "operador"
  | "credencial-de-worker"
  | "token-de-sessao"
  | "porta-sem-sessao"
  | "catalogo-publico"
  | "descadastro-por-token"
  | "infraestrutura-sem-guarda"

export type Postura = Readonly<{
  readonly id: IdDaPostura
  readonly rotulo: string
  /** Critério que decide a classificação; serve à revisão, não ao teste. */
  readonly criterio: string
}>

export const POSTURAS: readonly Postura[] = [
  {
    id: "sessao-pela-porta-da-rota",
    rotulo: "Sessão pela porta da rota",
    criterio:
      "A rota resolve a sessão pela porta (`exigirSessao` ou resolvedor que só trata ausência de credencial como visitante) e responde 401 a credencial inválida.",
  },
  {
    id: "operador",
    rotulo: "Operador",
    criterio: "Bearer do Auth + `is_current_user_operator`; sem operador, 403.",
  },
  {
    id: "credencial-de-worker",
    rotulo: "Credencial de worker",
    criterio: "Segredo de worker em cabeçalho; sem segredo configurado, falha fechado.",
  },
  {
    id: "token-de-sessao",
    rotulo: "Token de sessão",
    criterio: "Bearer validado por `auth.getUser(token)`; a identidade vem do token.",
  },
  {
    id: "porta-sem-sessao",
    rotulo: "Porta sem sessão",
    criterio: "Entrada anônima por natureza: o código/token do fluxo é a credencial.",
  },
  {
    id: "catalogo-publico",
    rotulo: "Catálogo público",
    criterio: "Leitura sem PII usada pela entrada anônima; não há sessão a exigir.",
  },
  {
    id: "descadastro-por-token",
    rotulo: "Descadastro por token",
    criterio: "Token aleatório do link do e-mail autoriza só desligar o resumo.",
  },
  {
    id: "infraestrutura-sem-guarda",
    rotulo: "Infraestrutura sem guarda",
    criterio: "Health, manifesto e service worker precisam responder antes de haver sessão.",
  },
]

export type ProvaDaRota =
  | Readonly<{ readonly tipo: "teste"; readonly arquivo: string; readonly caso: string }>
  | Readonly<{ readonly tipo: "publica"; readonly motivo: string }>

export type RotaClassificada = Readonly<{
  readonly rota: string
  readonly postura: IdDaPostura
  readonly marcador: string
  readonly prova: ProvaDaRota
}>

/** Quantas rotas o manifesto cobre. Uma rota nova exige classificação explícita. */
export const TOTAL_DE_ROTAS = 155

function teste(arquivo: string, caso: string): ProvaDaRota {
  return { tipo: "teste", arquivo, caso }
}

function publica(motivo: string): ProvaDaRota {
  return { tipo: "publica", motivo }
}

// Prova compartilhada das 61 rotas que passam por `exigirSessao`: a sessão
// recusada vira 401 sem gravar cookie, antes de a rota tocar no banco.
const PORTA = teste(
  "tests/unit/app-api/sessao-renovacao.test.ts",
  "sessão recusada não grava cookie e responde 401",
)

// Provas de runtime das rotas que não tinham teste de negação próprio; vivem no
// teste deste manifesto, que chama a rota sem credencial e exige 401.
const AQUI = (caso: string) => teste("tests/unit/security/api-surface.test.ts", caso)

type Linha = readonly [rota: string, marcador: string, prova: ProvaDaRota]

const SESSAO: readonly Linha[] = [
  [
    "/api/app/ajuda",
    "resolverSessaoOuVisitante(",
    teste(
      "tests/unit/app-api/ajuda/rotas.test.ts",
      "token inválido não vira visitante e o chamado sem conta fecha no limitador",
    ),
  ],
  ["/api/app/avisos", "exigirSessao(", PORTA],
  ["/api/app/avisos/lidos", "exigirSessao(", PORTA],
  ["/api/app/avisos/preferencias", "exigirSessao(", PORTA],
  ["/api/app/busca", "exigirSessao(", PORTA],
  [
    "/api/app/cidade/[id]",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/cidade/rotas.test.ts",
      "GET /api/app/cidade/[id] recusa ausência de sessão",
    ),
  ],
  ["/api/app/cep", "exigirSessao(", PORTA],
  ["/api/app/conversas", "exigirSessao(", PORTA],
  ["/api/app/conversas/[id]", "exigirSessao(", PORTA],
  ["/api/app/conversas/[id]/lida", "exigirSessao(", PORTA],
  ["/api/app/conversas/[id]/mensagens", "exigirSessao(", PORTA],
  ["/api/app/entry/combinado", "exigirSessao(", PORTA],
  ["/api/app/entry/consent", "exigirSessao(", PORTA],
  ["/api/app/entry/cpf", "exigirSessao(", PORTA],
  ["/api/app/entry/document", "exigirSessao(", PORTA],
  ["/api/app/entry/groups", "exigirSessao(", PORTA],
  ["/api/app/entry/interests", "exigirSessao(", PORTA],
  ["/api/app/entry/invite", "exigirSessao(", PORTA],
  ["/api/app/entry/notices", "exigirSessao(", PORTA],
  ["/api/app/entry/progress", "exigirSessao(", PORTA],
  ["/api/app/entry/provision", "exigirSessao(", PORTA],
  ["/api/app/entry/verification", "exigirSessao(", PORTA],
  ["/api/app/entry/work-email", "exigirSessao(", PORTA],
  ["/api/app/entry/work-email/confirm", "exigirSessao(", PORTA],
  ["/api/app/eventos", "exigirSessao(", PORTA],
  ["/api/app/eventos/[id]", "exigirSessao(", PORTA],
  ["/api/app/eventos/[id]/perguntas", "exigirSessao(", PORTA],
  ["/api/app/eventos/[id]/presenca", "exigirSessao(", PORTA],
  ["/api/app/grupos", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/administracao", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/aviso", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/membros", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/membros/[usuario]", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/pedidos/[usuario]", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/regras", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/fotos", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/participacao", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/pedidos", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/perguntas", "exigirSessao(", PORTA],
  ["/api/app/grupos/[id]/publicacoes", "exigirSessao(", PORTA],
  ["/api/app/grupos/publicacoes/[id]", "exigirSessao(", PORTA],
  ["/api/app/grupos/publicacoes/[id]/acoes", "exigirSessao(", PORTA],
  ["/api/app/grupos/publicacoes/[id]/comentarios", "exigirSessao(", PORTA],
  ["/api/app/grupos/publicacoes/[id]/denuncia", "exigirSessao(", PORTA],
  ["/api/app/grupos/salvas", "exigirSessao(", PORTA],
  ["/api/app/guia", "exigirSessao(", PORTA],
  ["/api/app/guia/[id]", "exigirSessao(", PORTA],
  ["/api/app/guia/[id]/correcoes", "exigirSessao(", PORTA],
  ["/api/app/guia/[id]/salvo", "exigirSessao(", PORTA],
  ["/api/app/guia/[id]/sugestao", "exigirSessao(", PORTA],
  ["/api/app/guia/salvos", "exigirSessao(", PORTA],
  ["/api/app/guia/sugestao", "exigirSessao(", PORTA],
  ["/api/app/lugares", "exigirSessao(", PORTA],
  ["/api/app/lugares/[id]", "exigirSessao(", PORTA],
  [
    "/api/app/imoveis/alertas",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/imoveis/rotas.test.ts",
      "POST /api/app/imoveis/alertas: sessão, CSRF, critérios e 503 sem eco",
    ),
  ],
  [
    "/api/app/imoveis/alertas/[id]",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/imoveis/rotas.test.ts",
      "PATCH e DELETE de alerta alheio respondem 404 sem confirmar existência",
    ),
  ],
  ["/api/app/inicio", "exigirSessao(", PORTA],
  ["/api/app/inicio/hoje", "exigirSessao(", PORTA],
  ["/api/app/inicio/novidades", "exigirSessao(", PORTA],
  ["/api/app/mercado", "exigirSessao(", PORTA],
  ["/api/app/mercado/[id]", "exigirSessao(", PORTA],
  ["/api/app/mercado/[id]/interesse", "exigirSessao(", PORTA],
  [
    "/api/app/mercado/[id]/salvo",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/mercado/rotas.test.ts",
      "POST e DELETE salvo recusam ausência de sessão e origem fora da lista",
    ),
  ],
  ["/api/app/mercado/[id]/renovar", "exigirSessao(", PORTA],
  ["/api/app/mercado/[id]/situacao", "exigirSessao(", PORTA],
  ["/api/app/mercado/meus", "exigirSessao(", PORTA],
  [
    "/api/app/mercado/salvos",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/mercado/rotas.test.ts",
      "GET salvos recusa ausência de sessão e query inválida",
    ),
  ],
  [
    "/api/app/mensagens/[id]/denuncia",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/mensagens/denuncia.test.ts",
      "denúncia de mensagem: visibilidade, autoria e duplicata",
    ),
  ],
  [
    "/api/app/membros/[id]",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/membros/rotas.test.ts",
      "GET /api/app/membros/[id] recusa ausência de sessão",
    ),
  ],
  [
    "/api/app/mudanca",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/mudanca/rotas.test.ts",
      "PATCH /api/app/mudanca recusa ausência de sessão e origem fora da lista",
    ),
  ],
  ["/api/app/negocios", "exigirSessao(", PORTA],
  ["/api/app/negocios/[id]", "exigirSessao(", PORTA],
  ["/api/app/negocios/[id]/salvo", "exigirSessao(", PORTA],
  [
    "/api/app/negocios/[id]/reivindicacao",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/reivindicacao.test.ts",
      "recusa sem sessão antes de acessar o banco",
    ),
  ],
  ["/api/app/negocios/[id]/pedidos", "exigirSessao(", PORTA],
  ["/api/app/negocios/[id]/chamada", "exigirSessao(", PORTA],
  [
    "/api/app/negocios/sugestoes",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/sugestoes.test.ts",
      "recusa envio e leitura sem sessão antes de acessar o banco",
    ),
  ],
  [
    "/api/app/negocios/[id]/indicacoes",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/indicacoes.test.ts",
      "recusa sessão e cursor inválido antes de chamar o banco",
    ),
  ],
  [
    "/api/app/negocios/[id]/indicacoes/[indicacaoId]/denuncia",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/indicacoes.test.ts",
      "recusa denúncia sem sessão antes de chamar o banco",
    ),
  ],
  [
    "/api/app/negocios/[id]/notas",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/notas.test.ts",
      "grava só o texto e a ficha: sem cidade, sem autor, mesmo que o corpo mande",
    ),
  ],
  [
    "/api/app/negocios/[id]/notas/[notaId]",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/notas.test.ts",
      "nota de outra pessoa ou inexistente é 404, nunca 200",
    ),
  ],
  // V1-005: o relato privado sobre um negócio. Grava com o cliente da sessão (RLS) e o gatilho do
  // banco decide a família, o teto e o prazo; a rota só traduz o erro, sem oráculo.
  [
    "/api/app/negocios/[id]/relatos",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/relatos.test.ts",
      "a duplicata da própria pessoa e a da família são a MESMA resposta",
    ),
  ],
  // F07 (RUN-177): a ficha do próprio negócio. A gravação de foto reconfere a
  // autorização e usa `service_role` porque a SEC-006 tirou o INSERT de imagem
  // do papel `authenticated` — a prova é a do lote (tests/unit/app-api/negocio).
  [
    "/api/app/negocio",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocio/rotas.test.ts",
      "cria pelo RPC da sessão e devolve a ficha relida",
    ),
  ],
  [
    "/api/app/negocio/catalogo",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocio/rotas.test.ts",
      "publica serviço na posição do fim e devolve a lista ordenada",
    ),
  ],
  [
    "/api/app/negocio/catalogo/[id]",
    "exigirSessao(",
    teste("tests/unit/app-api/negocio/rotas.test.ts", "mover item de outra ficha é 404"),
  ],
  // V1-003: horário e bairros da ficha (RPC definer sob a sessão, sem service_role) e as
  // notas da vizinhança (RLS por cidade do negócio, sem autor na resposta).
  [
    "/api/app/negocio/detalhes",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocio/ficha-rica.test.ts",
      "grava pela RPC da sessão com o id da ficha do BANCO, não do corpo",
    ),
  ],
  [
    "/api/app/negocio/atendimento",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocio/atendimento.test.ts",
      "grava pela RPC da sessão com o id da ficha do BANCO, uma mudança por vez",
    ),
  ],
  [
    "/api/app/negocio/hoje",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocio/hoje.test.ts",
      "sem sessão é 401 e escrita sem Origin permitido é 403, sem tocar o banco",
    ),
  ],
  [
    "/api/app/negocio/fotos",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocio/rotas.test.ts",
      "envia a foto por multipart, sanitizada e no bucket da ficha",
    ),
  ],
  [
    "/api/app/negocio/fotos/[id]",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocio/rotas.test.ts",
      "remover foto de outra ficha é 404 sem tocar o Storage",
    ),
  ],
  [
    "/api/app/pedidos",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/rotas.test.ts",
      "lista os pedidos dos dois lados, com o lado de quem lê",
    ),
  ],
  [
    "/api/app/pedidos/[id]",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/negocios/rotas.test.ts",
      "encerrar já encerrado é idempotente e não reescreve",
    ),
  ],
  // TROCA-005: denúncias, mensagens do pedido e a conta do prestador no app.
  ["/api/app/denuncias", "exigirSessao(", PORTA],
  ["/api/app/denuncias/[id]", "exigirSessao(", PORTA],
  ["/api/app/denuncias/alvos", "exigirSessao(", PORTA],
  ["/api/app/pedidos/[id]/mensagens", "exigirSessao(", PORTA],
  ["/api/app/prestador/atendimento", "exigirSessao(", PORTA],
  ["/api/app/prestador/conta", "exigirSessao(", PORTA],
  ["/api/app/prestador/ficha", "exigirSessao(", PORTA],
  ["/api/app/perguntas", "exigirSessao(", PORTA],
  ["/api/app/perguntas/sempre-voltam", "exigirSessao(", PORTA],
  ["/api/app/perguntas/[id]", "exigirSessao(", PORTA],
  ["/api/app/perguntas/[id]/denuncia", "exigirSessao(", PORTA],
  ["/api/app/perguntas/[id]/resolucao", "exigirSessao(", PORTA],
  ["/api/app/perguntas/[id]/respostas", "exigirSessao(", PORTA],
  // F09 lote 2 (RUN-185): editar e excluir a própria resposta. Autoria no
  // filtro e na policy; alheia e inexistente caem no mesmo 404.
  [
    "/api/app/perguntas/[id]/respostas/[respostaId]",
    "exigirSessao(",
    teste(
      "tests/unit/app-api/perguntas/rotas.test.ts",
      "PATCH e DELETE da resposta alheia respondem 404 sem confirmar existência",
    ),
  ],
  [
    "/api/app/perguntas/[id]/respostas/[respostaId]/util",
    "exigirSessao(",
    teste("tests/unit/app-api/perguntas/util.test.ts", "recusa sem sessão antes de tocar no banco"),
  ],
  ["/api/app/perguntas/[id]/salvo", "exigirSessao(", PORTA],
  ["/api/app/perguntas/salvas", "exigirSessao(", PORTA],
  ["/api/app/push", "exigirSessao(", PORTA],
  ["/api/app/voce", "exigirSessao(", PORTA],
  ["/api/app/voce/afiliacao", "exigirSessao(", PORTA],
  ["/api/app/voce/apagar-conta", "exigirSessao(", PORTA],
  ["/api/app/voce/avatar", "exigirSessao(", PORTA],
  ["/api/app/voce/bairro", "exigirSessao(", PORTA],
  ["/api/app/voce/bloqueados", "exigirSessao(", PORTA],
  ["/api/app/voce/bloqueados/[id]", "exigirSessao(", PORTA],
  ["/api/app/voce/cidade", "exigirSessao(", PORTA],
  ["/api/app/voce/familia", "exigirSessao(", PORTA],
  ["/api/app/voce/familia/[id]", "exigirSessao(", PORTA],
  ["/api/app/voce/indicacoes", "exigirSessao(", PORTA],
  ["/api/app/voce/interesses", "exigirSessao(", PORTA],
  ["/api/app/voce/localizacao", "exigirSessao(", PORTA],
  ["/api/app/voce/ocultados", "exigirSessao(", PORTA],
  ["/api/app/voce/ocultados/[id]", "exigirSessao(", PORTA],
  ["/api/app/voce/publicacoes", "exigirSessao(", PORTA],
  ["/api/app/voce/sair", "exigirSessao(", PORTA],
  // Avatar resolve a sessão inline (cookie da web) e devolve 401 antes de ler o
  // perfil; a 404-not-403 vem depois, já sob a policy de `profiles`.
  ["/api/avatar/[userId]", "auth.getUser()", AQUI("GET /api/avatar sem cookie responde 401")],
]

const OPERADOR: readonly Linha[] = [
  [
    "/api/admin/admissions",
    "is_current_user_operator",
    AQUI("GET /api/admin/admissions sem Bearer responde 401"),
  ],
  [
    "/api/admin/portal-health",
    "is_current_user_operator",
    AQUI("GET /api/admin/portal-health sem Bearer responde 401"),
  ],
  [
    "/api/admin/reports/[id]",
    "is_current_user_operator",
    teste(
      "tests/unit/admin/report-api.test.ts",
      "sessão recusada e CSRF recusado não chegam ao privilégio",
    ),
  ],
  [
    "/api/admin/rls-health",
    "is_current_user_operator",
    AQUI("GET /api/admin/rls-health sem Bearer responde 401"),
  ],
]

const WORKER: readonly Linha[] = [
  [
    "/api/admin/document-removals",
    "x-outbox-secret",
    teste(
      "tests/unit/admin/document-worker.test.ts",
      "recusa sessão de membro e segredo inválido (403)",
    ),
  ],
  [
    "/api/internal/account-deletion",
    "x-account-deletion-secret",
    teste(
      "tests/unit/infra/account-deletion-route.test.ts",
      "rejects a wrong or missing secret with 401",
    ),
  ],
  [
    "/api/internal/outbox",
    "x-outbox-secret",
    AQUI("POST /api/internal/outbox sem segredo responde 401"),
  ],
  [
    "/api/internal/resumo",
    "x-outbox-secret",
    teste(
      "tests/unit/resumo/rotas.test.ts",
      "job sem configuração e sem segredo não acessa o banco",
    ),
  ],
  [
    "/api/internal/verification-reconcile",
    "x-reconcile-secret",
    teste(
      "tests/unit/onboarding/verification-reconcile-route.test.ts",
      "rejects a wrong or missing secret with 401",
    ),
  ],
]

const TOKEN: readonly Linha[] = [
  ["/api/consent", "auth.getUser(token)", AQUI("POST /api/consent sem Bearer responde 401")],
  ["/api/onboarding", "auth.getUser(token)", AQUI("POST /api/onboarding sem Bearer responde 401")],
  [
    "/api/onboarding/status",
    "auth.getUser(token)",
    AQUI("GET /api/onboarding/status sem Bearer responde 401"),
  ],
]

const PORTA_SEM_SESSAO: readonly Linha[] = [
  [
    "/api/app/sessao/token",
    "trocarSessao(",
    publica("O código PKCE é a credencial da troca nativa."),
  ],
  [
    "/api/app/sessao/renovar",
    "trocarSessao(",
    publica("O token de renovação é a credencial da sessão nativa."),
  ],
  [
    "/api/app/prestador-convite/[token]",
    "sessaoOpcional(",
    publica(
      "A prévia do convite de prestador existe antes da conta: o token é a credencial; aceitar (POST) exige sessão.",
    ),
  ],
  [
    "/api/app/entry/invite/preview",
    "previewFamilyInviteCode",
    publica("A prévia existe antes da conta: o código do convite é a credencial, no corpo."),
  ],
  [
    "/api/app/entry/oauth",
    "origemDoPedido",
    publica("Devolve a URL de autorização do provedor; a sessão nasce no callback."),
  ],
  [
    "/api/app/entry/otp",
    "confirmarEnvio",
    publica("Envia o código de entrada por e-mail: a própria porta, antes de haver sessão."),
  ],
  [
    "/api/app/entry/otp/verify",
    "vereditoDaVerificacao",
    publica("Troca o código de e-mail pela sessão; é a credencial deste passo."),
  ],
]

const CATALOGO: readonly Linha[] = [
  [
    "/api/localities",
    "list_locality_state_codes",
    publica("Catálogo de UFs, sem PII, usado pela entrada anônima e pelo cadastro."),
  ],
  [
    "/api/localities/[uf]",
    'from("localities")',
    publica("Municípios de uma UF, sem PII, usado pela entrada anônima e pelo cadastro."),
  ],
  [
    "/api/app/entry/opcoes",
    "count_businesses_for_visitor",
    publica("Só a quantidade de negócios de um atalho na cidade, com limite por IP e global."),
  ],
]

const DESCADASTRO: readonly Linha[] = [
  [
    "/api/app/resumo/descadastro",
    "unsubscribe_city_digest",
    publica("Token aleatório de 64 hex do e-mail autoriza só desligar o resumo; sem sessão."),
  ],
]

const INFRA: readonly Linha[] = [
  [
    "/api/health",
    'status: "ok"',
    publica("Liveness probe da plataforma; o matcher do proxy já o exclui."),
  ],
  [
    "/api/manifest",
    'short_name: "Bivaque"',
    publica("O PWA precisa do manifesto antes de haver sessão."),
  ],
  [
    "/api/sw",
    "SW_CONTENT",
    publica("O service worker precisa ser servido sem sessão para instalar."),
  ],
]

function emPostura(postura: IdDaPostura, linhas: readonly Linha[]): readonly RotaClassificada[] {
  return linhas.map(([rota, marcador, prova]) => ({ rota, postura, marcador, prova }))
}

export const API_SURFACE: readonly RotaClassificada[] = [
  ...emPostura("sessao-pela-porta-da-rota", SESSAO),
  ...emPostura("operador", OPERADOR),
  ...emPostura("credencial-de-worker", WORKER),
  ...emPostura("token-de-sessao", TOKEN),
  ...emPostura("porta-sem-sessao", PORTA_SEM_SESSAO),
  ...emPostura("catalogo-publico", CATALOGO),
  ...emPostura("descadastro-por-token", DESCADASTRO),
  ...emPostura("infraestrutura-sem-guarda", INFRA),
]
