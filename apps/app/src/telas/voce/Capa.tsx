import { Avatar, CenaRua, Icon } from "@/src/ds"
import { iniciaisDoNome } from "@/src/voce/formato"

/** O topo da aba Você e do perfil de outra pessoa: capa, foto ou iniciais com o selo, nome e linha. */
export function Capa({
  nome,
  semNome,
  foto,
  confirmada,
  linha,
}: {
  nome: string
  /** o título quando o servidor não dá o nome */
  semNome: string
  foto?: string | undefined
  confirmada: boolean
  /** cidade e situação da conta, já em uma frase */
  linha: string
}) {
  return (
    <>
      <CenaRua viva={false} className="h-34" />
      <div className="px-4">
        <span className="relative -mt-10 block w-fit rounded-pilula ring-4 ring-background">
          <Avatar
            {...(foto === undefined ? {} : { foto })}
            iniciais={iniciaisDoNome(nome)}
            tamanho="g"
            nome={nome}
          />
          {confirmada && (
            <span className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-pilula bg-background text-primary">
              <Icon name="verified" fill className="text-titulo-3" />
            </span>
          )}
        </span>
        <h1 className="disp mt-3 text-titulo-1 wrap-break-word outline-hidden">
          {nome === "" ? semNome : nome}
        </h1>
        {linha !== "" && (
          <p className="mt-1 text-corpo text-muted-foreground wrap-break-word">{linha}</p>
        )}
      </div>
    </>
  )
}
