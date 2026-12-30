import { useQuery } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import {
  Botao,
  CampoBusca,
  CartaoObjeto,
  Escudo,
  GrupoEscolha,
  Icon,
  LinhaEscolha,
  type NomeIcone,
  NumeroAnimado,
} from "@/src/ds"
import { consultaDeOpcoes, QUEM_ATENDE } from "@/src/entrada/opcoes"
import { nomeDoPedido, precisaDeTexto, type ViaEscolhida } from "@/src/entrada/respostas-iniciais"
import { ATALHOS } from "@/src/inicio/atalhos"
import { Chega, MolduraDaEntrada, PedidoFeito } from "./MolduraDaEntrada"

const ICONES: Readonly<Record<string, NomeIcone>> = {
  aparelho: "kitchen",
  conserto: "handyman",
  faxina: "cleaning_services",
  comida: "restaurant",
  usado: "chair",
  frete: "local_shipping",
  festa: "celebration",
  beleza: "content_cut",
}

/** O pedido escolhido, repetido acima da pergunta seguinte; nada para quem só quer olhar. */
export function PedidoDaPessoa({ precisa }: { precisa: string }) {
  const nome = nomeDoPedido(precisa)
  return nome === "" ? null : <PedidoFeito icone={ICONES[precisa] ?? "search"}>{nome}</PedidoFeito>
}

export function PassoPrecisa({
  cidade,
  seguir,
  voltar,
}: {
  cidade: string
  seguir: (precisa: string) => void
  voltar: () => void
}) {
  const [texto, setTexto] = useState("")
  const [tocado, setTocado] = useState("")
  const espera = useRef(0)
  const escreveu = texto.trim().length > 1
  useEffect(() => () => window.clearTimeout(espera.current), [])

  function tocar(id: string) {
    if (tocado) return
    setTocado(id)
    // o cartão acende antes de a tela andar
    espera.current = window.setTimeout(() => seguir(id), 190)
  }

  return (
    <MolduraDaEntrada
      passo="precisa"
      titulo="Do que você precisa hoje?"
      descricao={`Mostramos quem resolve em ${cidade}.`}
      barra={2}
      voltar={voltar}
    >
      <form
        className="grid gap-2"
        onSubmit={(evento) => {
          evento.preventDefault()
          if (escreveu) seguir(precisaDeTexto(texto))
        }}
      >
        <CampoBusca
          valor={texto}
          onChange={setTexto}
          placeholder="Escreva, como “chaveiro”"
          rotulo="Escreva do que você precisa"
        />
        {escreveu && (
          <Botao type="submit" cheio iconeDireita="arrow_forward">
            Procurar
          </Botao>
        )}
      </form>
      <div className="grid grid-cols-2 gap-3">
        {ATALHOS.map(({ id, rotulo, imagem }, i) => (
          <Chega key={id} i={i}>
            <CartaoObjeto
              imagem={imagem}
              titulo={rotulo}
              marcado={tocado === id}
              onClick={() => tocar(id)}
            />
          </Chega>
        ))}
      </div>
      <Botao variante="texto" cheio onClick={() => seguir("")}>
        Só quero olhar
      </Botao>
    </MolduraDaEntrada>
  )
}

const COM_A_CONTA: readonly (readonly [NomeIcone, string])[] = [
  ["storefront", "Negócios que atendem na sua cidade"],
  ["forum", "Perguntas e indicações de outras famílias"],
  ["sell", "O que as famílias vendem perto de você"],
]

function Lista({ itens }: { itens: readonly (readonly [NomeIcone, string])[] }) {
  return (
    <ul className="grid gap-3 px-1">
      {itens.map(([icone, texto]) => (
        <li key={texto} className="flex items-center gap-3 text-corpo-p text-muted-foreground">
          <Icon name={icone} className="text-titulo-3 text-primary" />
          {texto}
        </li>
      ))}
    </ul>
  )
}

/** O número sobe quando a tela chega; o leitor de tela ouve o valor certo de uma vez. */
function TituloComTotal({ total }: { total: number }) {
  const [valor, setValor] = useState(0)
  useEffect(() => {
    const id = window.setTimeout(() => setValor(total), 380)
    return () => window.clearTimeout(id)
  }, [total])
  const opcoes = total === 1 ? "opção para você" : "opções para você"
  return (
    <>
      <span className="sr-only">{`${total.toLocaleString("pt-BR")} ${opcoes}`}</span>
      <span aria-hidden="true" className="flex flex-wrap items-baseline gap-x-2">
        <NumeroAnimado valor={valor} className="text-display" /> {opcoes}
      </span>
    </>
  )
}

