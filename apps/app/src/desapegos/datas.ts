import { rotuloDeData } from "@/lib/formato"

/** Datas de calendário `AAAA-MM-DD` (sem hora) e a leitura de disponibilidade. */

export function dataDeCalendarioValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const data = new Date(`${valor}T00:00:00.000Z`)
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(valor)
}

/** O dia local como o aparelho mostra; é a régua para "data passada". */
export function hojeEmDataLocal(agora: Date = new Date()): string {
  const ano = agora.getFullYear()
  const mes = String(agora.getMonth() + 1).padStart(2, "0")
  const dia = String(agora.getDate()).padStart(2, "0")
  return `${ano}-${mes}-${dia}`
}

/**
 * Como o detalhe mostra o prazo de disponibilidade: sem data é "A combinar";
 * data que já passou mostra "Prazo encerrado" sem mudar o estado do anúncio.
 */
export function rotuloDaDisponibilidade(
  disponivelAte: string | null,
  hoje: string = hojeEmDataLocal(),
): string {
  if (disponivelAte === null) return "A combinar"
  const data = disponivelAte.trim()
  if (!dataDeCalendarioValida(data)) return "A combinar"
  if (data < hoje) return "Prazo encerrado"
  return `Até ${rotuloDeData(data)}`
}
