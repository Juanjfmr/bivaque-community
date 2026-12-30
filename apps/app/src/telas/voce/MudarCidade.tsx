import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { cidadeDoLink, declararMudancaDeCidade, type PerfilDaPessoa } from "@/lib/dados/voce"
import {
  destinoDoEndereco,
  hojeIso,
  mensagemDaMudanca,
  prazoMaximo,
  prazoPadrao,
} from "@/lib/voce/cidade"
import { caminhoDaCidade, esquecerCidadeAnterior } from "@/src/cidade/consulta"
import {
  Botao,
  Campo,
  Confirmacao,
  Entrada,
  ErroDoCampo,
  Esqueleto,
  Icon,
  type NomeIcone,
  useAvisos,
} from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { EscolhaDeCidade } from "@/src/telas/cidade/EscolhaDeCidade"
import { usePerfilDaConta } from "@/src/voce/consulta"
import { telaDaLeitura } from "@/src/voce/falha"
import { dataPorExtenso } from "@/src/voce/formato"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { TituloDaOpcao } from "./TituloDaOpcao"

type Destino = Readonly<{ id: string; nome: string; uf: string }>

/** Sua cidade (`/voce?opcao=cidade`): a cidade da conta e a mudança para outra. */
export function MudarCidade() {
  const consulta = usePerfilDaConta()
  const tela = telaDaLeitura(consulta)
  if (tela === "carregando") {
    return (
      <div
        className="mx-auto grid w-full max-w-2xl gap-3 px-4 pt-2"
        role="status"
        aria-label="Carregando"
      >
        <Esqueleto variante="titulo" />
        <Esqueleto variante="cartao" />
      </div>
    )
  }
  if (tela === "sem-permissao") {
    return (
      <SemPermissaoDaSecao
        titulo="Não foi possível abrir a sua cidade"
        erro={consulta.error}
        acao="perfil"
      />
    )
  }
  const tentar = () => void consulta.refetch()
  if (tela === "sem-conexao") return <SemConexaoDaSecao tentar={tentar} />
  if (consulta.data === undefined || tela === "erro" || tela === "indisponivel") {
    return (
      <FalhaDaSecao
        titulo="Não carregou a sua cidade"
        erro={consulta.error}
        acao="perfil"
        tentar={tentar}
      />
    )
  }
  const perfil = consulta.data.perfil
  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-4 px-4 pt-2 pb-4">
      <TituloDaOpcao>Sua cidade</TituloDaOpcao>
      <p className="flex items-center gap-3 rounded-folha bg-card p-4 text-subtitulo font-semibold wrap-break-word">
        <Icon name="location_on" className="flex-none text-primary" />
        {perfil.cidade.nome === "" ? "Cidade não informada" : perfil.cidade.nome}
      </p>
      {perfil.outbound !== null ? (
        <MudancaRegistrada saida={perfil.outbound} />
      ) : (
        <Formulario atual={perfil.cidade} />
      )}
    </div>
  )
}

function MudancaRegistrada({ saida }: { saida: NonNullable<PerfilDaPessoa["outbound"]> }) {
  const navegar = useNavigate()
  const prazo = dataPorExtenso(saida.endsAt)
  return (
    <section
      aria-labelledby="titulo-mudanca-feita"
      className="grid gap-3 rounded-folha bg-card p-4"
    >
      <h2 id="titulo-mudanca-feita" className="disp text-titulo-3 wrap-break-word">
        Você saiu de {saida.nome}
      </h2>
      <p className="text-corpo wrap-break-word">
        {saida.readOnly || prazo === null
          ? `Você ainda lê o que é de ${saida.nome}, mas não responde nem publica lá.`
          : `Até ${prazo} você ainda responde às perguntas de ${saida.nome}. Depois, só lê.`}
      </p>
      <p className="text-corpo text-muted-foreground">
        Mudou de novo ou a mudança foi cancelada? Fale com a gente: por aqui só dá para mudar uma
        vez.
      </p>
      <div className="flex flex-wrap gap-2">
        <Botao variante="tonal" onClick={() => void navegar({ href: "/voce?opcao=ajuda" })}>
          Falar com a gente
        </Botao>
        <Botao variante="texto" onClick={() => void navegar({ href: caminhoDaCidade(saida.id) })}>
          Ver {saida.nome}
        </Botao>
      </div>
    </section>
  )
}