/**
 * A resposta ao pedido. Sem conta o servidor diz só quantos negócios há, sem nome
 * nem exemplo (F01 R10). Quando não há número a mostrar, a tela diz o que a conta traz.
 */
export function PassoResposta({
  precisa,
  cidade,
  cidadeIbge,
  criar,
  entrar,
  voltar,
}: {
  precisa: string
  cidade: string
  cidadeIbge: string
  criar: () => void
  entrar: () => void
  voltar: () => void
}) {
  const consulta = useQuery(consultaDeOpcoes(cidadeIbge, precisa))
  const quem = QUEM_ATENDE[precisa] ?? ""
  const total = consulta.data
  const textos = consulta.isLoading
    ? { titulo: `Procurando em ${cidade}…`, descricao: `${quem} em ${cidade}.` }
    : total === undefined
      ? precisa === "usado"
        ? {
            titulo: "Os desapegos ficam entre as famílias",
            descricao:
              "Outras famílias militares vendem o que não usam mais. Crie sua conta para ver.",
          }
        : {
            titulo: "Isso aparece com a sua conta",
            descricao: `${nomeDoPedido(precisa)} · ${cidade}. Assim que você entrar, o app abre no que você pediu.`,
          }
      : total === 0
        ? {
            titulo: "Ainda não temos esse serviço",
            descricao: `Ninguém apareceu para “${nomeDoPedido(precisa)}” em ${cidade}. Crie a conta e pergunte às famílias: quem já precisou costuma saber.`,
          }
        : { titulo: <TituloComTotal total={total} />, descricao: `${quem} em ${cidade}.` }
  return (
    <MolduraDaEntrada
      passo="resposta"
      {...textos}
      barra={4}
      voltar={voltar}
      rodape={
        <>
          {total !== undefined && total > 0 && (
            <p className="pb-2 text-center text-corpo-p text-balance text-muted-foreground">
              Crie a conta para chamar e perguntar a quem já contratou.
            </p>
          )}
          <Botao tamanho="g" cheio onClick={criar}>
            Criar conta
          </Botao>
          <Botao variante="texto" cheio onClick={entrar}>
            Já tenho conta
          </Botao>
        </>
      }
    >
      <Chega i={1}>
        <Lista itens={COM_A_CONTA} />
      </Chega>
    </MolduraDaEntrada>
  )
}

const GARANTIAS: readonly (readonly [NomeIcone, string])[] = [
  ["groups", "Só famílias militares participam"],
  ["lock", "Sua unidade militar só aparece se você quiser"],
]

/** Como a pessoa vai confirmar que é de família militar. A conta por e-mail vem em seguida. */
export function PassoParticipar({
  escolher,
  pedir,
  entrar,
  voltar,
}: {
  escolher: (via: Exclude<ViaEscolhida, "">) => void
  pedir: () => void
  entrar: () => void
  voltar: () => void
}) {
  return (
    <MolduraDaEntrada
      passo="participar"
      centro
      ajuda
      antes={
        <Escudo className="mx-auto -mt-1 mb-2 size-24 [@media(max-height:739px)]:-mt-3 [@media(max-height:739px)]:mb-1 [@media(max-height:739px)]:size-16" />
      }
      titulo="Crie sua conta"
      descricao="Escolha como confirmar. Antes, mandamos um código para o seu e-mail."
      voltar={voltar}
    >
      <Chega i={0}>
        <h2 className="px-1 pb-2 text-corpo-p font-semibold text-muted-foreground">Sou militar</h2>
        <GrupoEscolha>
          <LinhaEscolha
            icone="badge"
            titulo="CPF"
            descricao="Entre com qualquer e-mail ou o Google e confira o CPF"
            onClick={() => escolher("cpf")}
          />
          <LinhaEscolha
            icone="email"
            titulo="E-mail institucional"
            descricao="Receba o código no .mil.br e confira o CPF"
            onClick={() => escolher("militar")}
          />
        </GrupoEscolha>
      </Chega>
      <Chega i={1}>
        <h2 className="px-1 pb-2 text-corpo-p font-semibold text-muted-foreground">
          Sou da família
        </h2>
        <GrupoEscolha>
          <LinhaEscolha
            icone="key"
            titulo="Tenho uma Chave Familiar"
            descricao="O código que veio no convite"
            onClick={() => escolher("familiar")}
          />
          <LinhaEscolha
            icone="forum"
            titulo="Não tenho a chave"
            descricao="Peça o convite ao militar da sua família"
            onClick={pedir}
          />
        </GrupoEscolha>
      </Chega>
      <Chega i={3}>
        <Lista itens={GARANTIAS} />
      </Chega>
      <Botao variante="texto" cheio onClick={entrar}>
        Já tenho conta
      </Botao>
    </MolduraDaEntrada>
  )
}
