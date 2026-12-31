import { type PreferenciasDeAviso, salvarPreferenciasDeAviso } from "@/lib/dados/avisos"
import {
  type AfiliacaoDaPessoa,
  type ConvitePendente,
  convidarFamiliar,
  desbloquear,
  enviarAvatar,
  type PerfilDaPessoa,
  removerAvatar,
  revogarConvite,
  salvarAfilicao,
  salvarBairro,
  salvarPerfil,
} from "@/lib/dados/voce"
import {
  consultarCpf,
  enviarDocumento,
  FalhaDaEntrada,
  type ResultadoDoCpf,
} from "@/src/entrada/servidor"
import type { GuardaDeEnvio, ResultadoDoEnvio } from "@/src/perguntas/envio"
import type { ClienteDeCache } from "@/src/sessao/cache"
import { sairDaContaNoApp } from "@/src/sessao/sair"
import {
  arquivoDaFotoDaConta,
  bairroParaEnvio,
  bioNormalizada,
  type CamposDoPerfil,
  nomeNormalizado,
} from "./perfil"
import { cpfValidoNaConta } from "./verificacao"

function resultadoOuFalha<T>(
  resultado: ResultadoDoEnvio<T>,
  mensagem: (falha: unknown) => string,
):
  | Readonly<{ tipo: "enviado"; valor: T }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{ tipo: "falha"; mensagem: string }> {
  if (resultado.tipo === "enviado") return { tipo: "enviado", valor: resultado.valor }
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  return { tipo: "falha", mensagem: mensagem(resultado.falha) }
}

/** `undefined`: o bairro não foi gravado neste envio. */
type BairroGravado = string | null | undefined

export type ResultadoDoPerfil =
  | Readonly<{ tipo: "salvo"; perfil: PerfilDaPessoa; bairro: BairroGravado }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{
      tipo: "falha"
      mensagem: string
      perfil: PerfilDaPessoa | null
      bairro: BairroGravado
    }>

/**
 * Salva o perfil, o bairro (só se a pessoa mexeu) e a foto, sob uma trava por
 * conta. Se um passo falhar depois de outro, o que já foi gravado volta junto para o cache e o texto não se
 * perde. A prévia torta é recusada antes de qualquer chamada.
 */
export async function salvarPerfilComGuarda(opcoes: {
  guarda: GuardaDeEnvio
  dados: CamposDoPerfil
  fotoNova: string | undefined
  removerFoto: boolean
  mensagem: (falha: unknown, acao: "perfil" | "bairro" | "foto") => string
}): Promise<ResultadoDoPerfil> {
  const arquivo = opcoes.fotoNova === undefined ? undefined : arquivoDaFotoDaConta(opcoes.fotoNova)
  if (opcoes.fotoNova !== undefined && arquivo === undefined) {
    return {
      tipo: "falha",
      mensagem: "Não foi possível usar a foto. Escolha outra imagem.",
      perfil: null,
      bairro: undefined,
    }
  }
  let perfil: PerfilDaPessoa | null = null
  let bairro: BairroGravado
  let etapa: "perfil" | "bairro" | "foto" = "perfil"
  const resultado = await opcoes.guarda.executar(async () => {
    perfil = await salvarPerfil({
      nome: nomeNormalizado(opcoes.dados.nome),
      bio: bioNormalizada(opcoes.dados.bio),
    })
    etapa = "bairro"
    const pedido = bairroParaEnvio(opcoes.dados.bairro)
    if (pedido !== undefined) bairro = await salvarBairro(pedido)
    etapa = "foto"
    if (arquivo !== undefined) await enviarAvatar(arquivo)
    else if (opcoes.removerFoto) await removerAvatar()
    return perfil
  })
  if (resultado.tipo === "enviado") return { tipo: "salvo", perfil: resultado.valor, bairro }
  if (resultado.tipo === "ignorado") return { tipo: "ignorado" }
  return {
    tipo: "falha",
    mensagem: opcoes.mensagem(resultado.falha, etapa),
    perfil,
    bairro,
  }
}

