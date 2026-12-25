import { cpfValido, type Progresso } from "./estrutura/fluxo"
import { consultarCpf, type EntradaDoProvisionamento, FalhaDaEntrada } from "./servidor"

export function passoDaJornada(progresso: Progresso) {
  if (progresso.etapa === "grupos" || progresso.etapa === "inicio") return "pronto"
  if (progresso.aceitePendente) return "aceite"
  if (progresso.convite) return "chave"
  if (progresso.verificacao === "documento-em-analise") return "analise"
  if (progresso.verificacao === "documento-indisponivel" && progresso.etapa !== "conta") {
    return "analise"
  }
  if (progresso.verificacao !== "confirmada") {
    return progresso.etapa === "conta" ? "vinculo" : "cpf"
  }
  if (!progresso.cidadeIbge) return "cidade"
  // O nome é a última tela e conclui a entrada, mesmo quando já veio preenchido.
  return momentoRespondido(progresso) ? "nome" : "momento"
}

function momentoRespondido({ momento, dataChegada, dataSaida, destinoIbge }: Progresso): boolean {
  if (momento === "chegando") return dataChegada !== null
  if (momento === "saindo") return dataSaida !== null && destinoIbge !== null
  return momento === "morando"
}

export async function confirmarCpf(valor: string) {
  if (!cpfValido(valor)) throw new FalhaDaEntrada("cpf-invalido", 400)
  return consultarCpf(valor.replace(/\D/g, ""))
}

const MOMENTOS = { chegando: "arriving", morando: "resident", saindo: "leaving" } as const

export function dadosParaProvisionar(progresso: Progresso): EntradaDoProvisionamento {
  return {
    ibgeCode: progresso.cidadeIbge ?? "",
    displayName: [progresso.nome?.nome, progresso.nome?.sobrenome].filter(Boolean).join(" "),
    ...(progresso.bairro && progresso.momento === "morando"
      ? { neighborhood: progresso.bairro }
      : {}),
    ...(progresso.momento ? { moment: MOMENTOS[progresso.momento] } : {}),
    ...(progresso.dataChegada ? { arrivalDate: progresso.dataChegada } : {}),
    ...(progresso.dataSaida ? { departureDate: progresso.dataSaida } : {}),
    ...(progresso.destinoIbge ? { destinationIbgeCode: progresso.destinoIbge } : {}),
  }
}
