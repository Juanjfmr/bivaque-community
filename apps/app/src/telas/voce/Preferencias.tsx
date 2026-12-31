import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import type { PreferenciasDeAviso } from "@/lib/dados/avisos"
import { Acordeao, Botao, Chip, ErroDoCampo, Esqueleto, Interruptor, Segmentado } from "@/src/ds"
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
  AVISOS_DO_BIVAQUE,
  CANAIS_DE_AVISO,
  canalLigado,
  canalLigadoEmAlgum,
  comCanal,
  comCanalEmTodos,
  comResumoDaCidade,
  comTipoDeAviso,
  ehResumoDaCidade,
  TIPOS_DE_AVISO,
} from "@/src/voce/preferencias"
import { FalhaDaSecao, SemConexaoDaSecao, SemPermissaoDaSecao } from "./Estados"
import { TituloDaOpcao } from "./TituloDaOpcao"

/** Um interruptor por canal, para quem quer decidir de uma vez só. */
const CANAIS_GERAIS = [
  { canal: "push", rotulo: "Avisar no celular", ajuda: "Mesmo com o aplicativo fechado." },
  { canal: "email", rotulo: "Avisar por e-mail", ajuda: "Vai para o e-mail da sua conta." },
] as const

function LinhaDePreferencia({
  id,
  rotulo,
  ajuda,
  ligado,
  disabled,
  alterar,
}: {
  id: string
  rotulo: string
  ajuda: string
  ligado: boolean
  disabled: boolean
  alterar: (ligado: boolean) => void
}) {
  return (
    <label htmlFor={id} className="flex min-h-16 cursor-pointer items-center gap-4 py-3">
      <span className="min-w-0 flex-1">
        <b className="block text-corpo font-semibold wrap-break-word">{rotulo}</b>
        <span className="block text-corpo-p text-muted-foreground wrap-break-word">{ajuda}</span>
      </span>
      <Interruptor
        id={id}
        aria-label={rotulo}
        checked={ligado}
        disabled={disabled}
        onCheckedChange={(valor) => alterar(valor === true)}
      />
    </label>
  )
}

/** Preferências de aviso (`/voce?opcao=avisos`): tipos, canais, silêncio e o resumo da cidade. */
export function Preferencias() {
  const escopo = escopoDaConta()
  const router = useRouter()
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

  // Volta para quem abriu (Avisos ou Você); link direto não tem para onde voltar.
  const concluir = () => {
    if (router.history.canGoBack()) router.history.back()
    else void router.navigate({ href: "/voce" })
  }

  return (
    <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 px-4 pt-2 pb-4">
      <header className="grid gap-1">
        <TituloDaOpcao>Preferências de aviso</TituloDaOpcao>
        <p className="text-corpo text-muted-foreground">
          Escolha o que você quer receber e por onde os avisos chegam.
        </p>
        {!consulta.data.configurado && (
          <p className="text-corpo-p text-muted-foreground">
            Até a primeira mudança valem as escolhas padrão.
          </p>
        )}
      </header>

      <div className="divide-y divide-linha rounded-folha bg-card px-4">
        {TIPOS_DE_AVISO.map((item) => (
          <LinhaDePreferencia
            key={item.tipo}
            id={`tipo-aviso-${item.tipo}`}
            rotulo={item.rotulo}
            ajuda={item.ajuda}
            ligado={preferencias[chaveDoTipo(item.tipo)]}
            disabled={salvando}
            alterar={(ligado) => void aplicar(comTipoDeAviso(preferencias, item.tipo, ligado))}
          />
        ))}
        {AVISOS_DO_BIVAQUE.map((item) => (
          <LinhaDePreferencia
            key={item.id}
            id={`aviso-${item.id}`}
            rotulo={item.rotulo}
            ajuda={item.ajuda}
            ligado={preferencias[item.id]}
            disabled={salvando}
            alterar={(ligado) => void aplicar({ ...preferencias, [item.id]: ligado })}
          />
        ))}
        <LinhaDePreferencia
          id="aviso-convites"
          rotulo="Chave Familiar"
          ajuda="Quando alguém aceita seu convite."
          ligado={preferencias.convites}
          disabled={salvando}
          alterar={(convites) => void aplicar({ ...preferencias, convites })}
        />
        {CANAIS_GERAIS.map((item) => (
          <LinhaDePreferencia
            key={item.canal}
            id={`canal-aviso-${item.canal}`}
            rotulo={item.rotulo}
            ajuda={item.ajuda}
            ligado={canalLigadoEmAlgum(preferencias, item.canal)}
            disabled={salvando}
            alterar={(ligado) => void aplicar(comCanalEmTodos(preferencias, item.canal, ligado))}
          />
        ))}
        <LinhaDePreferencia
          id="aviso-silencio"
          rotulo="Horário de silêncio"
          ajuda="Das 22h às 7h, só na central: sem tocar o celular e sem o ponto no sino."
          ligado={preferencias.silencio}
          disabled={salvando}
          alterar={(silencio) => void aplicar({ ...preferencias, silencio })}
        />
      </div>

      <section aria-labelledby="titulo-resumo-cidade" className="grid gap-2">
        <h2 id="titulo-resumo-cidade" className="disp text-titulo-3">
          O que tem hoje
        </h2>
        <p className="text-corpo-p text-muted-foreground">
          Um resumo da sua cidade por e-mail, nunca um aviso por anúncio.
        </p>
        <Segmentado
          rotulo="Frequência do resumo"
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

      <Acordeao
        itens={[
          {
            id: "canais",
            titulo: "Escolher por onde cada aviso chega",
            conteudo: (
              <div className="divide-y divide-linha text-foreground">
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
                {AVISOS_DO_BIVAQUE.map((item) => (
                  <fieldset key={item.id} className="grid min-w-0 gap-2 py-3">
                    <legend className="text-corpo font-semibold">{item.rotulo}</legend>
                    <div className="flex flex-wrap gap-2">
                      <Chip
                        on={preferencias[item.noCelular]}
                        disabled={salvando}
                        onClick={() =>
                          void aplicar({
                            ...preferencias,
                            [item.noCelular]: !preferencias[item.noCelular],
                          })
                        }
                      >
                        Celular
                      </Chip>
                    </div>
                  </fieldset>
                ))}
              </div>
            ),
          },
        ]}
      />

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
      <Botao variante="texto" className="justify-self-center" onClick={concluir}>
        Concluir
      </Botao>
    </div>
  )
}

function chaveDoTipo(tipo: (typeof TIPOS_DE_AVISO)[number]["tipo"]) {
  return tipo === "product_news" ? "productNews" : tipo
}
