import type { Negocio } from "@/lib/dados/negocios"

/* A mensagem que a pessoa manda ao negócio. Onde a página não informa preço, agenda ou
   endereço, o app ajuda a perguntar isso em vez de mostrar campo vazio. */
export type Duvida = Readonly<{ id: string; rotulo: string; frase: string }>

const VAI_ATE = new Set(["casa_e_reformas", "assistencia_tecnica"])
const TEM_DATA = new Set(["mudanca_e_transporte", "eventos_e_festas", "beleza"])
const TEM_LOJA = new Set([
  "alimentacao",
  "saude_e_bem_estar",
  "pets",
  "automotivo",
  "educacao_e_aulas",
  "eventos_e_festas",
])

/** Quem tem porta aberta "fecha"; quem vai até a casa "não atende". */
export function atendeEmLoja(categoria: string): boolean {
  return TEM_LOJA.has(categoria)
}

/** Só entra a dúvida que a página ainda não responde. */
export function duvidasDoNegocio(
  negocio: Pick<Negocio, "categoria" | "horario" | "bairros" | "modos" | "pagamentos">,
): readonly Duvida[] {
  const { categoria } = negocio
  const comida = categoria === "alimentacao"
  const vaiAte = VAI_ATE.has(categoria)
  const loja = TEM_LOJA.has(categoria)
  const duvidas: (Duvida | false)[] = [
    comida
      ? { id: "preco", rotulo: "Preços", frase: "Pode me mandar as opções e os preços?" }
      : vaiAte
        ? { id: "preco", rotulo: "Orçamento", frase: "Como funciona o orçamento?" }
        : { id: "preco", rotulo: "Preços", frase: "Quanto custa?" },
    vaiAte && { id: "quando", rotulo: "Quando pode vir", frase: "Qual o próximo dia livre?" },
    TEM_DATA.has(categoria) && {
      id: "quando",
      rotulo: "Datas livres",
      frase: "Quais datas você tem livres?",
    },
    comida &&
      !negocio.modos.includes("entrega") && {
        id: "entrega",
        rotulo: "Faz entrega",
        frase: "Você faz entrega?",
      },
    !loja &&
      negocio.bairros.length === 0 && {
        id: "bairro",
        rotulo: "Onde atende",
        frase: "Em quais bairros você atende?",
      },
    loja &&
      (negocio.horario ?? "").trim() === "" && {
        id: "horario",
        rotulo: "Horário",
        frase: "Que dias e horários vocês atendem?",
      },
    loja && { id: "endereco", rotulo: "Endereço", frase: "Qual é o endereço?" },
    negocio.pagamentos.length === 0 && {
      id: "pagamento",
      rotulo: "Pix ou cartão",
      frase: "Aceita Pix ou cartão?",
    },
    vaiAte &&
      !negocio.modos.includes("garantia") && {
        id: "garantia",
        rotulo: "Garantia",
        frase: "O serviço tem garantia?",
      },
  ]
  return duvidas.filter((duvida) => duvida !== false)
}

const minuscula = (texto: string) =>
  /^\p{Lu}{2}/u.test(texto) ? texto : texto.charAt(0).toLowerCase() + texto.slice(1)

const juntar = (itens: readonly string[]) =>
  itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`

export function escreverMensagem(servicos: readonly string[], duvidas: readonly Duvida[]): string {
  return [
    "Oi! Vi seu contato no Bivaque.",
    servicos.length > 0 ? `Quero saber sobre ${juntar(servicos.map(minuscula))}.` : "",
    ...duvidas.map((duvida) => duvida.frase),
  ]
    .filter((parte) => parte !== "")
    .join(" ")
}
