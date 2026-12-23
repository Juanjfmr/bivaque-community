import * as React from "react"
import { Avatar, Botao, CampoBusca, Estado, LinhaAjuste, SeloFila } from "@/ds"
import { norm } from "@/data/engine"
import { abrirClube, abrirFolha, useEstado } from "@/app/store"
import { desistirDaEntrada } from "@/app/clube"
import { CLUBES, DEPENDENTES, categoriaDe, clubeDe, codigoNovo, dataCheia, vencido } from "@/data/clube"
import { quando } from "./gente"
import { Codigo, EtiquetaVinculo, FaixaVinculo, Linha, Moldura, blocoLista, tituloParte, useClube, Marca } from "./pecas"

const iniciaisDe = (n: string) => n.split(/\s+/).filter(Boolean).filter((_, i, a) => i === 0 || i === a.length - 1).map((p) => p[0]).join("").toUpperCase()

export function TelaCarteirinha() {
  const { e, v, clube } = useClube()
  const [codigo, setCodigo] = React.useState(codigoNovo)
  const passada = !!v && vencido(v)
  return (
    <Moldura aba="carteirinha" titulo="Carteirinha" descricao={passada ? undefined : "Mostre na entrada do clube."}>
      {v && (
        <>
          <article className="mx-4 mt-2 overflow-hidden rounded-folha bg-primary text-primary-foreground">
            <div className="flex items-center gap-3 px-5 pt-5">
              <p className="disp min-w-0 flex-1 text-titulo-3 leading-7 font-semibold">{clube.nome}</p>
              <EtiquetaVinculo v={v} />
            </div>
            <div className="flex items-center gap-3 px-5 pt-5">
              <Avatar foto={e.foto} iniciais={iniciaisDe(e.nome) || undefined} className="ring-2 ring-primary-foreground/40" />
              <div className="min-w-0 flex-1">
                <p className="text-subtitulo leading-6 font-semibold [overflow-wrap:anywhere]">{e.nome || "Sócio"}</p>
                <p className="text-corpo-p leading-5 opacity-85">{categoriaDe(v.categoria).nome}</p>
              </div>
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-3 px-5 pt-5">
              <div><dt className="text-legenda opacity-85">Número</dt><dd className="num text-corpo leading-6 font-semibold">{v.numero}</dd></div>
              <div><dt className="text-legenda opacity-85">{passada ? "Venceu em" : "Vale até"}</dt><dd className="num text-corpo leading-6 font-semibold">{dataCheia(v.validade)}</dd></div>
            </dl>
            <div className="m-2 mt-5 rounded-folha bg-background px-4 pt-3 pb-5 text-foreground">
              <Codigo valor={codigo} rotulo="Código da carteirinha" apagado={passada} />
              {passada ? (
                <p className="pt-2 text-center text-corpo leading-6 font-semibold text-destructive">Carteirinha vencida. Este código não abre a entrada.</p>
              ) : (
                <div className="pt-1 text-center">
                  <p className="text-corpo-p leading-5 text-muted-foreground">O código muda toda vez que você abre esta tela.</p>
                  <Botao variante="texto" icone="refresh" onClick={() => setCodigo(codigoNovo())}>Gerar outro código</Botao>
                </div>
              )}
            </div>
          </article>
          <div className="pt-4"><FaixaVinculo v={v} /></div>
        </>
      )}
    </Moldura>
  )
}

