import { useNavigate } from "@tanstack/react-router"
import { iconeDoAviso } from "@/src/avisos/icone"
import { AreaToque, Icon } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { itensDoAgora, useAgora, useVerItemDoAgora } from "@/src/voce/agora"

/** Só o que pede uma ação; sem nada pendente, ou sem leitura, a seção não aparece. */
export function ParaVoceAgora({ className }: { className?: string }) {
  const navegar = useNavigate()
  const ver = useVerItemDoAgora()
  const itens = itensDoAgora(useAgora().data ?? [])
  if (itens.length === 0) return null
  return (
    <section aria-labelledby="titulo-agora" className={cn("min-w-0", className)}>
      <h2 id="titulo-agora" className="disp text-titulo-3">
        Para você agora
      </h2>
      <div className="pt-1">
        {itens.map(({ aviso, titulo, texto, destino }) => (
          <AreaToque
            key={aviso.id}
            className="flex items-center gap-3 py-3"
            onClick={() => {
              ver(aviso)
              void navegar({ href: destino.caminho })
            }}
          >
            <span className="grid size-14 flex-none place-items-center rounded-grande bg-ceu text-ceu-foreground">
              <Icon name={iconeDoAviso(aviso)} fill />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-corpo font-semibold wrap-break-word">{titulo}</b>
              <span className="line-clamp-2 text-corpo-p text-muted-foreground wrap-break-word">
                {texto}
              </span>
            </span>
            <Icon name="chevron_right" className="flex-none text-muted-foreground" />
          </AreaToque>
        ))}
      </div>
    </section>
  )
}
