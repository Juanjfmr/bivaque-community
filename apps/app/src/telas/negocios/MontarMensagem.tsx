import { useState } from "react"
import type { Negocio } from "@/lib/dados/negocios"
import { Chip, Icon, vibrar } from "@/src/ds"
import { duvidasDoNegocio, escreverMensagem } from "@/src/negocios/mensagem"

const MAX_DE_SERVICOS = 6
/** Título comprido é uma lista de itens, não cabe numa pílula nem na frase. */
const MAX_DO_TITULO = 32

/** O que perguntar ao negócio: a escolha vira a mensagem que vai com o Chamar. */
export function useMensagem(negocio: Negocio) {
  const duvidas = duvidasDoNegocio(negocio)
  const servicos =
    negocio.servicos.length > 1
      ? negocio.servicos
          .map((servico) => servico.titulo)
          .filter((titulo) => titulo.length <= MAX_DO_TITULO)
          .slice(0, MAX_DE_SERVICOS)
      : []
  const [quer, setQuer] = useState<readonly string[]>([])
  const [pergunta, setPergunta] = useState<readonly string[]>(() =>
    duvidas.slice(0, 2).map((duvida) => duvida.id),
  )
  const trocar = (lista: readonly string[], item: string) =>
    lista.includes(item) ? lista.filter((outro) => outro !== item) : [...lista, item]
  return {
    duvidas,
    servicos,
    quer,
    pergunta,
    trocarServico: (titulo: string) => setQuer((lista) => trocar(lista, titulo)),
    trocarDuvida: (id: string) => setPergunta((lista) => trocar(lista, id)),
    texto: escreverMensagem(
      servicos.filter((titulo) => quer.includes(titulo)),
      duvidas.filter((duvida) => pergunta.includes(duvida.id)),
    ),
  }
}

export function MontarMensagem({ m }: { m: ReturnType<typeof useMensagem> }) {
  return (
    <section aria-label="Sua mensagem" className="mt-10">
      <h2 className="disp text-titulo-2 leading-7">Já chegue perguntando</h2>
      <p className="mt-1 text-corpo-p text-muted-foreground">
        Toque no que quer saber. A mensagem vai pronta para o WhatsApp.
      </p>
      {m.servicos.length > 0 && (
        <fieldset className="mt-3 flex min-w-0 flex-wrap gap-x-2">
          <legend className="sr-only">Sobre qual serviço</legend>
          {m.servicos.map((titulo) => (
            <Chip
              key={titulo}
              on={m.quer.includes(titulo)}
              onClick={() => {
                vibrar(6)
                m.trocarServico(titulo)
              }}
            >
              {titulo}
            </Chip>
          ))}
        </fieldset>
      )}
      <fieldset className="mt-3 flex min-w-0 flex-wrap gap-x-2">
        <legend className="sr-only">O que perguntar</legend>
        {m.duvidas.map((duvida) => (
          <Chip
            key={duvida.id}
            on={m.pergunta.includes(duvida.id)}
            onClick={() => {
              vibrar(6)
              m.trocarDuvida(duvida.id)
            }}
          >
            {duvida.rotulo}?
          </Chip>
        ))}
      </fieldset>
      <div className="relative mt-6 ml-8 rounded-folha rounded-br-pequeno bg-secondary px-4 py-3 text-secondary-foreground">
        <p aria-live="polite" className="text-corpo text-pretty wrap-break-word">
          {m.texto}
        </p>
        <Icon name="done_all" className="absolute right-3 bottom-1 text-corpo opacity-60" />
      </div>
    </section>
  )
}
