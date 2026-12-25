import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { OPCOES_DE_FORCA, SEM_FORCA } from "@/lib/voce/afiliacao"
import { Botao, Campo, Entrada, ErroDoCampo, Esqueleto, Interruptor, Selecao } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import {
  type CamposDeAfilicao,
  camposDeAfilicao,
  dadosDeAfilicao,
  semChaveSemValor,
  validarOm,
} from "@/src/voce/afiliacao"
import {
  chaveDaAfiliacao,
  gravarNaContaSeMesmoEscopo,
  useAfilicaoDaConta,
} from "@/src/voce/consulta"
import { tentarSalvarAfilicao } from "@/src/voce/envio"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"

/**
 * Força e OM (`/voce?opcao=forca-om`): o dono declara e escolhe, em duas chaves
 * independentes, o que aparece no perfil dele. Quem pode ver é decidido no servidor.
 */
export function ForcaOm() {
  const escopo = escopoDaConta()
  const consulta = useAfilicaoDaConta()
  const cliente = useQueryClient()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "afiliacao"))).current
  const montado = useRef(true)
  const [editado, setEditado] = useState<CamposDeAfilicao | null>(null)
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState("")
  const [salvo, setSalvo] = useState(false)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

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
        titulo="Não foi possível abrir a Força e a OM"
        erro={consulta.error}
        acao="afiliacao"
      />
    )
  }
  if (tela === "sem-conexao") {
    return <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  }
  if (tela === "erro") {
    return (
      <FalhaDaSecao
        titulo="Não carregou a Força e a OM"
        erro={consulta.error}
        acao="afiliacao"
        tentar={() => void consulta.refetch()}
      />
    )
  }
  if (tela === "indisponivel") {
    return (
      <div className="mx-auto grid w-full max-w-2xl gap-2 px-4 pt-2 pb-4">
        <h1 className="disp text-titulo-2">Força e OM</h1>
        <p className="text-corpo text-muted-foreground">
          A Força e a OM não estão disponíveis para esta conta.
        </p>
      </div>
    )
  }
  if (consulta.data === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou a Força e a OM"
        erro={consulta.error}
        acao="afiliacao"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const base = camposDeAfilicao(consulta.data)
  const campos = editado ?? base
  const erroOm = validarOm(campos.om)
  const mostrarErroOm = tentou || campos.om.trim() !== "" ? erroOm : null
  const alterar = (mudanca: Partial<CamposDeAfilicao>) => {
    setEditado(semChaveSemValor({ ...campos, ...mudanca }))
    setTentou(false)
    setSalvo(false)
    setErro("")
  }

  const salvar = async () => {
    setTentou(true)
    setErro("")
    setSalvo(false)
    if (erroOm !== null || guarda.ocupado() || salvando) return
    setSalvando(true)
    const resultado = await tentarSalvarAfilicao({
      guarda,
      dados: dadosDeAfilicao(campos),
      mensagem: (falha) => mensagemDaFalha(falha, "salvar-afiliacao"),
    })
    if (resultado.tipo === "enviado") {
      gravarNaContaSeMesmoEscopo(cliente, escopo, chaveDaAfiliacao(escopo), resultado.valor)
    }
    if (!montado.current) return
    setSalvando(false)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setErro(resultado.mensagem)
      return
    }
    setEditado(null)
    setTentou(false)
    setSalvo(true)
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-4 px-4 pt-2 pb-4">
      <h1 className="disp text-titulo-2">Força e OM</h1>
      <p className="rounded-folha bg-card p-4 text-corpo wrap-break-word">
        Sua Força e sua OM (a organização militar onde você serve) só aparecem se você ligar.
        Ligadas, elas aparecem só no seu perfil, para quem tem a conta confirmada (por e-mail
        funcional ou documento) e é da mesma cidade. Se houver bloqueio entre vocês, a pessoa não
        vê.
      </p>
      <form
        noValidate
        className="grid gap-4 rounded-folha bg-card p-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          void salvar()
        }}
      >
        <Campo id="afiliacao-forca" rotulo="Força Armada" opcional className="gap-2">
          <Selecao
            id="afiliacao-forca"
            value={campos.forca}
            disabled={salvando}
            onChange={(evento) => alterar({ forca: evento.target.value })}
          >
            {OPCOES_DE_FORCA.map((opcao) => (
              <option key={opcao.valor} value={opcao.valor}>
                {opcao.titulo}
              </option>
            ))}
          </Selecao>
        </Campo>
        <ChaveDeExibicao
          id="afiliacao-forca-visivel"
          titulo="Mostrar minha Força no perfil"
          falta={campos.forca === SEM_FORCA ? "Escolha a Força para poder mostrar." : null}
          ligada={campos.forcaVisivel}
          gravada={base.forcaVisivel}
          disabled={salvando}
          mudar={(forcaVisivel) => alterar({ forcaVisivel })}
        />
        <Campo
          id="afiliacao-om"
          rotulo="OM"
          opcional
          contador={`${campos.om.length}/80`}
          erro={mostrarErroOm ?? undefined}
          className="gap-2"
        >
          <Entrada
            id="afiliacao-om"
            name="om"
            value={campos.om}
            maxLength={80}
            autoComplete="off"
            disabled={salvando}
            onChange={(evento) => alterar({ om: evento.target.value })}
          />
        </Campo>
        <ChaveDeExibicao
          id="afiliacao-om-visivel"
          titulo="Mostrar minha OM no perfil"
          falta={campos.om.trim() === "" ? "Preencha a OM para poder mostrar." : null}
          ligada={campos.omVisivel}
          gravada={base.omVisivel}
          disabled={salvando}
          mudar={(omVisivel) => alterar({ omVisivel })}
        />
        <ErroDoCampo>{erro}</ErroDoCampo>
        {salvo && (
          <p role="status" className="text-corpo font-semibold text-ok">
            Força e OM salvas.
          </p>
        )}
        <Botao
          type="submit"
          cheio
          carregando={salvando}
          textoCarregando="Salvando"
          disabled={salvando}
        >
          Salvar
        </Botao>
      </form>
    </div>
  )
}

function ChaveDeExibicao({
  id,
  titulo,
  falta,
  ligada,
  gravada,
  disabled,
  mudar,
}: {
  id: string
  titulo: string
  /** O que falta preencher para a chave valer; `null` quando já pode ligar. */
  falta: string | null
  ligada: boolean
  /** Como está no servidor: a mudança só vale depois de salvar. */
  gravada: boolean
  disabled: boolean
  mudar: (ligada: boolean) => void
}) {
  return (
    <div className="flex min-h-14 items-center gap-3">
      <div className="min-w-0 flex-1 wrap-break-word">
        <b className="block text-corpo font-semibold">{titulo}</b>
        <span id={`${id}-ajuda`} className="block text-corpo-p text-muted-foreground">
          {ligada !== gravada
            ? `Toque em Salvar para ${ligada ? "começar a mostrar" : "deixar de mostrar"}.`
            : (falta ??
              (ligada
                ? "Ligada: quem tem a conta confirmada e é da sua cidade vê."
                : "Desligada: só você vê."))}
        </span>
      </div>
      <Interruptor
        aria-label={titulo}
        aria-describedby={`${id}-ajuda`}
        checked={ligada}
        disabled={disabled || falta !== null}
        onCheckedChange={mudar}
      />
    </div>
  )
}
