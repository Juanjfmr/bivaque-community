/**
 * Acervo editorial do Bivaque (estilo Nanquim + Aquarela/Guache Editorial).
 *
 * Resolve capas de cidade/estado (com fallback nacional universal), áreas da
 * comunidade e ilustrações de categoria para Negócios e Desapegos sem foto.
 *
 * Regra de expansão futura: para adicionar uma cidade ou UF, basta subir o
 * `.webp` em `public/editorial/cidades/` e registrar a chave normalizada aqui.
 */

export type PapelDaCidade = "inicio" | "guia"

export type ArteEditorial = Readonly<{
  src: string
  alt: string
}>

function normalizarChave(valor: string | null | undefined): string {
  if (!valor) return ""
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
}

const CAPA_NACIONAL: ArteEditorial = {
  src: "/editorial/cidades/nacional.webp",
  alt: "Praça brasileira arborizada com coreto e famílias convivendo",
}

const CAPAS_POR_CIDADE: Readonly<Record<string, Partial<Record<PapelDaCidade, ArteEditorial>>>> = {
  manaus: {
    inicio: {
      src: "/editorial/cidades/manaus-inicio.webp",
      alt: "Largo de São Sebastião e Teatro Amazonas em aquarela e nanquim",
    },
    guia: {
      src: "/editorial/cidades/manaus-guia.webp",
      alt: "Orla da Ponta Negra com vista para a Ponte Rio Negro em aquarela e nanquim",
    },
  },
}

/**
 * Resolve a capa editorial da cidade para Início ou Guia.
 * Cidades sem arte específica caem sempre na capa nacional universal.
 */
export function capaDaCidade(
  cidade: string | null | undefined,
  papel: PapelDaCidade = "inicio",
): ArteEditorial {
  const chave = normalizarChave(cidade)
  const especifica = CAPAS_POR_CIDADE[chave]
  return especifica?.[papel] ?? especifica?.inicio ?? CAPA_NACIONAL
}

export const CAPAS_DE_AREA = {
  indicacoes: {
    src: "/editorial/areas/indicacoes.webp",
    alt: "Vizinhos trocando indicações em mesa de café sob pergolado ensolarado",
  },
  grupos: {
    src: "/editorial/areas/grupos.webp",
    alt: "Vizinhos reunidos em um quintal brasileiro sob pergolado tomando café",
  },
  encontros: {
    src: "/editorial/areas/encontros.webp",
    alt: "Famílias reunidas em piquenique de parque ao ar livre",
  },
} as const satisfies Record<string, ArteEditorial>

const CAPAS_DE_NEGOCIO: Readonly<Record<string, ArteEditorial> & { imoveis: ArteEditorial }> = {
  alimentacao: {
    src: "/editorial/negocios/alimentacao.webp",
    alt: "Balcão acolhedor de padaria e comida caseira brasileira",
  },
  casa_e_reformas: {
    src: "/editorial/negocios/casa_e_reformas.webp",
    alt: "Cômodo iluminado em reforma com escada, tintas e ferramentas",
  },
  assistencia_tecnica: {
    src: "/editorial/negocios/assistencia_tecnica.webp",
    alt: "Bancada organizada de assistência técnica e reparo de eletrônicos",
  },
  mudanca_e_transporte: {
    src: "/editorial/negocios/mudanca_e_transporte.webp",
    alt: "Caminhão de mudança em rua arborizada com caixas e móveis embalados",
  },
  imoveis: {
    src: "/editorial/negocios/imoveis.webp",
    alt: "Rua residencial brasileira com casa de varanda e prédio baixo arborizado",
  },
  documentacao_e_financas: {
    src: "/editorial/negocios/documentacao_e_financas.webp",
    alt: "Escrivaninha organizada com pastas, caderno aberto e luminária",
  },
  saude_e_bem_estar: {
    src: "/editorial/negocios/saude_e_bem_estar.webp",
    alt: "Consultório iluminado e acolhedor com plantas e estetoscópio",
  },
  beleza: {
    src: "/editorial/negocios/beleza.webp",
    alt: "Estúdio de beleza iluminado com espelho redondo e bancada de madeira",
  },
  educacao_e_aulas: {
    src: "/editorial/negocios/educacao_e_aulas.webp",
    alt: "Canto de estudos com livros, caderno aberto, globo e violão",
  },
  automotivo: {
    src: "/editorial/negocios/automotivo.webp",
    alt: "Oficina mecânica de bairro limpa e iluminada atendendo carro de passeio",
  },
  eventos_e_festas: {
    src: "/editorial/negocios/eventos_e_festas.webp",
    alt: "Festa no quintal com bandeirinhas, mesa posta, bolo e docinhos",
  },
  pets: {
    src: "/editorial/negocios/pets.webp",
    alt: "Espaço acolhedor de cuidados para pets com cachorro e gato brincando",
  },
}

const CAPAS_DE_DESAPEGO: Readonly<Record<string, ArteEditorial> & { outros: ArteEditorial }> = {
  casa_moveis: {
    src: "/editorial/desapegos/casa_moveis.webp",
    alt: "Poltrona de madeira, abajur e móveis bem cuidados em sala iluminada",
  },
  eletronicos: {
    src: "/editorial/desapegos/eletronicos.webp",
    alt: "Notebook, câmera, tablet e fones organizados sobre mesa de madeira",
  },
  esporte: {
    src: "/editorial/desapegos/esporte.webp",
    alt: "Bicicleta, raquetes, bola e tapete de exercícios em varanda ensolarada",
  },
  infantil: {
    src: "/editorial/desapegos/infantil.webp",
    alt: "Carrinho de bebê, cavalinho de madeira, livros e brinquedos infantis",
  },
  veiculos: {
    src: "/editorial/desapegos/veiculos.webp",
    alt: "Carro compacto, scooter e bicicleta estacionados em rua arborizada",
  },
  outros: {
    src: "/editorial/desapegos/outros.webp",
    alt: "Mesa de varanda com objetos variados, livros, cerâmicas e vitrola",
  },
}

/** Fallback ilustrado para negócios sem foto real (cobre todas as 12 categorias do banco). */
export function capaDoNegocio(categoria: string | null | undefined): ArteEditorial {
  const chave = normalizarChave(categoria)
  return (Object.hasOwn(CAPAS_DE_NEGOCIO, chave) ? CAPAS_DE_NEGOCIO[chave] : null) ?? CAPA_NACIONAL
}

/** Fallback ilustrado para anúncios do Mercado (Desapegos por categoria ou Imóveis). */
export function capaDoAnuncio(tipo: "item" | "property", categoria?: string | null): ArteEditorial {
  if (tipo === "property") return CAPAS_DE_NEGOCIO.imoveis
  const chave = normalizarChave(categoria)
  return (
    (Object.hasOwn(CAPAS_DE_DESAPEGO, chave) ? CAPAS_DE_DESAPEGO[chave] : null) ??
    CAPAS_DE_DESAPEGO.outros
  )
}
