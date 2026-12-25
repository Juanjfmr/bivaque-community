/**
 * Os oito atalhos do Explorar, com o objeto em miniatura aprovado no protótipo.
 * Cada um leva aos negócios da categoria real do banco; "Comprar usado" leva
 * aos desapegos. Numa cidade ainda sem conteúdo o atalho começa uma pergunta.
 */
import aparelho from "./objetos/aparelho.webp"
import beleza from "./objetos/beleza.webp"
import comida from "./objetos/comida.webp"
import conserto from "./objetos/conserto.webp"
import faxina from "./objetos/faxina.webp"
import festa from "./objetos/festa.webp"
import frete from "./objetos/frete.webp"
import usado from "./objetos/usado.webp"

export type Atalho = Readonly<{
  id: string
  rotulo: string
  imagem: string
  destino: string
  pergunta: string
}>

const negocios = (categoria: string) => `/negocios?categoria=${categoria}`

export const ATALHOS: readonly Atalho[] = [
  {
    id: "aparelho",
    rotulo: "Aparelhos e ar",
    imagem: aparelho,
    destino: negocios("assistencia_tecnica"),
    pergunta: "Alguém indica quem cuida de aparelhos e ar?",
  },
  {
    id: "conserto",
    rotulo: "Conserto em casa",
    imagem: conserto,
    destino: negocios("casa_e_reformas"),
    pergunta: "Alguém indica quem conserta em casa?",
  },
  {
    id: "faxina",
    rotulo: "Faxina e limpeza",
    imagem: faxina,
    destino: `${negocios("casa_e_reformas")}&q=faxina`,
    pergunta: "Alguém indica quem faz faxina e limpeza?",
  },
  {
    id: "comida",
    rotulo: "Bolo, lanche, marmita",
    imagem: comida,
    destino: negocios("alimentacao"),
    pergunta: "Alguém indica quem faz bolo, lanche e marmita?",
  },
  {
    id: "usado",
    rotulo: "Comprar usado",
    imagem: usado,
    destino: "/comunidade?aba=desapegos",
    pergunta: "Alguém está vendendo algo usado?",
  },
  {
    id: "frete",
    rotulo: "Frete e mudança",
    imagem: frete,
    destino: negocios("mudanca_e_transporte"),
    pergunta: "Alguém indica quem faz frete e mudança?",
  },
  {
    id: "festa",
    rotulo: "Festa",
    imagem: festa,
    destino: negocios("eventos_e_festas"),
    pergunta: "Alguém indica quem ajuda na festa?",
  },
  {
    id: "beleza",
    rotulo: "Cabelo e unhas",
    imagem: beleza,
    destino: negocios("beleza"),
    pergunta: "Alguém indica quem cuida de cabelo e unhas?",
  },
]
