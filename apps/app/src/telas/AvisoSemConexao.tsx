import { Icon, TEXTOS } from "@/src/ds"
import { useConectado } from "@/src/sessao/rede"

export function AvisoSemConexao() {
  const conectado = useConectado()
  if (conectado) return null
  return (
    <div
      role="status"
      className="relative z-30 flex min-h-9 items-center justify-center gap-2 bg-foreground px-4 py-2 text-center text-corpo-p font-medium text-background"
    >
      <Icon name="cloud_off" />
      {TEXTOS.fila.offline}
    </div>
  )
}
