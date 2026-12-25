import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { AnuncioDetalhado } from "@/lib/dados/mercado"
import { type AcaoDoSituacao, acoesDoDono, rotuloDaAcaoDeVenda } from "@/src/desapegos/anuncio"
import { alertaDeGolpe } from "@/src/desapegos/golpe"
import { Botao, Folha, FolhaCabecalho, Icon, LinhaEscolha, type NomeIcone, Pedido } from "@/src/ds"
import { escopoDaConta } from "@/src/sessao/cache"
import { useAvatarDaConta } from "@/src/voce/consulta"
import { dispensar, foiDispensado } from "@/src/voce/dispensados"

/** O cuidado antes do dinheiro, e a porta para avisar a moderação. */
export function CuidadoComGolpe({
  anuncio,
  avisado,
  avisar,
}: {
  anuncio: AnuncioDetalhado
  avisado: boolean
  avisar: () => void
}) {
  const alerta = alertaDeGolpe(anuncio)
  if (alerta === null) return null
  return (
    <section
      aria-label="Cuidado com golpe"
      className="rounded-folha bg-secondary p-4 text-secondary-foreground"
    >
      <h2 className="flex items-center gap-2 text-subtitulo">
        <Icon name="verified_user" className="text-primary" />
        <span className="min-w-0">{alerta.titulo}</span>
      </h2>
      <p className="mt-1 text-corpo-p">{alerta.texto}</p>
      {!anuncio.meu &&
        (avisado ? (
          <p className="mt-2 text-corpo-p font-semibold">
            Você enviou um aviso sobre este anúncio.
          </p>
        ) : (
          <Botao variante="texto" tamanho="p" icone="flag" className="mt-1 -ml-3" onClick={avisar}>
            Algo está estranho? Avise a gente
          </Botao>
        ))}
    </section>
  )
}

const ACOES: Readonly<
  Record<AcaoDoSituacao, Readonly<{ icone: NomeIcone; titulo: string; texto: string }>>
> = {
  pause: { icone: "schedule", titulo: "Pausar anúncio", texto: "Sai da lista até você reativar." },
  reactivate: { icone: "play_arrow", titulo: "Reativar anúncio", texto: "Volta para a lista." },
  sell: { icone: "check_circle", titulo: "", texto: "Sai da lista como encerrado." },
}

/** O que o dono pode fazer com o próprio anúncio. */
export function FolhaGerenciarAnuncio({
  aberta,
  onFechar,
  anuncio,
  ocupada,
  editar,
  executar,
}: {
  aberta: boolean
  onFechar: () => void
  anuncio: AnuncioDetalhado
  ocupada: boolean
  editar: () => void
  executar: (acao: AcaoDoSituacao) => void
}) {
  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      <div className="min-h-0 overflow-y-auto pb-6">
        <FolhaCabecalho titulo="Gerenciar anúncio" descricao={anuncio.titulo} />
        <div className="divide-y divide-linha px-2">
          <LinhaEscolha
            icone="edit"
            titulo="Editar anúncio"
            descricao="Foto, preço, descrição e retirada."
            onClick={editar}
          />
          {acoesDoDono(anuncio.status).map((acao) => (
            <LinhaEscolha
              key={acao}
              icone={ACOES[acao].icone}
              titulo={acao === "sell" ? rotuloDaAcaoDeVenda(anuncio) : ACOES[acao].titulo}
              descricao={ACOES[acao].texto}
              disabled={ocupada}
              onClick={() => executar(acao)}
            />
          ))}
        </div>
      </div>
    </Folha>
  )
}

/** Quem anuncia e ainda não tem foto: um convite só, que aceita um não. */
export function ConviteDaFoto() {
  const navegar = useNavigate()
  const escopo = escopoDaConta()
  const avatar = useAvatarDaConta()
  const [recusado, setRecusado] = useState(() => foiDispensado(escopo, "foto"))
  return (
    <Pedido
      visivel={avatar.data?.temFoto === false && !recusado}
      icone="account_circle"
      titulo="Ajude quem vai buscar a reconhecer você"
      texto="Sua foto aparece no perfil. É opcional, e dá para tirar quando quiser."
      acao="Colocar minha foto"
      onAcao={() => void navegar({ href: "/voce?opcao=editar" })}
      onDepois={() => {
        dispensar(escopo, "foto")
        setRecusado(true)
      }}
    />
  )
}
