import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import type { PreferenciasDeAviso } from "@/lib/dados/avisos"
import { Chip, ErroDoCampo, Esqueleto, Interruptor, Segmentado } from "@/src/ds"
import { chaveDeEnvio, criarGuardaDeEnvio } from "@/src/perguntas/envio"
import { escopoDaConta } from "@/src/sessao/cache"
import {
  chaveDasPreferencias,
  gravarNaContaSeMesmoEscopo,
  usePreferenciasDeAviso,
} from "@/src/voce/consulta"
import { tentarSalvarPreferencias } from "@/src/voce/envio"
import { mensagemDaFalha, telaDaLeitura } from "@/src/voce/falha"
import {
  CANAIS_DE_AVISO,
  canalLigado,
  comCanal,
  comResumoDaCidade,
  comTipoDeAviso,
  ehResumoDaCidade,
  TIPOS_DE_AVISO,
} from "@/src/voce/preferencias"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"

/** Preferências de aviso (`/voce?opcao=avisos`): tipos, resumo da cidade e canais. */
export function Preferencias() {
  const escopo = escopoDaConta()
  const consulta = usePreferenciasDeAviso()
  const cliente = useQueryClient()
  const guarda = useRef(criarGuardaDeEnvio(chaveDeEnvio(escopo, "preferencias"))).current
  const montado = useRef(true)
  const [editadas, setEditadas] = useState<PreferenciasDeAviso | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState("")
  const [aviso, setAviso] = useState("")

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
        titulo="Não foi possível abrir as preferências de aviso"
        erro={consulta.error}
        acao="preferencias"
      />
    )
  }
  if (tela === "sem-conexao") {
    return <SemConexaoDaSecao tentar={() => void consulta.refetch()} />
  }
  if (tela === "erro" || tela === "indisponivel" || consulta.data === undefined) {
    return (
      <FalhaDaSecao
        titulo="Não carregou as preferências de aviso"
        erro={consulta.error}
        acao="preferencias"
        tentar={() => void consulta.refetch()}
      />
    )
  }

  const preferencias = editadas ?? consulta.data.preferencias

  const aplicar = async (proximo: typeof preferencias) => {
    if (salvando || guarda.ocupado()) return
    const anterior = consulta.data?.preferencias ?? null
    setEditadas(proximo)
    setErro("")
    setAviso("")
    setSalvando(true)
    const resultado = await tentarSalvarPreferencias({
      guarda,
      preferencias: proximo,
      mensagem: (falha) => mensagemDaFalha(falha, "preferencias"),
    })
    if (resultado.tipo === "enviado") {
      gravarNaContaSeMesmoEscopo(cliente, escopo, chaveDasPreferencias(escopo), {
        preferencias: resultado.valor,
        configurado: true,
      })
    }
    if (!montado.current) return
    setSalvando(false)
    if (resultado.tipo === "ignorado") return
    if (resultado.tipo === "falha") {
      setEditadas(anterior)
      setErro(resultado.mensagem)
      return
    }
    setEditadas(resultado.valor)
    setAviso("Preferências salvas.")
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      <header className="grid gap-1">
        <h1 className="disp text-titulo-2">Preferências de avisos</h1>
        <p className="text-corpo text-muted-foreground">
          Escolha o que você quer receber e por onde os avisos chegam.
        </p>
        {!consulta.data.configurado && (
          <p className="text-corpo-p text-muted-foreground">
            Até a primeira mudança valem as escolhas padrão.
          </p>
        )}
      </header>

      <section aria-labelledby="titulo-tipos-de-aviso" className="grid gap-2">
        <h2 id="titulo-tipos-de-aviso" className="disp text-titulo-3">
          O que avisar
        </h2>
        <div className="divide-y divide-linha rounded-folha bg-card px-4">
          {TIPOS_DE_AVISO.map((item) => (
            <label
              key={item.tipo}
              htmlFor={`tipo-aviso-${item.tipo}`}
              className="flex min-h-16 cursor-pointer items-center gap-4 py-3"
            >
              <span className="min-w-0 flex-1">
                <b className="block text-corpo font-semibold wrap-break-word">{item.rotulo}</b>
                <span className="block text-corpo-p text-muted-foreground wrap-break-word">
                  {item.ajuda}
                </span>
              </span>
              <Interruptor
                id={`tipo-aviso-${item.tipo}`}
                aria-label={item.rotulo}
                checked={preferencias[chaveDoTipo(item.tipo)]}
                disabled={salvando}
                onCheckedChange={(ligado) =>
                  void aplicar(comTipoDeAviso(preferencias, item.tipo, ligado === true))
                }
              />
            </label>
          ))}
        </div>
      </section>

      <section aria-labelledby="titulo-resumo-cidade" className="grid gap-2">
        <h2 id="titulo-resumo-cidade" className="disp text-titulo-3">
          Resumo da cidade
        </h2>
        <p className="text-corpo-p text-muted-foreground">
          Um resumo do que aconteceu na sua cidade por e-mail.
        </p>
        <Segmentado
          rotulo="Frequência do resumo da cidade"
          ops={[
            ["off", "Não receber"],
            ["daily", "Diário"],
            ["weekly", "Semanal"],
          ]}
          valor={preferencias.resumoCidade}
          onChange={(valor) => {
            if (ehResumoDaCidade(valor)) void aplicar(comResumoDaCidade(preferencias, valor))
          }}
        />
      </section>

      <section aria-labelledby="titulo-canais-de-aviso" className="grid gap-2">
        <h2 id="titulo-canais-de-aviso" className="disp text-titulo-3">
          Canais por aviso
        </h2>
        <p className="text-corpo-p text-muted-foreground">
          Escolha por onde cada tipo de aviso pode chegar. O aplicativo, o e-mail e o celular seguem
          as escolhas ligadas aqui.
        </p>
        <div className="divide-y divide-linha rounded-folha bg-card px-4">
          {TIPOS_DE_AVISO.map((item) => (
            <fieldset key={item.tipo} className="grid min-w-0 gap-2 py-3">
              <legend className="text-corpo font-semibold">{item.rotulo}</legend>
              <div className="flex flex-wrap gap-2">
                {CANAIS_DE_AVISO.map((canal) => {
                  const ligado = canalLigado(preferencias, item.tipo, canal.canal)
                  return (
                    <Chip
                      key={canal.canal}
                      on={ligado}
                      disabled={salvando}
                      onClick={() =>
                        void aplicar(comCanal(preferencias, item.tipo, canal.canal, !ligado))
                      }
                    >
                      {canal.rotulo}
                    </Chip>
                  )
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </section>

      <ErroDoCampo>{erro}</ErroDoCampo>
      {salvando && (
        <p role="status" className="text-corpo-p text-muted-foreground">
          Salvando…
        </p>
      )}
      {aviso !== "" && (
        <p role="status" className="text-corpo font-semibold text-ok">
          {aviso}
        </p>
      )}
    </div>
  )
}

function chaveDoTipo(tipo: (typeof TIPOS_DE_AVISO)[number]["tipo"]) {
  return tipo === "product_news" ? "productNews" : tipo
}
