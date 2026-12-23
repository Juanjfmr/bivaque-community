import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { OPCOES_DE_FORCA } from "@/lib/voce/afiliacao"
import { Botao, Campo, Entrada, ErroDoCampo, Esqueleto, Selecao } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import {
  type CamposDeAfilicao,
  camposDeAfilicao,
  dadosDeAfilicao,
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
 * Força e OM (`/voce?opcao=forca-om`): só o que o próprio dono já vê hoje, privado
 * por construção. Outros nunca recebem esses dados; a tela avisa disso.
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
    setEditado({ ...campos, ...mudanca })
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
        Sua Força e sua OM são privadas: só você vê. Outras pessoas não têm acesso a esses dados.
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
