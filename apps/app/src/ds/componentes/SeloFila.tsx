import { Etiqueta } from "./Etiqueta"

/** Publicação feita sem conexão: aparece até a internet voltar. */
export function SeloFila({ compacto, className }: { compacto?: boolean; className?: string }) {
  return (
    <Etiqueta tom="contorno" icone="cloud_off" {...(className ? { className } : {})}>
      {compacto ? "Esperando internet" : "Sai quando a internet voltar"}
    </Etiqueta>
  )
}
