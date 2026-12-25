import { useEffect, useRef, useState } from "react"
import {
  Botao,
  CampoBusca,
  CartaoObjeto,
  Forma,
  GrupoEscolha,
  Icon,
  LinhaEscolha,
  type NomeIcone,
} from "@/src/ds"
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

/**
 * A resposta ao pedido. Sem conta o servidor não lê negócio nenhum, então a tela
 * diz o que a conta mostra, sem número nem exemplo inventado (F01 R10).
 */
export function PassoResposta({
  precisa,
  cidade,
  criar,
  entrar,
  voltar,
}: {
  precisa: string
  cidade: string
  criar: () => void
  entrar: () => void
  voltar: () => void
}) {
  const usado = precisa === "usado"
  return (
    <MolduraDaEntrada
      passo="resposta"
      titulo={usado ? "Os desapegos ficam entre as famílias" : "Isso aparece com a sua conta"}
      descricao={
        usado
          ? "Outras famílias militares vendem o que não usam mais. Crie sua conta para ver."
          : `${nomeDoPedido(precisa)} · ${cidade}. Assim que você entrar, o app abre no que você pediu.`
      }
      barra={4}
      voltar={voltar}
      rodape={
        <>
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
  ["lock", "Sua unidade militar nunca aparece"],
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
        <span className="relative mx-auto mb-2 grid size-20 place-items-center [@media(max-height:739px)]:size-16">
          <Forma nome="biscoito12" className="absolute inset-0 text-ceu" />
          <Icon
            name="verified_user"
            fill
            className="relative text-display text-ceu-foreground [@media(max-height:739px)]:text-titulo-1"
          />
        </span>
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
            descricao="Peça ao militar da sua família"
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
