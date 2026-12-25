/**
 * O que o app adianta enquanto a pessoa escreve: o assunto provável e a palavra
 * que vale buscar. Tudo sai do texto, no aparelho; sem reconhecer, não chuta.
 */

const limpo = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

export const COMECOS_DA_PERGUNTA = [
  "Alguém indica ",
  "Procuro ",
  "Onde encontro ",
  "Quanto custa ",
  "Como funciona ",
] as const

/** Os oito assuntos do servidor, na ordem em que valem: o primeiro que casar ganha. */
const ASSUNTOS: readonly (readonly [string, RegExp])[] = [
  [
    "educacao",
    /escola|creche|\bbaba\b|filh[oa]|crianca|bebe|reforco|professor|matricula|faculdade|\bcurso/,
  ],
  [
    "saude_bem_estar",
    /medic|pediatr|dentista|hospital|clinica|plano de saude|exame|vacina|farmacia|fisio|psicolog|consulta|remedio|veterinari/,
  ],
  [
    "alimentacao",
    /\bbolos?\b|salgad|\bdoces?\b|lanch|marmit|pizza|hamburg|comida|almoc|jantar|restaurante|padaria|mercado|feira|acougue/,
  ],
  [
    "transporte",
    /\bfrete|transportadora|\bvan\b|motorista|aeroporto|mecanic|oficina|guincho|\bcarro|\bmoto\b|onibus|detran/,
  ],
  ["moradia", /alug|imovel|corretor|apartamento|vistoria|\bbairro|mudan[cs]a|portaria|sindic/],
  ["esporte_lazer", /academia|musculacao|natacao|futebol|\bvolei|passeio|\bpraia|parque|bicicl/],
  [
    "servicos_locais",
    /\bar\b|ar ?-?condicionad|\bsplit|geladeira|maquina de lavar|fogao|faxin|limpeza|diarista|eletric|encana|chuveiro|vaza|entup|pedreir|pint(or|ar|ura)|reforma|chaveir|marceneir|mont(ador|ar)|costur|internet|jardin|dedetiz|\bgas\b|movel|moveis|conserta/,
  ],
]

/** Id do assunto provável; vazio quando ainda não dá para saber. */
export function assuntoSugerido(texto: string): string {
  const base = limpo(texto)
  return ASSUNTOS.find(([, regra]) => regra.test(base))?.[0] ?? ""
}

/** "Procuro berço": quem escreve quer comprar ou achar uma coisa. */
export function ehPedido(texto: string): boolean {
  return /^\s*procuro(\s|$)/i.test(texto)
}

/** O nome do serviço como os negócios o escrevem. */
const SERVICOS: readonly (readonly [string, RegExp])[] = [
  ["ar condicionado", /\bar\b ?-?(condicionad)|\bsplit/],
  ["eletric", /eletric|chuveiro|tomada/],
  ["encanador", /encana|vazament|entup|desentup/],
  ["pintor", /\bpint(or|ar|ura)/],
  ["pedreiro", /pedreir|reforma/],
  ["marceneiro", /marceneir|movel planejad|moveis planejad/],
  ["montador", /mont(ador|ar)/],
  ["chaveiro", /chaveir/],
  ["costura", /costur|bainha/],
  ["diarista", /diarista|faxin/],
  ["pediatra", /pediatr/],
  ["dentista", /dentista|ortodont/],
  ["fisioterapia", /fisio/],
  ["psicolog", /psicolog/],
  ["veterinari", /veterinari/],
  ["pet", /banho e tosa|pet ?shop/],
  ["mecanic", /mecanic|oficina/],
  ["guincho", /guincho|reboque/],
  ["frete", /\bfrete|transportadora/],
  ["academia", /academia|musculacao/],
  ["bolo", /\bbolos?\b/],
  ["salgad", /salgad/],
  ["pizza", /pizza/],
  ["marmita", /marmit/],
  ["manicure", /manicure|unha/],
  ["cabeleireir", /cabeleireir|cortar? o? ?cabelo/],
  ["lavar", /maquina de lavar/],
]

/** Palavra para achar quem resolve; vazia quando o texto não fala de um serviço conhecido. */
export function servicoDaPergunta(texto: string): string {
  if (ehPedido(texto)) return ""
  const base = limpo(texto)
  return SERVICOS.find(([, regra]) => regra.test(base))?.[0] ?? ""
}

const COMUNS = new Set(
  "alguem algum alguma procuro procura preciso quero comprar para pelo pela usado usada barato bom boa estado novo nova uma uns umas com sem perto aqui familia".split(
    " ",
  ),
)

/** A primeira palavra que diz o que é a coisa: "Procuro berço usado" vira "berço". */
export function coisaDoTexto(texto: string): string {
  const palavras = texto.match(/[\p{L}]{3,}/gu) ?? []
  return palavras.find((palavra) => !COMUNS.has(limpo(palavra))) ?? ""
}

/** A última palavra escrita que pode ser nome de negócio; vazia quando é curta ou comum. */
export function ultimaPalavra(texto: string): string {
  const palavra = (texto.match(/[\p{L}\p{N}]+/gu) ?? []).at(-1) ?? ""
  return palavra.length < 4 || COMUNS.has(limpo(palavra)) ? "" : palavra
}

/** O servidor busca por semelhança; aqui só fica o que traz mesmo a palavra. */
export function falaDe(nome: string, termo: string): boolean {
  const raiz = limpo(termo).replace(/[^a-z0-9]/g, "")
  return (
    raiz !== "" &&
    limpo(nome)
      .replace(/[^a-z0-9]/g, "")
      .includes(raiz)
  )
}
