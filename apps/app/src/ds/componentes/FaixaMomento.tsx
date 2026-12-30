import { Botao } from "./Botao"
import { BotaoIcone } from "./BotaoIcone"
import { Icon, type NomeIcone } from "./Icon"

/** O assunto da época, de borda a borda: três caminhos diretos e a pergunta já escrita. */
export function FaixaMomento({
  titulo,
  texto,
  servicos,
  onPerguntar,
  onDesapegar,
  onFechar,
}: {
  titulo: string
  texto: string
  servicos: readonly Readonly<{
    nome: string
    imagem?: string
    icone?: NomeIcone
    onAbrir: () => void
  }>[]
  onPerguntar: () => void
  onDesapegar?: (() => void) | undefined
  onFechar: () => void
}) {
  return (
    <section aria-label={titulo} className="mt-6 bg-secondary px-4 py-6 text-secondary-foreground">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="disp text-titulo-1 leading-9 font-bold text-balance wrap-break-word">
            {titulo}
          </h2>
          <p className="mt-1 text-corpo-p text-pretty">{texto}</p>
        </div>
        <BotaoIcone
          icone="close"
          rotulo={`Tirar ${titulo}`}
          className="-mt-1 -mr-3 text-secondary-foreground"
          onClick={onFechar}
        />
      </div>
      <div className="@container mt-4">
        <div className="grid max-w-xl grid-cols-2 gap-2 @min-[14rem]:grid-cols-3">
          {servicos.map((servico) => (
            <button
              key={servico.nome}
              type="button"
              onClick={servico.onAbrir}
              className="toque flex min-w-0 flex-col rounded-folha text-center"
            >
              <span className="block aspect-square w-full overflow-hidden rounded-folha bg-cena text-ceu">
                {servico.imagem ? (
                  <img
                    src={servico.imagem}
                    alt=""
                    draggable={false}
                    className="size-full scale-110 object-cover"
                  />
                ) : (
                  <span className="grid size-full place-items-center">
                    <Icon name={servico.icone ?? "storefront"} fill className="size-10" />
                  </span>
                )}
              </span>
              <span className="mt-2 block w-full text-corpo-p font-semibold text-balance wrap-break-word">
                {servico.nome}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1">
        <Botao icone="forum" onClick={onPerguntar}>
          Perguntar às famílias
        </Botao>
        {onDesapegar && (
          <Botao variante="texto" className="text-secondary-foreground" onClick={onDesapegar}>
            Anunciar um desapego
          </Botao>
        )}
      </div>
    </section>
  )
}
