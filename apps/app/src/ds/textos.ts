/* Textos repetidos do app, num só lugar. Todo texto visível fala do ponto de vista de quem usa:
   nunca fala de processo, de onde o dado veio ou de simulação. */

export const TEXTOS = {
  acoes: {
    salvar: "Salvar",
    salvarAlteracoes: "Salvar alterações",
    salvo: "Salvo",
    cancelar: "Cancelar",
    manter: "Manter",
    voltar: "Voltar",
    tentarDeNovo: "Tentar de novo",
    limpar: "Limpar",
    limparBusca: "Limpar busca",
    concluir: "Concluir",
    entrar: "Entrar",
    sair: "Sair da conta",
    excluirConta: "Excluir conta",
    verTodos: "Ver todos",
    verTodas: "Ver todas",
    perguntarAosVizinhos: "Perguntar aos vizinhos",
    fazerUmaPergunta: "Fazer uma pergunta",
    indicarNegocio: "Indicar um negócio",
    anunciarDesapego: "Anunciar um desapego",
    publicarPergunta: "Publicar pergunta",
    publicar: "Publicar",
    enviarAviso: "Enviar aviso",
    confirmar: "Confirmar",
    verificarConta: "Verificar a conta",
    escolherUmMotivo: "Escolha um motivo",
  },
  estados: {
    vazio: (oQue: string) => `Nada em ${oQue} ainda`,
    semResposta: "Sem resposta ainda",
    semNegocio: "Nenhum negócio com esses filtros",
    semResultadoBusca: (q: string) => `Nada sobre “${q}” ainda`,
    semConexao: "Sem conexão",
    semConexaoDetalhe:
      "O que já estava salvo continua aqui. O que você fizer sai sozinho quando a internet voltar.",
    erro: "Não carregou",
    erroDetalhe: "Algo falhou. Confira a conexão e tente de novo.",
    semPermissao: "Entre para participar da comunidade",
    semResultadoDetalhe: "Pergunte às famílias ou sugira um negócio.",
  },
  fila: {
    selo: "Sai quando a internet voltar",
    curto: "Sai quando a internet voltar",
    offline: "Sem conexão · Mostrando o que já estava salvo",
    offlineFila: (n: number) => `${n} esperando a internet voltar`,
    enviando: "Enviando…",
    enviado: "Enviado",
    dicaFormulario: "Enviaremos quando a conexão voltar.",
  },
  rotulos: {
    notificacoes: (n: number) => `Notificações, ${n} não lidas`,
    maisOpcoes: "Mais opções",
    removerDosSalvos: "Remover dos salvos",
    marcadorFila: "Aguardando conexão",
    nossoNegocio: "Seu negócio",
    parcial: "(opcional)",
  },
  ajuda: {
    semBastidor: "Informações enviadas por famílias. Confirme com o negócio.",
    informacoesPublicas: "Informações públicas. Confirme com o negócio.",
    poucaInformacao: "Ainda temos poucas informações sobre este negócio.",
    removerNegocio: "Tirar meu negócio do Bivaque",
    sugestao: "A gente confere e avisa quando o negócio aparecer no app.",
    endereco: "Só aparecem negócios com bairro informado.",
    visitante: "Você está vendo sem conta. Crie a sua para perguntar, salvar e indicar.",
  },
  confirmacoes: {
    excluirContaTitulo: "Excluir sua conta?",
    excluirContaDetalhe:
      "Seus itens salvos, publicações e rascunhos seriam apagados deste aparelho. Essa ação não pode ser desfeita.",
    revogarTitulo: (nome: string) => `Revogar o acesso de ${nome}?`,
    revogarDetalhe:
      "O acesso termina agora. Para entrar de novo, essa pessoa vai precisar de outra chave.",
  },
} as const

/* Contagem com plural correto: contar(1, "resposta", "respostas") -> "1 resposta" */
export function contar(n: number, singular: string, plural: string) {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? singular : plural}`
}

/* Termos que não podem aparecer em texto visível. */
export const GLOSSARIO_PROIBIDO = [
  "ficha",
  "fichas",
  "diretório",
  "diretorio",
  "fotos do grupo",
  "grupo da comunidade",
  "segmento",
  "simulado",
  "simulada",
  "simulação",
  "simulacao",
  "dados de teste",
  "protótipo",
  "prototipo",
] as const
