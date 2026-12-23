/**
 * Conteúdo da Minha Mudança (F12): a lista nacional de quem está chegando.
 *
 * Módulo próprio, carregado junto da rota `/mudanca` (sob demanda): nenhum
 * destes textos entra no JS inicial. Os identificadores dos passos são
 * estáveis (letras minúsculas, números e hífen) e é por eles que o servidor
 * guarda o que foi feito e o que foi dispensado.
 */

export type CategoriaDoPasso = "mudanca_e_transporte" | "casa_e_reformas" | "educacao_e_aulas"

export type PassoDaMudanca = Readonly<{
  id: string
  titulo: string
  descricao: string
  /** Dias em relação à chegada: negativo antes, positivo depois. */
  dias: number
  /** Categoria de negócio que a API de Negócios aceita para resolver o passo. */
  categoria?: CategoriaDoPasso
  /** O que perguntar às famílias; `{lugar}` vira o bairro da pessoa ou "casa". */
  pergunta?: string
}>

export type FaseDaMudanca = Readonly<{
  titulo: string
  pertence: (dias: number) => boolean
}>

export const TITULO_DA_MUDANCA = "Mudança para {cidade}"

export const NOMES_MES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const

export const PASSOS: readonly PassoDaMudanca[] = [
  {
    id: "g1a",
    titulo: "Fechar o frete e a descarga",
    descricao: "Combine com um mês de folga. Em dezembro e janeiro a agenda enche.",
    dias: -30,
    categoria: "mudanca_e_transporte",
  },
  {
    id: "g2a",
    titulo: "Pedir o histórico escolar",
    descricao: "É mais fácil buscar na escola antiga antes de sair da cidade.",
    dias: -20,
  },
  {
    id: "g1b",
    titulo: "Limpar o ar-condicionado",
    descricao: "Assim ele já funciona bem na primeira noite.",
    dias: -3,
    categoria: "casa_e_reformas",
  },
  {
    id: "g1c",
    titulo: "Fazer a faxina antes da descarga",
    descricao: "Com a casa vazia é mais rápido.",
    dias: -2,
    categoria: "casa_e_reformas",
  },
  {
    id: "g3a",
    titulo: "Revisar a parte elétrica",
    descricao: "Confira tomadas, chuveiro e disjuntor antes de ligar tudo.",
    dias: 2,
    categoria: "casa_e_reformas",
  },
  {
    id: "g1e",
    titulo: "Achar padaria, mercado e farmácia",
    descricao: "Quem já mora perto sabe onde vale a pena.",
    dias: 3,
    pergunta: "Qual padaria, mercado e farmácia vocês indicam perto de {lugar}?",
  },
  {
    id: "g2b",
    titulo: "Visitar as escolas",
    descricao: "Veja a rotina da tarde e o caminho até em casa.",
    dias: 5,
    pergunta: "Que escola vocês indicam perto de {lugar}?",
  },
  {
    id: "g2c",
    titulo: "Combinar a condução escolar",
    descricao: "Procure logo depois da matrícula, antes de as vagas acabarem.",
    dias: 10,
    categoria: "educacao_e_aulas",
  },
  {
    id: "g1d",
    titulo: "Atualizar o documento do carro",
    descricao: "Confira no Detran o que muda para quem trocou de cidade.",
    dias: 15,
    pergunta: "Como vocês fizeram para atualizar o documento do carro?",
  },
]

export const FASES: readonly FaseDaMudanca[] = [
  { titulo: "Antes de chegar", pertence: (dias) => dias < 0 },
  { titulo: "Na primeira semana", pertence: (dias) => dias >= 0 && dias <= 7 },
  { titulo: "No primeiro mês", pertence: (dias) => dias > 7 },
]

/** Textos da tela (a cópia fica aqui, com o resto do conteúdo). */
export const TEXTOS_DA_MUDANCA = {
  tituloPadrao: "Minha mudança",
  voltar: "Voltar",
  porNaAgenda: "Pôr na agenda",
  baixarAgenda: "Baixar para a agenda",
  copiarDatas: "Copiar as datas",
  agendaBaixada: "Agenda baixada.",
  agendaNaoBaixou: "Não deu para baixar a agenda. Tente de novo.",
  datasCopiadas: "Datas copiadas.",
  copiarFalhou: "Não deu para copiar sozinho. Selecione as datas abaixo e copie.",
  mudarMes: "Mudar o mês",
  informarMes: "Informar o mês",
  tituloMes: "Quando você chega?",
  descricaoMes: "A lista mostra o que fazer antes e depois dessa data, e quem chamar.",
  salvarMes: "Salvar o mês",
  escolhaMes: "Escolha o mês para salvar",
  chegaEsteMes: "Você chega este mês",
  jaChegou: "Você já chegou",
  semDatasNaAgenda: "Não há datas futuras nesta lista para pôr na agenda.",
  tirarData: "Tirar a data",
  mesSalvo: "Mês de chegada salvo.",
  dataRemovida: "Data removida.",
  semConexaoMes: "Sem conexão. O mês não foi salvo.",
  semConexaoPasso: "Sem conexão. O passo não foi salvo.",
  falhaMes: "Não deu para salvar o mês. Tente de novo.",
  falhaPasso: "Não deu para salvar o passo. Tente de novo.",
  limite: "Muitas mudanças seguidas. Tente de novo em instantes.",
  contaVetada: "Sua conta não pode gravar agora.",
  naoPreciso: "Não preciso",
  passoDispensado: "Passo tirado da lista.",
  desfazer: "Desfazer",
  perguntarAsFamilias: "Perguntar às famílias",
  verTodos: "Ver todos",
  abrirPagina: "Abrir a página",
  negocioSemContato: "Sem telefone na ficha; abra a página para ver o endereço e os horários.",
  passosDispensados: "Passos dispensados",
  passosDispensadosDescricao: "Estes passos saíram da lista. Toque para devolver um à lista.",
  semDispensados: "Nenhum passo dispensado.",
  verDispensados: "Ver passos dispensados",
  escolhaUmPasso: "Escolha um passo",
  escolhaUmPassoTexto: "A lista fica ao lado; escolha um passo para ver o que resolve.",
  nenhumPassoAtivo: "Nenhum passo na lista",
  nenhumPassoAtivoTexto: "Todos os passos foram dispensados. Você pode devolvê-los quando quiser.",
  voltarAosPassos: "Voltar para os passos",
  feito: "Feito",
  hoje: "Hoje",
  daParaFazerAgora: "Dá para fazer agora",
  listaConcluida: "Lista concluída",
  listaConcluidaDetalhe: "Tudo pronto. Boa casa nova!",
  carregando: "Carregando",
  semNegocios: "Ainda não há negócio cadastrado desta categoria na cidade.",
  erroNegocios: "Não foi possível carregar os negócios agora.",
  tentarDeNovo: "Tentar de novo",
  dispensar: "Dispensar",
  restaurar: "Restaurar",
} as const
