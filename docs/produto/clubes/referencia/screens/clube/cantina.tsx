import { Botao, BotaoIcone, Etiqueta, contar, toast } from "@/ds"
import { copiar } from "@/lib/copiar"
import { abrirFolha } from "@/app/store"
import { avisarPagamento, porNoPedido } from "@/app/clube"
import { CARDAPIO, dataCheia, mensalidadesDe, nomeDoMes, quantosNo, totalDe, type PedidoCantina } from "@/data/clube"
import { LUGAR } from "./arte"
import { Linha, Marca, Moldura, MolduraLugar, blocoLista, tituloParte, useClube } from "./pecas"

export const EstadoPedido = ({ p }: { p: PedidoCantina }) => (p.estado === "pronto" ? <Marca tom="sucesso" icone="check_circle">Pronto para retirar</Marca> : <Marca tom="ceu" icone="schedule">Preparando</Marca>)
export const resumo = (itens: Record<string, number>) => CARDAPIO.filter((p) => itens[p.id]).map((p) => `${itens[p.id]} ${p.nome.toLowerCase()}`).join(", ")

export function TelaCardapio() {
  const { d } = useClube()
  const n = quantosNo(d.carrinho)
  return (
    <MolduraLugar
      foto={LUGAR.cantina}
      titulo="Cardápio"
      descricao="Peça daqui e retire no balcão. Você paga na hora de retirar."
      rodape={n > 0 && <Botao cheio tamanho="g" onClick={() => abrirFolha({ tipo: "clube", qual: "pedido" })}>Ver pedido, {contar(n, "item", "itens")}, R$ {totalDe(d.carrinho)}</Botao>}
    >
      {d.pedidos.length > 0 && (
        <div className={blocoLista + " mt-2"}>
          {d.pedidos.slice(0, 2).map((p) => <Linha key={p.id} icone="restaurant" titulo={`Pedido ${p.numero}`} desc={resumo(p.itens)} extra={<EstadoPedido p={p} />} onClick={() => abrirFolha({ tipo: "clube", qual: "pedido", id: p.id })} />)}
        </div>
      )}
      {["Pratos", "Porções", "Bebidas"].map((g) => (
        <section key={g} aria-label={g}>
          <h2 className={tituloParte}>{g}</h2>
          <ul className="divide-y divide-linha px-4">
            {CARDAPIO.filter((p) => p.grupo === g).map((p) => {
              const q = d.carrinho[p.id] || 0
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
                  <div className="min-w-0 flex-1 basis-40">
                    <h3 className="text-corpo leading-6 font-semibold">{p.nome}</h3>
                    <p className="text-corpo-p leading-5 text-muted-foreground">{p.desc}</p>
                    <p className="num mt-1 text-corpo leading-6 font-semibold text-primary">R$ {p.preco}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {q > 0 && (
                      <>
                        <BotaoIcone variante="tonal" icone="remove" rotulo={`Tirar ${p.nome}`} onClick={() => porNoPedido(p.id, q - 1)} />
                        <b className="num min-w-7 text-center text-subtitulo" aria-live="polite">{q}</b>
                      </>
                    )}
                    <BotaoIcone variante={q ? "tonal" : "principal"} icone="add" rotulo={`Pôr ${p.nome}`} disabled={q >= 20} onClick={() => porNoPedido(p.id, q + 1)} />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </MolduraLugar>
  )
}

export function TelaMensalidade() {
  const { d } = useClube()
  const [atual, ...antes] = mensalidadesDe(d)
  const mes = (k: string) => { const t = nomeDoMes(k); return t[0].toUpperCase() + t.slice(1) }
  async function pagar() {
    if (!(await copiar("CODIGO-DE-EXEMPLO-SEM-VALOR"))) return toast.error("Não deu para copiar. Tente de novo.")
    toast("Código copiado. Cole no aplicativo do seu banco.")
    avisarPagamento(atual.id)
  }
  return (
    <Moldura titulo="Mensalidade">
      <section className="mx-4 mt-2 rounded-folha bg-primary p-5 text-primary-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-corpo leading-6 font-medium">{mes(atual.mes)}</p>
          {atual.estado === "paga" ? <Marca tom="sucesso" icone="check_circle">Paga</Marca> : atual.estado === "esperando" ? <Marca tom="ceu" icone="schedule">Esperando o pagamento</Marca> : <Etiqueta tom="primaria">Em aberto</Etiqueta>}
        </div>
        <p className="disp num mt-1 text-display leading-tight font-extrabold">R$ {atual.valor}</p>
        <p className="mt-1 text-corpo-p leading-5 opacity-85">{atual.estado === "paga" ? "Tudo em dia. Obrigado!" : atual.estado === "esperando" ? "Quando o pagamento cair, ela aparece como paga." : `Vence em ${dataCheia(atual.vence)}. Vale para a família toda.`}</p>
        {atual.estado !== "paga" && <Botao variante="contorno" cheio icone="content_copy" className="mt-4" onClick={pagar}>{atual.estado === "esperando" ? "Copiar de novo" : "Copiar código Pix"}</Botao>}
      </section>
      <h2 className={tituloParte}>Meses anteriores</h2>
      <ul className={blocoLista}>
        {antes.map((m) => (
          <li key={m.id} className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            <span className="mr-auto"><b className="block text-corpo leading-6 font-semibold">{mes(m.mes)}</b><span className="num block text-corpo-p leading-5 text-muted-foreground">R$ {m.valor}</span></span>
            <Marca tom="sucesso" icone="check_circle">Paga</Marca>
          </li>
        ))}
      </ul>
      <Botao variante="texto" className="mt-3 ml-1" onClick={() => abrirFolha({ tipo: "clube", qual: "mensagem", id: "Associação e pagamento" })}>Falar sobre pagamento</Botao>
    </Moldura>
  )
}
