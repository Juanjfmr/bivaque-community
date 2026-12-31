import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useRef, useState } from "react"
import { FalhaDaApi } from "@/lib/api/cliente"
import { enviarDenuncia } from "@/lib/dados/denuncias"
import { lerOfertasDeHoje, type OfertaDeHoje } from "@/lib/dados/ofertas"
import { AreaToque, Botao, BotaoIcone, Etiqueta, TituloSecao } from "@/src/ds"
import { chaveDasOfertas, linkParaMandar, pedidoDaOferta } from "@/src/hoje/oferta"
import { useRegistrarChamada } from "@/src/negocios/chamada"
import { useNegocio } from "@/src/negocios/consulta"
import { linkDoWhatsApp } from "@/src/negocios/contato"
import { motivoDaDenuncia } from "@/src/perguntas/acoes"
import { criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { mensagemDaFalha } from "@/src/perguntas/estado"
import { escopoDaConta } from "@/src/sessao/cache"
import { FolhaDenunciar } from "@/src/telas/FolhaDeDenuncia"
import { useIrPara } from "./navegacao"

const erroDaDenuncia = (falha: unknown) =>
  falha instanceof FalhaDaApi && falha.codigo === "nao-encontrado"
    ? "Este aviso não está mais no ar."
    : mensagemDaFalha(falha, "denunciar")

const abrirFora = (href: string) => window.open(href, "_blank", "noopener,noreferrer")

/** O telefone vem da página do negócio, que só o devolve a quem pode ver. */
function Pedir({ oferta }: { oferta: OfertaDeHoje }) {
  const { data } = useNegocio(oferta.negocio)
  const registrarChamada = useRegistrarChamada()
  const mensagem = pedidoDaOferta(oferta.texto)
  const href =
    linkDoWhatsApp(data?.telefone ?? null, mensagem) ??
    linkDoWhatsApp(data?.telefoneSecundario ?? null, mensagem)
  if (href === null) return null
  return (
    <Botao
      variante="tonal"
      tamanho="p"
      icone="chat"
      onClick={() => {
        registrarChamada(oferta.negocio)
        abrirFora(href)
      }}
    >
      Pedir
    </Botao>
  )
}

function Linha({ oferta, denunciar }: { oferta: OfertaDeHoje; denunciar: () => void }) {
  const ir = useIrPara()
  return (
    <li className="py-3">
      <div className="flex items-start gap-2">
        <AreaToque
          onClick={() => ir("negocio", { id: oferta.negocio })}
          className="block min-h-12 min-w-0 flex-1"
        >
          <span className="flex flex-wrap items-center gap-2 text-corpo-p text-muted-foreground">
            <span className="min-w-0 wrap-break-word">
              {[oferta.nome, oferta.bairro].filter(Boolean).join(", ")}
            </span>
            {oferta.minha && <Etiqueta tom="neutra">Seu negócio</Etiqueta>}
          </span>
          <b className="block text-corpo font-semibold wrap-break-word">{oferta.texto}</b>
          {oferta.preco !== null && (
            <span className="num block text-corpo-p font-semibold text-primary">
              {oferta.preco}
            </span>
          )}
        </AreaToque>
        {!oferta.minha && (
          <BotaoIcone
            icone="flag"
            rotulo={`Denunciar o aviso de ${oferta.nome}`}
            onClick={denunciar}
          />
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {!oferta.minha && <Pedir oferta={oferta} />}
        <Botao
          variante="texto"
          tamanho="p"
          icone="share"
          onClick={() => abrirFora(linkParaMandar(oferta))}
        >
          Mandar no WhatsApp
        </Botao>
      </div>
    </li>
  )
}

/** O que os negócios da cidade avisaram para hoje. Sem leitura, a seção não aparece. */
export default function OQueTemHoje() {
  const navegar = useNavigate()
  const { data } = useQuery({
    queryKey: chaveDasOfertas(escopoDaConta()),
    queryFn: ({ signal }) => lerOfertasDeHoje({ signal }),
    retry: false,
    staleTime: 60_000,
  })
  const [tudo, setTudo] = useState(false)
  const [denuncia, setDenuncia] = useState<OfertaDeHoje | null>(null)
  const [aberta, setAberta] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [enviada, setEnviada] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const guarda = useRef(criarGuardaDeEnvio("denuncia-de-oferta")).current
  if (data === undefined) return null

  const abrirDenuncia = (oferta: OfertaDeHoje) => {
    setDenuncia(oferta)
    setEnviada(false)
    setErro(null)
    setAberta(true)
  }
  const denunciar = (relato: { motivo: string; nota: string }) => {
    if (denuncia === null || guarda.ocupado()) return
    setErro(null)
    setEnviando(true)
    void guarda
      .executar(() =>
        enviarDenuncia({
          tipo: "provider_day_offer",
          alvo: denuncia.id,
          motivo: motivoDaDenuncia(relato.motivo),
          explicacao: relato.nota,
        }),
      )
      .then((resultado) => {
        setEnviando(false)
        if (resultado.tipo === "enviado") setEnviada(true)
        else if (resultado.tipo === "falha") setErro(erroDaDenuncia(resultado.falha))
      })
  }

  return (
    <section aria-label="O que tem hoje" className="min-w-0">
      <TituloSecao titulo="O que tem hoje" sub="Comida, encomenda e serviço avisados para hoje" />
      {data.length > 0 ? (
        <ul className="mx-4 divide-y divide-linha">
          {data.slice(0, tudo ? undefined : 2).map((oferta) => (
            <Linha key={oferta.id} oferta={oferta} denunciar={() => abrirDenuncia(oferta)} />
          ))}
        </ul>
      ) : (
        <p className="px-4 text-corpo text-muted-foreground">
          Ninguém avisou nada para hoje ainda.
        </p>
      )}
      <div className="flex flex-wrap gap-x-2 px-2">
        {data.length > 2 && !tudo && (
          <Botao variante="texto" onClick={() => setTudo(true)}>
            Ver tudo de hoje
          </Botao>
        )}
        <Botao
          variante="texto"
          icone="storefront"
          onClick={() => void navegar({ href: "/meu-negocio" })}
        >
          Avisar o que eu tenho
        </Botao>
      </div>
      <FolhaDenunciar
        aberta={aberta}
        onFechar={() => setAberta(false)}
        enviando={enviando}
        aoEnviar={denunciar}
        erro={erro}
        enviado={enviada}
      />
    </section>
  )
}
