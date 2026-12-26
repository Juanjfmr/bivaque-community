import type { AssuntoDeAjuda } from "@bivaque/contracts/ajuda"

/** Assuntos na ordem do protótipo, com os mesmos valores do contrato do servidor. */
const ROTULOS: Readonly<Record<AssuntoDeAjuda, string>> = {
  entrar: "Não consigo entrar",
  defeito: "Algo não funciona",
  seguranca: "Golpe ou abuso",
  conta: "Minha conta e meus dados",
  outro: "Dúvida ou sugestão",
}

const ORDEM: readonly AssuntoDeAjuda[] = ["entrar", "defeito", "seguranca", "conta", "outro"]

export const ASSUNTOS_DO_PEDIDO: readonly Readonly<{
  valor: AssuntoDeAjuda
  rotulo: string
}>[] = ORDEM.map((valor) => ({ valor, rotulo: ROTULOS[valor] }))

/** Assuntos antigos seguem legíveis nos chamados já gravados. */
const ROTULOS_ANTIGOS: Readonly<Record<string, string>> = {
  comunidade: "Comunidade",
  anuncios: "Anúncios",
}

export function rotuloDoAssuntoDeAjuda(assunto: string): string {
  if (assunto in ROTULOS) return ROTULOS[assunto as AssuntoDeAjuda]
  return ROTULOS_ANTIGOS[assunto] ?? "Outro"
}

/**
 * Perguntas prontas da Ajuda. Cada resposta foi conferida no app de hoje:
 * sem fila automática, convite por e-mail com 7 dias, denúncia pelo botão do
 * anúncio, correção pelo relato do negócio e nome público nas respostas.
 */
export const PERGUNTAS_DE_AJUDA: readonly Readonly<{ pergunta: string; resposta: string }>[] = [
  {
    pergunta: "Quem pode publicar?",
    resposta:
      "Quem entra com o CPF já pergunta, responde e indica negócios. Para anunciar, conversar em particular e convidar a família, é preciso enviar um documento que comprove o vínculo militar. Sem conta, o app pede para entrar antes de mostrar o conteúdo.",
  },
  {
    pergunta: "Como coloco alguém da família?",
    resposta:
      "Quem tem a conta confirmada com documento abre Você → Família e convida pelo e-mail do familiar. O convite chega por e-mail com uma Chave Familiar e vale por 7 dias.",
  },
  {
    pergunta: "Como sei se posso confiar em um negócio?",
    resposta:
      "Leia o que as famílias que contrataram contaram. Combine o serviço e o preço por escrito e pague só quando estiver pronto ou quando vir o produto.",
  },
  {
    pergunta: "Desconfio de um golpe. O que faço?",
    resposta:
      "Não pague nada. No anúncio, toque em Avisar um problema e conte o que aconteceu. Na página do negócio, abra o menu, toque em Relatar um problema e escolha o motivo. Se o botão não aparecer, use Falar com a gente. Se já pagou, ligue para o seu banco e registre um boletim de ocorrência.",
  },
  {
    pergunta: "Como aviso que um telefone mudou ou um lugar fechou?",
    resposta:
      "Abra a página do negócio, toque em Corrigir informação e escreva o que mudou, como um telefone novo ou que o lugar fechou. Se o botão não aparecer, use Falar com a gente. A equipe confere antes de mudar a página.",
  },
  {
    pergunta: "Onde ficam as coisas que salvei?",
    resposta: "Na aba Você, em Salvos.",
  },
  {
    pergunta: "Fiquei sem internet. Perdi o que escrevi?",
    resposta:
      "Não nos formulários com rascunho, como pergunta, desapego e ajuda: com conta, o texto fica guardado neste aparelho e não se perde ao fechar; sem conta, o texto da ajuda fica guardado só enquanto o app está aberto. Mas o envio não sai sozinho. Quando a internet voltar, toque em enviar de novo.",
  },
  {
    pergunta: "O que as outras famílias sabem de mim?",
    resposta:
      "Você aparece pelo nome público nas perguntas e respostas. Ninguém vê o seu CPF. A Força e a unidade só aparecem se você quiser, e apenas no seu perfil.",
  },
]
