/**
 * Endereços da entrada antiga e seu destino na entrada enxuta ou na Início.
 * `documento` fica de fora: o contrato mantém a tela de documento e seus
 * caminhos de estado (análise, recusa, convite), então o endereço continua
 * válido e não é reescrito para Vínculo.
 */
export const ESTADOS_ANTIGOS_DA_ENTRADA: Readonly<Record<string, string>> = {
  negocio: "inicio",
  "negocio-formulario": "inicio",
  "negocio-interesse": "inicio",
  "sugestoes-grupos": "grupos",
  "previa-cidade": "cidade",
  interesses: "grupos",
  combinado: "inicio",
  avisos: "inicio",
  aceite: "conta",
  cpf: "vinculo",
  nome: "vinculo",
  verificacao: "vinculo",
  email: "conta",
  codigo: "conta",
  porta: "conta",
}

export function estadoCanonicoDaEntrada(estado: string): string {
  return Object.hasOwn(ESTADOS_ANTIGOS_DA_ENTRADA, estado)
    ? (ESTADOS_ANTIGOS_DA_ENTRADA[estado] ?? estado)
    : estado
}