export async function tentarEnviarConvite(opcoes: {
  guarda: GuardaDeEnvio
  email: string
  mensagem: (falha: unknown) => string
}) {
  const resultado = await opcoes.guarda.executar(() => convidarFamiliar(opcoes.email.trim()))
  return resultadoOuFalha(resultado, opcoes.mensagem)
}

export async function tentarRevogarConvite(opcoes: {
  guarda: GuardaDeEnvio
  id: string
  mensagem: (falha: unknown) => string
}) {
  const resultado = await opcoes.guarda.executar(() => revogarConvite(opcoes.id))
  return resultadoOuFalha(resultado, opcoes.mensagem)
}

export async function tentarSalvarPreferencias(opcoes: {
  guarda: GuardaDeEnvio
  preferencias: PreferenciasDeAviso
  mensagem: (falha: unknown) => string
}) {
  const resultado = await opcoes.guarda.executar(() =>
    salvarPreferenciasDeAviso({
      comments: opcoes.preferencias.comments,
      events: opcoes.preferencias.events,
      productNews: opcoes.preferencias.productNews,
      indications: opcoes.preferencias.indications,
      messages: opcoes.preferencias.messages,
      convites: opcoes.preferencias.convites,
      silencio: opcoes.preferencias.silencio,
      procura: opcoes.preferencias.procura,
      procuraNoCelular: opcoes.preferencias.procuraNoCelular,
      lembretes: opcoes.preferencias.lembretes,
      lembretesNoCelular: opcoes.preferencias.lembretesNoCelular,
      resumoCidade: opcoes.preferencias.resumoCidade,
      channels: opcoes.preferencias.channels,
    }),
  )
  return resultadoOuFalha(resultado, opcoes.mensagem)
}

export async function tentarDesbloquear(opcoes: {
  guarda: GuardaDeEnvio
  id: string
  mensagem: (falha: unknown) => string
}) {
  const resultado = await opcoes.guarda.executar(() => desbloquear(opcoes.id))
  return resultadoOuFalha(resultado, opcoes.mensagem)
}

export async function tentarSalvarAfilicao(opcoes: {
  guarda: GuardaDeEnvio
  dados: AfiliacaoDaPessoa
  mensagem: (falha: unknown) => string
}): Promise<
  | Readonly<{ tipo: "enviado"; valor: AfiliacaoDaPessoa }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{ tipo: "falha"; mensagem: string }>
> {
  const resultado = await opcoes.guarda.executar(() => salvarAfilicao(opcoes.dados))
  return resultadoOuFalha(resultado, opcoes.mensagem)
}

/** A consulta do CPF no Portal: valida no aparelho e manda só os dígitos no corpo. */
async function confirmarCpfNaConta(valor: string): Promise<ResultadoDoCpf> {
  if (!cpfValidoNaConta(valor)) throw new FalhaDaEntrada("cpf-invalido", 400)
  return consultarCpf(valor.replace(/\D/g, ""))
}

export async function tentarConfirmarCpf(opcoes: {
  guarda: GuardaDeEnvio
  cpf: string
  mensagem: (falha: unknown) => string
}): Promise<
  | Readonly<{ tipo: "enviado"; valor: ResultadoDoCpf }>
  | Readonly<{ tipo: "ignorado" }>
  | Readonly<{ tipo: "falha"; mensagem: string }>
> {
  const resultado = await opcoes.guarda.executar(() => confirmarCpfNaConta(opcoes.cpf))
  return resultadoOuFalha(resultado, opcoes.mensagem)
}

export async function tentarEnviarDocumento(opcoes: {
  guarda: GuardaDeEnvio
  arquivo: File
  mensagem: (falha: unknown) => string
}) {
  const resultado = await opcoes.guarda.executar(() => enviarDocumento(opcoes.arquivo))
  return resultadoOuFalha(resultado, opcoes.mensagem)
}

export async function tentarSairDaConta(opcoes: {
  guarda: GuardaDeEnvio
  cliente: ClienteDeCache
  mensagem: (falha: unknown) => string
}) {
  const resultado = await opcoes.guarda.executar(() => sairDaContaNoApp(opcoes.cliente))
  return resultadoOuFalha(resultado, opcoes.mensagem)
}

export type { ConvitePendente }