function Formulario({ atual }: { atual: PerfilDaPessoa["cidade"] }) {
  const { searchStr } = useLocation()
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const avisar = useAvisos()
  const escopo = escopoDaConta()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "cidade"))).current
  const montado = useRef(true)
  const doEndereco = destinoDoEndereco({ mudar: new URLSearchParams(searchStr).get("mudar") })
  const link = useQuery({
    queryKey: ["cidade", escopo, "destino", doEndereco],
    queryFn: ({ signal }) => cidadeDoLink(doEndereco ?? "", { signal }),
    enabled: doEndereco !== null && doEndereco !== atual.id,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  })
  const [escolhido, setEscolhido] = useState<Destino | null | undefined>(undefined)
  const destino = escolhido === undefined ? (link.data ?? null) : escolhido
  const [prazo, setPrazo] = useState(() => prazoPadrao(new Date()))
  const [erro, setErro] = useState("")
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const hoje = hojeIso(new Date())
  const limite = prazoMaximo(new Date())
  const prazoValido = prazo >= hoje && prazo <= limite

  const mudar = async () => {
    if (destino === null || enviando) return
    setEnviando(true)
    setErro("")
    const resultado = await guarda.executar(() => declararMudancaDeCidade(destino.id, prazo))
    if (resultado.tipo === "enviado" && escopoDaConta() === escopo) esquecerCidadeAnterior(cliente)
    if (!montado.current) return
    setEnviando(false)
    if (resultado.tipo === "falha") setErro(mensagemDaMudanca(resultado.falha))
    if (resultado.tipo !== "enviado") return
    avisar({ texto: `Sua cidade agora é ${destino.nome}.` })
    void navegar({ href: "/", replace: true })
  }

  if (destino === null) {
    if (link.isFetching && escolhido === undefined) return <Esqueleto variante="cartao" />
    return (
      <section aria-labelledby="titulo-destino" className="grid gap-3">
        <h2 id="titulo-destino" className="disp text-titulo-3">
          Mudou de cidade?
        </h2>
        <p className="text-corpo text-muted-foreground">
          Escolha a cidade nova. Se for só para olhar, toque na cidade no topo do Explorar.
        </p>
        <EscolhaDeCidade
          id="mudar-cidade"
          erro={erro}
          escolher={(cidade) => {
            if (cidade.id === atual.id) {
              setErro("Essa já é a sua cidade.")
              return
            }
            setErro("")
            setEscolhido({ id: cidade.id, nome: cidade.nome, uf: cidade.uf })
          }}
        />
      </section>
    )
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault()
        if (prazoValido && !enviando) setConfirmando(true)
      }}
    >
      <div className="flex flex-wrap items-center gap-3 rounded-folha bg-secondary p-4 text-secondary-foreground">
        <Icon name="local_shipping" className="flex-none text-primary" />
        <p className="min-w-0 flex-[1_1_8rem] wrap-break-word">
          <span className="block text-corpo-p">Cidade nova</span>
          <b className="block text-subtitulo font-semibold">
            {destino.nome}, {destino.uf}
          </b>
        </p>
        <Botao
          variante="texto"
          disabled={enviando}
          onClick={() => {
            setErro("")
            setEscolhido(null)
          }}
        >
          Escolher outra
        </Botao>
      </div>
      <Campo
        id="mudar-prazo"
        rotulo={`Até quando você fica em ${atual.nome}?`}
        ajuda={`Até lá você ainda responde às perguntas de ${atual.nome}. Depois, só lê.`}
        erro={prazoValido ? undefined : "Escolha uma data entre hoje e 180 dias."}
      >
        <Entrada
          id="mudar-prazo"
          type="date"
          value={prazo}
          min={hoje}
          max={limite}
          disabled={enviando}
          onChange={(evento) => setPrazo(evento.target.value)}
        />
      </Campo>
      <section aria-labelledby="titulo-o-que-muda" className="rounded-folha bg-card p-4">
        <h2 id="titulo-o-que-muda" className="disp text-titulo-3">
          O que muda
        </h2>
        <ul className="grid gap-3 pt-3">
          <Efeito icone="explore">
            Explorar, Comunidade e Negócios passam a ser os de {destino.nome} agora mesmo.
          </Efeito>
          <Efeito icone="forum">
            O que você já publicou continua em {atual.nome}, e você ainda pode editar ou encerrar.
          </Efeito>
          <Efeito icone="storefront">Se você tem um negócio, a página dele vai junto.</Efeito>
          <Efeito icone="location_on">
            Seu bairro sai do perfil. Depois você escolhe o de {destino.nome}.
          </Efeito>
        </ul>
      </section>
      <ErroDoCampo>{erro}</ErroDoCampo>
      <Botao
        type="submit"
        cheio
        carregando={enviando}
        textoCarregando="Mudando"
        disabled={enviando || !prazoValido}
      >
        Mudar para {destino.nome}
      </Botao>
      <Confirmacao
        aberta={confirmando}
        alterar={setConfirmando}
        titulo={`Mudar para ${destino.nome}?`}
        detalhe="Por aqui só dá para mudar uma vez. Para voltar atrás depois, você precisa falar com a gente."
        aceitar="Mudar de cidade"
        manter="Agora não"
        perigo={false}
        executar={() => void mudar()}
      />
    </form>
  )
}

function Efeito({ icone, children }: { icone: NomeIcone; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-corpo">
      <Icon name={icone} className="flex-none text-primary" />
      <span className="min-w-0 wrap-break-word">{children}</span>
    </li>
  )
}
