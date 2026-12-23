import type { SecaoClube } from "@/app/store"
import { TelaCardapio, TelaMensalidade } from "./cantina"
import { TelaInicio } from "./inicio"
import { TelaMais } from "./mais"
import { TelaAgenda, TelaAvisos } from "./programacao"
import { TelaConvidar, TelaEspaco, TelaReservar, TelaReservas } from "./reservas"
import { TelaCarteirinha, TelaEntrar, TelaFalarClube, TelaFamilia } from "./vinculo"

const TELAS: Record<SecaoClube, (p: { alvo?: string }) => React.ReactNode> = {
  inicio: TelaInicio,
  reservar: TelaReservar,
  espaco: TelaEspaco,
  reservas: TelaReservas,
  convidar: TelaConvidar,
  agenda: TelaAgenda,
  cardapio: TelaCardapio,
  mensalidade: TelaMensalidade,
  mais: TelaMais,
  avisos: TelaAvisos,
  carteirinha: TelaCarteirinha,
  familia: TelaFamilia,
  falar: TelaFalarClube,
  entrar: TelaEntrar,
}
export function TelaClube({ id, alvo }: { id: SecaoClube; alvo?: string }) {
  const T = TELAS[id] || TelaInicio
  return <T alvo={alvo} />
}
