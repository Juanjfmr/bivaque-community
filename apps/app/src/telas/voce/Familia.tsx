import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import type { FamiliaDoTitular } from "@/lib/dados/voce"
import { Botao, Campo, Confirmacao, Entrada, ErroDoCampo, Esqueleto, Lista } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import { chaveDaFamilia, useFamiliaDaConta } from "@/src/voce/consulta"
import { tentarEnviarConvite, tentarRevogarConvite } from "@/src/voce/envio"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import { useFaltaUmPasso } from "@/src/voce/falta-um-passo"
import {
  AVISO_DO_CONVITE,
  emailDeConviteValido,
  rotuloDoConvite,
  textoDaValidade,
  textoDeQuemConvida,
  textoDoVinculo,
} from "@/src/voce/familia"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { FaltaUmPasso } from "./FaltaUmPasso"
import { TituloDaOpcao } from "./TituloDaOpcao"

/** Família (`/voce?opcao=familia`): o vínculo real, o convite por e-mail e os pendentes. */
export function Familia() {
  const escopo = escopoDaConta()
  const consulta = useFamiliaDaConta()
  const nivelDaConta = useFaltaUmPasso()
  const cliente = useQueryClient()
  const guardaConvite = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "familia", "convite")),
  ).current
  const guardaRevogar = useRef(
    criarGuardaDeEnvio(chaveDeEnvio(escopo, "familia", "revogar")),
  ).current
  const montado = useRef(true)
  const [email, setEmail] = useState("")
  const [erroEmail, setErroEmail] = useState("")
  const [erroLista, setErroLista] = useState("")
  const [aviso, setAviso] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [revogandoId, setRevogandoId] = useState<string | null>(null)
  const [confirmarRevogacao, setConfirmarRevogacao] = useState<string | null>(null)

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
        titulo="Não foi possível abrir a sua família"
        erro={consulta.error}
        acao="familia"
      />
    )
  }
  if (tela === "sem-conexao") {
    return <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  }
  if (tela === "erro" || tela === "indisponivel" || consulta.data === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou a sua família"
        erro={consulta.error}
        acao="familia"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const dados = consulta.data
  // Só quem convida ganha algo ao confirmar: familiar continua sem convidar.
  const nivelQueFalta = dados.podeConvidar ? nivelDaConta : null
  const enviarConvite = async () => {
    setErroEmail("")
    setErroLista("")
    setAviso("")
    if (enviando || guardaConvite.ocupado()) return
    if (!emailDeConviteValido(email)) {
      setErroEmail("Informe um e-mail válido.")
      return
    }
    setEnviando(true)
    const resultado = await tentarEnviarConvite({
      guarda: guardaConvite,
      email,
      mensagem: (falha) => mensagemDaFalha(falha, "convite"),
    })
    if (!montado.current) return
    setEnviando(false)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setErroEmail(resultado.mensagem)
      return
    }
    setEmail("")
    setAviso("Convite enviado por e-mail.")
    const convite = resultado.valor
    cliente.setQueryData<FamiliaDoTitular>(chaveDaFamilia(escopo), (anterior) =>
      anterior === undefined
        ? anterior
        : { ...anterior, pendentes: [convite, ...anterior.pendentes] },
    )
    void cliente.invalidateQueries({ queryKey: chaveDaFamilia(escopo) })
  }

  const revogar = async (id: string) => {
    if (revogandoId !== null || guardaRevogar.ocupado()) return
    setErroLista("")
    setAviso("")
    setRevogandoId(id)
    const resultado = await tentarRevogarConvite({
      guarda: guardaRevogar,
      id,
      mensagem: (falha) => mensagemDaFalha(falha, "revogar-convite"),
    })
    if (!montado.current) return
    setRevogandoId(null)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setErroLista(resultado.mensagem)
      return
    }
    setAviso("Convite cancelado.")
    cliente.setQueryData<FamiliaDoTitular>(chaveDaFamilia(escopo), (anterior) =>
      anterior === undefined
        ? anterior
        : { ...anterior, pendentes: anterior.pendentes.filter((item) => item.id !== id) },
    )
    void cliente.invalidateQueries({ queryKey: chaveDaFamilia(escopo) })
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      <TituloDaOpcao>Família</TituloDaOpcao>

      <section
        aria-labelledby="titulo-vinculo-familiar"
        className="grid gap-1 rounded-folha bg-card p-4"
      >
        <h2 id="titulo-vinculo-familiar" className="disp text-titulo-3">
          Vínculo
        </h2>
        <p className="text-corpo wrap-break-word">{textoDoVinculo(dados.vinculoAceito)}</p>
        <p className="text-corpo-p text-muted-foreground wrap-break-word">
          {nivelQueFalta === null
            ? textoDeQuemConvida(dados.podeConvidar)
            : "Para convidar, confirme antes que você é militar."}
        </p>
      </section>

      {nivelQueFalta !== null && (
        <section aria-label="Convidar familiar" className="rounded-folha bg-card pt-4">
          <FaltaUmPasso
            acao="convidar"
            nivel={nivelQueFalta}
            depois="/voce?opcao=familia"
            cabecalho={(titulo) => <h2 className="disp px-6 pb-2 text-titulo-3">{titulo}</h2>}
          />
        </section>
      )}

      {dados.podeConvidar && nivelQueFalta === null && (
        <form
          noValidate
          className="grid gap-3 rounded-folha bg-card p-4"
          onSubmit={(evento) => {
            evento.preventDefault()
            void enviarConvite()
          }}
        >
          <h2 className="disp text-titulo-3">Convidar familiar</h2>
          <Campo
            id="familia-email"
            rotulo="E-mail do familiar"
            ajuda={AVISO_DO_CONVITE}
            erro={erroEmail}
            className="gap-2"
          >
            <Entrada
              id="familia-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="nome@exemplo.com"
              value={email}
              disabled={enviando}
              onChange={(evento) => {
                setEmail(evento.target.value)
                setErroEmail("")
              }}
            />
          </Campo>
          <Botao
            type="submit"
            cheio
            icone="person_add"
            carregando={enviando}
            textoCarregando="Enviando convite"
            disabled={enviando}
          >
            Convidar familiar
          </Botao>
        </form>
      )}

      <section aria-labelledby="titulo-convites-pendentes" className="grid gap-2">
        <h2 id="titulo-convites-pendentes" className="disp text-titulo-3">
          Convites pendentes
        </h2>
        <ErroDoCampo>{erroLista}</ErroDoCampo>
        {dados.pendentes.length === 0 ? (
          <p className="text-corpo text-muted-foreground">
            {dados.podeConvidar && nivelQueFalta === null
              ? "Nenhum convite pendente. Quem você convidar por e-mail aparece aqui até aceitar."
              : "Nenhum convite pendente."}
          </p>
        ) : (
          <Lista variante="linhas" className="mx-0">
            {dados.pendentes.map((convite) => (
              <div key={convite.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-[1_1_10rem]">
                  <b className="block text-corpo font-semibold wrap-break-word">
                    {rotuloDoConvite(convite)}
                  </b>
                  <span className="block text-corpo-p text-muted-foreground">
                    {textoDaValidade(convite.expiraEm)}
                  </span>
                </div>
                {dados.podeConvidar && (
                  <Botao
                    variante="texto"
                    tamanho="p"
                    carregando={revogandoId === convite.id}
                    textoCarregando="Cancelando"
                    disabled={revogandoId !== null}
                    onClick={() => setConfirmarRevogacao(convite.id)}
                  >
                    Cancelar convite
                  </Botao>
                )}
              </div>
            ))}
          </Lista>
        )}
      </section>

      {aviso !== "" && (
        <p role="status" className="text-corpo font-semibold text-ok">
          {aviso}
        </p>
      )}

      <Confirmacao
        aberta={confirmarRevogacao !== null}
        alterar={(aberta) => {
          if (!aberta) setConfirmarRevogacao(null)
        }}
        titulo="Cancelar convite?"
        detalhe="O link enviado por e-mail deixa de valer agora. Para convidar essa pessoa de novo, envie outro convite."
        aceitar="Cancelar convite"
        manter="Manter convite"
        executar={() => {
          const id = confirmarRevogacao
          setConfirmarRevogacao(null)
          if (id !== null) void revogar(id)
        }}
      />
    </div>
  )
}