export function TelaFamilia() {
  const { v } = useClube()
  return (
    <Moldura titulo="Família e associação">
      {v && (
        <>
          <FaixaVinculo v={v} />
          <h2 className={tituloParte}>Sua associação</h2>
          <section className="mx-4 rounded-folha bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-corpo leading-6 font-semibold">{categoriaDe(v.categoria).nome}</p>
              <EtiquetaVinculo v={v} />
            </div>
            <p className="mt-1 text-corpo-p leading-5 text-muted-foreground">Número {v.numero}. {vencido(v) ? "Venceu" : "Vale até"} {vencido(v) && "em "}{dataCheia(v.validade)}.</p>
            {!v.pedido && !vencido(v) && <Botao variante="tonal" className="mt-3" onClick={() => abrirFolha({ tipo: "clube", qual: "renovar" })}>Pedir renovação</Botao>}
          </section>
          <h2 className={tituloParte}>Sua família no clube</h2>
          <ul className={blocoLista}>
            {DEPENDENTES.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar iniciais={iniciaisDe(p.nome)} />
                <div className="min-w-0 flex-1">
                  <p className="text-corpo leading-6 font-semibold">{p.nome}</p>
                  <p className="text-corpo-p leading-5 text-muted-foreground">{p.parentesco}, {p.idade} anos{p.idade < 18 ? ". Entra com você e não tem conta própria." : ""}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="px-4 pt-3 text-corpo-p leading-5 text-muted-foreground">Para incluir ou tirar alguém, fale com o clube.</p>
          <Botao variante="texto" className="ml-1" onClick={() => abrirFolha({ tipo: "clube", qual: "mensagem", id: "Família e dependentes" })}>Falar sobre a família</Botao>
          <div className={blocoLista + " mt-6"}>
            <LinhaAjuste icone="pool" titulo="Entrar em outro clube" desc="Você pode ser sócio de mais de um." onClick={() => abrirClube("entrar")} />
          </div>
        </>
      )}
    </Moldura>
  )
}

export function TelaFalarClube() {
  const { e, d } = useClube()
  return (
    <Moldura titulo="Falar com o clube" descricao="Sua mensagem vai para a secretaria." rodape={<Botao cheio tamanho="g" icone="edit" onClick={() => abrirFolha({ tipo: "clube", qual: "mensagem" })}>Nova mensagem</Botao>}>
      {d.mensagens.length ? (
        <div className={blocoLista}>
          {d.mensagens.map((m) => (
            <Linha
              key={m.id}
              icone="forum"
              titulo={m.assunto}
              desc={`${quando(m.em)}. Protocolo ${m.protocolo}`}
              extra={e.fila.has(m.id) ? <SeloFila /> : m.resposta ? <Marca tom="sucesso" icone="check_circle">Respondida</Marca> : <Marca tom="ceu" icone="schedule">Esperando resposta</Marca>}
              onClick={() => abrirFolha({ tipo: "clube", qual: "protocolo", id: m.id })}
            />
          ))}
        </div>
      ) : (
        <Estado ilustracao="docs" titulo="Nenhuma mensagem ainda" descricao="Escreva sobre reservas, associação ou algo quebrado. Você acompanha a resposta por aqui." />
      )}
    </Moldura>
  )
}

export function TelaEntrar() {
  const e = useEstado()
  const [q, setQ] = React.useState("")
  const analise = e.clube.vinculos.filter((v) => v.estado === "analise")
  const fora = CLUBES.filter((c) => !e.clube.vinculos.some((v) => v.clube === c.id))
  const lista = fora.filter((c) => norm(c.nome + " " + c.cidade).includes(norm(q.trim())))
  return (
    <Moldura semVinculo titulo="Entrar em um clube" descricao="Escolha o clube e envie o pedido. Quem aprova é o próprio clube.">
      {analise.map((v) => (
        <section key={v.clube} className="mx-4 mb-3 rounded-folha bg-secondary p-4 text-secondary-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-subtitulo leading-6 font-semibold">{clubeDe(v.clube).nome}</h2>
            <Marca tom="contorno" icone="schedule">Em análise</Marca>
          </div>
          <p className="mt-1 text-corpo-p leading-5">
            Pedido enviado em {quando(v.pedido?.em || 0)}, como {categoriaDe(v.categoria).nome}. Protocolo {v.pedido?.protocolo}. Quando o clube aprovar, ele aparece no Explorar.
          </p>
          <Botao variante="texto" className="-ml-4" onClick={() => desistirDaEntrada(v.clube)}>Retirar pedido</Botao>
        </section>
      ))}
      {fora.length > 0 && (
        <div className="px-4 py-2"><CampoBusca rotulo="Buscar clube" placeholder="Nome do clube ou cidade" valor={q} onChange={setQ} onLimpar={() => setQ("")} /></div>
      )}
      {lista.length ? (
        <div className={blocoLista}>
          {lista.map((c) => (
            <LinhaAjuste key={c.id} icone="pool" titulo={c.nome} desc={`${c.cidade}. ${c.descricao}`} onClick={() => abrirFolha({ tipo: "clube", qual: "pedir", id: c.id })} />
          ))}
        </div>
      ) : fora.length ? (
        <Estado titulo="Não achamos esse clube" descricao="Confira o nome ou busque pela cidade." acao="Limpar busca" onAcao={() => setQ("")} />
      ) : null}
    </Moldura>
  )
}
