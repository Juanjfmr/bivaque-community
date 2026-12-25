import type { StatusDaVerificacao } from "@/src/entrada/servidor"

export type Nivel = 0 | 1 | 2

export type SituacaoDaVerificacao = Readonly<{
  nivel: Nivel
  titulo: string
  texto: string
  /** O que a pessoa faz em seguida; `null` quando a conta já está completa. */
  proximoPasso: string | null
  /**
   * Qual formulário de CPF ou documento o próximo passo pede. O e-mail funcional
   * não entra aqui: vale para todo nível 1, inclusive com documento em análise.
   */
  acao: "nenhuma" | "cpf" | "documento" | "aguardar"
}>

/**
 * Traduz o nível 0/1/2 e a situação do documento no que a pessoa lê. Sem
 * porcentagem, contagem ou selo: só o estado real e o próximo passo.
 */
export function situacaoDaVerificacao(
  nivel: Nivel,
  documento: StatusDaVerificacao["documento"],
): SituacaoDaVerificacao {
  if (nivel === 2) {
    return {
      nivel,
      titulo: "Conta confirmada",
      texto:
        "Seu vínculo e sua confirmação estão aprovados. Você pode usar todos os recursos do Bivaque.",
      proximoPasso: null,
      acao: "nenhuma",
    }
  }
  if (nivel === 1) {
    if (documento === "in_review") {
      return {
        nivel,
        titulo: "CPF confirmado",
        texto: "Seu documento está em análise. A equipe confere e você recebe um aviso.",
        proximoPasso: "Aguarde a análise ou confirme agora pelo e-mail funcional.",
        acao: "aguardar",
      }
    }
    if (documento === "needs_replacement") {
      return {
        nivel,
        titulo: "CPF confirmado",
        texto: "Seu documento foi recusado. O acesso atual continua valendo.",
        proximoPasso:
          "Confirme pelo e-mail funcional ou envie outro documento para liberar todas as ações.",
        acao: "documento",
      }
    }
    return {
      nivel,
      titulo: "CPF confirmado",
      texto: "Falta confirmar sua conta para liberar todas as ações.",
      proximoPasso:
        "Confirme pelo e-mail funcional ou envie um documento para anunciar, conversar em particular e convidar familiares.",
      acao: "documento",
    }
  }
  return {
    nivel,
    titulo: "Vínculo não confirmado",
    texto: "Sua conta ainda não confirmou o vínculo militar.",
    proximoPasso: "Confirme seu CPF ou envie um documento.",
    acao: "cpf",
  }
}

export function nivelValido(valor: unknown): valor is Nivel {
  return valor === 0 || valor === 1 || valor === 2
}

export const LIMITE_DO_DOCUMENTO = 10 * 1024 * 1024
const TIPOS_DO_DOCUMENTO = ["application/pdf", "image/jpeg", "image/png"]

/** Confere os dois dígitos verificadores do CPF sem sair do aparelho. */
export function cpfValidoNaConta(entrada: string): boolean {
  const digitos = entrada.replace(/\D/g, "")
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false
  const numeros = [...digitos].map(Number)
  const verificador = (tamanho: number): number => {
    let soma = 0
    for (let i = 0; i < tamanho; i++) soma += (numeros[i] ?? 0) * (tamanho + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return verificador(9) === numeros[9] && verificador(10) === numeros[10]
}

/** Mostra o CPF só com a máscara; o campo nunca guarda o número cru. */
export function mascararCpfNaConta(entrada: string): string {
  const digitos = entrada.replace(/\D/g, "").slice(0, 11)
  return digitos
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2")
}

/** Recusa imediata do arquivo antes do envio; o servidor continua sendo quem decide. */
export function erroDoArquivoDeDocumento(arquivo: File | undefined): string | null {
  if (arquivo === undefined) return "Escolha um arquivo para enviar."
  if (arquivo.size === 0) return "O arquivo está vazio. Escolha outro."
  if (arquivo.size > LIMITE_DO_DOCUMENTO) return "Escolha um arquivo de até 10 MB."
  if (!TIPOS_DO_DOCUMENTO.includes(arquivo.type)) {
    return "Formato inválido. Envie um PDF, JPEG ou PNG."
  }
  return null
}
