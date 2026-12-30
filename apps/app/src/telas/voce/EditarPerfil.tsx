import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import type { PerfilDaConta, PerfilDaPessoa } from "@/lib/dados/voce"
import {
  AreaDeTexto,
  Botao,
  Campo,
  CampoFoto,
  Entrada,
  ErroDoCampo,
  Esqueleto,
  useAvisos,
} from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import {
  aplicarBairroGravado,
  chaveDoAvatar,
  chaveDoPerfil,
  useAvatarDaConta,
  useBairroDoPerfil,
  usePerfilDaConta,
} from "@/src/voce/consulta"
import { salvarPerfilComGuarda } from "@/src/voce/envio"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import {
  type CamposDoPerfil,
  camposDoPerfilDe,
  errosDoPerfil,
  primeiroErroDoPerfil,
} from "@/src/voce/perfil"
import {
  guardarRascunhoDoPerfil,
  lerRascunhoDoPerfil,
  limparRascunhoDoPerfil,
} from "@/src/voce/rascunho-perfil"
import { CampoDoBairro } from "./CampoDoBairro"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { TituloDaOpcao } from "./TituloDaOpcao"

/** Editar o próprio perfil e a foto (`/voce?opcao=editar`). Texto preservado na falha. */
export function EditarPerfil() {
  const escopo = escopoDaConta()
  const consulta = usePerfilDaConta()
  const avatar = useAvatarDaConta()
  const bairro = useBairroDoPerfil()
  const avisar = useAvisos()
  const cliente = useQueryClient()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "perfil"))).current
  const montado = useRef(true)
  const [editado, setEditado] = useState<CamposDoPerfil | undefined>(() =>
    lerRascunhoDoPerfil(escopo),
  )
  const [fotoNova, setFotoNova] = useState<string | undefined>(undefined)
  const [removerFoto, setRemoverFoto] = useState(false)
  const [fotoOcupada, setFotoOcupada] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const [versaoDoFormulario, setVersaoDoFormulario] = useState(0)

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
        <Esqueleto variante="cartao" />
      </div>
    )
  }
  if (tela === "sem-permissao") {
    return (
      <SemPermissaoDaSecao
        titulo="Não foi possível abrir a edição do perfil"
        erro={consulta.error}
        acao="perfil"
      />
    )
  }
  if (tela === "sem-conexao") {
    return <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  }
  if (tela === "erro" || tela === "indisponivel" || consulta.data === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou o seu perfil"
        erro={consulta.error}
        acao="perfil"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const base = camposDoPerfilDe(consulta.data.perfil)
  const campos = editado ?? base
  const erros = errosDoPerfil(campos)
  const primeiro = primeiroErroDoPerfil(erros)
  const bloqueado = primeiro !== "" || fotoOcupada
  const mostrarErro = (chave: keyof CamposDoPerfil): string | undefined =>
    tentou || (campos[chave] ?? "").trim() !== "" ? erros[chave] : undefined
  const fotoAtual = avatar.data?.url ?? undefined
  const bairroAtual = bairro.data?.bairro ?? ""
  const previa = fotoNova ?? (removerFoto ? undefined : fotoAtual)

  const alterar = (mudanca: Partial<CamposDoPerfil>) => {
    const proximo = { ...campos, ...mudanca }
    setEditado(proximo)
    setErro("")
    if (
      proximo.nome === base.nome &&
      proximo.bio === base.bio &&
      (proximo.bairro === undefined || proximo.bairro === bairroAtual)
    ) {
      limparRascunhoDoPerfil(escopo)
    } else guardarRascunhoDoPerfil(escopo, proximo)
  }

  const trocarFoto = (nova: string | undefined) => {
    setErro("")
    if (nova === undefined) {
      setFotoNova(undefined)
      setRemoverFoto(true)
      return
    }
    setFotoNova(nova)
    setRemoverFoto(false)
  }

  const aplicar = (gravado: {
    perfil: PerfilDaPessoa | null
    bairro: string | null | undefined
  }) => {
    const { perfil } = gravado
    if (perfil !== null) {
      cliente.setQueryData<PerfilDaConta>(chaveDoPerfil(escopo), (anterior) =>
        anterior === undefined ? anterior : { ...anterior, perfil },
      )
    }
    if (gravado.bairro !== undefined) aplicarBairroGravado(cliente, escopo, gravado.bairro)
  }

  const desfazer = async (anteriores: CamposDoPerfil) => {
    const resultado = await salvarPerfilComGuarda({
      guarda,
      dados: anteriores,
      fotoNova: undefined,
      removerFoto: false,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    if (resultado.tipo === "ignorado") return
    aplicar(resultado)
    avisar(
      resultado.tipo === "salvo"
        ? { texto: "Perfil como estava antes." }
        : { texto: resultado.mensagem, tipo: "erro" },
    )
  }

  const salvar = async () => {
    setTentou(true)
    setErro("")
    if (primeiro !== "" || fotoOcupada || guarda.ocupado() || enviando) return
    setEnviando(true)
    const resultado = await salvarPerfilComGuarda({
      guarda,
      // Voltar ao bairro que já estava gravado não é mudança.
      dados: campos.bairro === bairroAtual ? { ...campos, bairro: undefined } : campos,
      fotoNova,
      removerFoto,
      mensagem: (falha, acao) => mensagemDaFalha(falha, acao),
    })
    if (resultado.tipo !== "ignorado") aplicar(resultado)
    if (!montado.current) return
    setEnviando(false)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setErro(resultado.mensagem)
      return
    }
    limparRascunhoDoPerfil(escopo)
    setEditado(undefined)
    setFotoNova(undefined)
    setRemoverFoto(false)
    setTentou(false)
    setVersaoDoFormulario((atual) => atual + 1)
    void cliente.invalidateQueries({ queryKey: chaveDoPerfil(escopo) })
    void cliente.invalidateQueries({ queryKey: chaveDoAvatar(escopo) })
    // A foto anterior não volta: o servidor já a apagou. Só os campos têm Desfazer.
    const mudouFoto = fotoNova !== undefined || removerFoto
    const anteriores: CamposDoPerfil = {
      ...base,
      ...(resultado.bairro === undefined ? {} : { bairro: bairroAtual }),
    }
    avisar({
      texto: "Perfil atualizado.",
      ...(mudouFoto ? {} : { desfazer: () => void desfazer(anteriores) }),
    })
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-4 px-4 pt-2 pb-4">
      <header className="grid gap-1">
        <TituloDaOpcao>Editar perfil</TituloDaOpcao>
        <p className="text-corpo text-muted-foreground">Escolha como quer aparecer no Bivaque.</p>
      </header>
      <form
        key={versaoDoFormulario}
        className="grid gap-4"
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault()
          void salvar()
        }}
      >
        <Campo
          id="perfil-nome"
          rotulo="Nome de exibição"
          ajuda="Como você aparece nas suas publicações. Use até 80 caracteres."
          erro={mostrarErro("nome")}
          className="gap-2"
        >
          <Entrada
            id="perfil-nome"
            name="nome"
            value={campos.nome}
            maxLength={80}
            autoComplete="name"
            disabled={enviando}
            onChange={(evento) => alterar({ nome: evento.target.value })}
          />
        </Campo>

        <CampoDoBairro
          consulta={bairro}
          valor={campos.bairro ?? bairroAtual}
          erro={mostrarErro("bairro")}
          disabled={enviando}
          alterar={(novo) => alterar({ bairro: novo })}
        />

        <Campo
          id="perfil-bio"
          rotulo="Apresentação"
          opcional
          contador={`${campos.bio.length}/300`}
          erro={mostrarErro("bio")}
          className="gap-2"
        >
          <AreaDeTexto
            id="perfil-bio"
            name="bio"
            value={campos.bio}
            maxLength={300}
            cresce
            disabled={enviando}
            onChange={(evento) => alterar({ bio: evento.target.value })}
          />
        </Campo>

        <div className="grid gap-2">
          <span className="text-corpo-p font-semibold">Sua foto</span>
          <CampoFoto
            {...(previa === undefined ? {} : { foto: previa })}
            onChange={trocarFoto}
            ocupado={fotoOcupada}
            setOcupado={setFotoOcupada}
            rotuloAdicionar="Adicionar foto (opcional)"
            rotuloPrevia="Sua foto"
          />
        </div>

        <ErroDoCampo>{erro}</ErroDoCampo>
        <Botao
          type="submit"
          cheio
          carregando={enviando}
          textoCarregando="Salvando"
          disabled={bloqueado || enviando}
        >
          Salvar alterações
        </Botao>
      </form>
    </div>
  )
}
