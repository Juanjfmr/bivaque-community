import { CARTAO, PAGINA } from "./estilos"

export default function CarregandoPainel() {
  return (
    <div className={PAGINA} role="status" aria-busy="true">
      <p className="text-sm text-muted">Carregando…</p>
      {[1, 2, 3].map((n) => (
        <div key={n} aria-hidden="true" className={`${CARTAO} h-24`} />
      ))}
    </div>
  )
}
