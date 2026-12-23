import {
  apagarRecente as apagarNoAparelho,
  lerRecentes as lerNoAparelho,
  limparRecentes as limparNoAparelho,
  registrarRecente as registrarNoAparelho,
} from "./recentes"
import { caminhoDaBusca, termoAceito } from "./termo-url"

/** Espera curta ao digitar antes de consultar a cidade. */
export const ESPERA_DA_BUSCA_MS = 300

export type EstadoDaBusca = Readonly<{
  texto: string
  termo: string
  recentes: readonly string[]
}>

export type RelogioDaBusca = Readonly<{
  agendar: (tarefa: () => void, ms: number) => unknown
  cancelar: (marca: unknown) => void
}>

const RELOGIO_PADRAO: RelogioDaBusca = {
  agendar: (tarefa, ms) => setTimeout(tarefa, ms),
  cancelar: (marca) => clearTimeout(marca as ReturnType<typeof setTimeout>),
}

export type DependenciasDoFluxoDaBusca = Readonly<{
  termoInicial: string
  escopo: () => string
  navegar: (destino: string) => void
  relogio?: RelogioDaBusca
  armazenamento?: () => Storage | null | undefined
}>

/** O termo cujos resultados ainda correspondem ao texto que está no campo. */
export function termoEmTela(texto: string, termo: string): string {
  const aceito = termoAceito(texto) ?? ""
  return aceito === termo && termo !== "" ? termo : ""
}

/** Depois de apagar um recente, o foco vai ao próximo botão ou, no fim, ao campo. */
export function focoAposApagar(indice: number, totalDeItens: number): "proximo" | "campo" {
  return indice >= 0 && indice < totalDeItens - 1 ? "proximo" : "campo"
}

/**
 * Fluxo da Busca sem React: texto, espera, termo efetivo, URL e recentes.
 * O componente assina o estado; o teste controla relógio e navegação.
 */
export class FluxoDaBusca {
  private readonly deps: DependenciasDoFluxoDaBusca
  private readonly relogio: RelogioDaBusca
  private readonly ouvintes = new Set<() => void>()
  private texto: string
  private termo: string
  private recentes: string[] = []
  private escopoDosRecentes = ""
  private estadoAtual: EstadoDaBusca
  private temporizador: unknown = null
  private esperando = false
  private ultimoDestino: string | null = null

  constructor(deps: DependenciasDoFluxoDaBusca) {
    this.deps = deps
    this.relogio = deps.relogio ?? RELOGIO_PADRAO
    this.texto = deps.termoInicial
    this.termo = deps.termoInicial
    this.estadoAtual = { texto: this.texto, termo: this.termo, recentes: [] }
    this.sincronizarRecentes()
    this.estadoAtual = this.montarEstado()
  }

  private montarEstado(): EstadoDaBusca {
    return { texto: this.texto, termo: this.termo, recentes: this.recentes }
  }

  private sincronizarRecentes(): void {
    const escopo = this.deps.escopo()
    if (this.escopoDosRecentes === escopo) return
    this.escopoDosRecentes = escopo
    this.recentes = lerNoAparelho(this.deps.armazenamento?.(), escopo)
  }

  private publicar(): void {
    this.sincronizarRecentes()
    this.estadoAtual = this.montarEstado()
    for (const ouvinte of this.ouvintes) ouvinte()
  }

  readonly inscrever = (ouvinte: () => void): (() => void) => {
    this.ouvintes.add(ouvinte)
    return () => {
      this.ouvintes.delete(ouvinte)
    }
  }

  readonly obterEstado = (): EstadoDaBusca => {
    const escopo = this.deps.escopo()
    if (this.escopoDosRecentes !== escopo) {
      this.sincronizarRecentes()
      this.estadoAtual = this.montarEstado()
    }
    return this.estadoAtual
  }

  private cancelarEspera(): void {
    if (!this.esperando) return
    this.relogio.cancelar(this.temporizador)
    this.temporizador = null
    this.esperando = false
  }

  private navegar(destino: string): void {
    this.ultimoDestino = destino
    this.deps.navegar(destino)
  }

  private registrar(termo: string): void {
    const escopo = this.deps.escopo()
    this.escopoDosRecentes = escopo
    this.recentes = registrarNoAparelho(termo, this.deps.armazenamento?.(), escopo)
  }

  digitar(valor: string): void {
    this.texto = valor
    if (valor.trim() === "") {
      // Limpar o campo limpa tudo na hora: termo, resultados e endereço.
      this.cancelarEspera()
      this.termo = ""
      this.navegar(caminhoDaBusca(""))
      this.publicar()
      return
    }
    this.cancelarEspera()
    const aceito = termoAceito(valor) ?? ""
    this.esperando = true
    this.temporizador = this.relogio.agendar(() => {
      this.esperando = false
      this.temporizador = null
      this.termo = aceito
      this.navegar(caminhoDaBusca(aceito))
      this.publicar()
    }, ESPERA_DA_BUSCA_MS)
    this.publicar()
  }

  enter(): void {
    this.cancelarEspera()
    const aceito = termoAceito(this.texto) ?? ""
    this.termo = aceito
    this.navegar(caminhoDaBusca(aceito))
    if (aceito !== "") this.registrar(aceito)
    this.publicar()
  }

  abrirRecente(recente: string): void {
    this.cancelarEspera()
    this.texto = recente
    const aceito = termoAceito(recente) ?? ""
    this.termo = aceito
    this.navegar(caminhoDaBusca(aceito))
    if (aceito !== "") this.registrar(aceito)
    this.publicar()
  }

  abrirResultado(destino: () => void): void {
    const visivel = termoEmTela(this.texto, this.termo)
    if (visivel !== "") {
      this.registrar(visivel)
      this.publicar()
    }
    destino()
  }

  apagarRecente(recente: string): readonly string[] {
    const escopo = this.deps.escopo()
    this.escopoDosRecentes = escopo
    this.recentes = apagarNoAparelho(recente, this.deps.armazenamento?.(), escopo)
    this.publicar()
    return this.recentes
  }

  limparRecentes(): void {
    const escopo = this.deps.escopo()
    this.escopoDosRecentes = escopo
    limparNoAparelho(this.deps.armazenamento?.(), escopo)
    this.recentes = []
    this.publicar()
  }

  sincronizarUrl(termoNaUrl: string): void {
    const destino = caminhoDaBusca(termoNaUrl)
    if (this.ultimoDestino !== null && this.ultimoDestino === destino) {
      this.ultimoDestino = null
      return
    }
    this.cancelarEspera()
    const mudou = this.texto !== termoNaUrl || this.termo !== termoNaUrl
    this.texto = termoNaUrl
    this.termo = termoNaUrl
    if (mudou) this.publicar()
  }

  destruir(): void {
    this.cancelarEspera()
    this.ouvintes.clear()
  }
}

export function criarFluxoDaBusca(deps: DependenciasDoFluxoDaBusca): FluxoDaBusca {
  return new FluxoDaBusca(deps)
}
