/* Vitrine do Design System: só em desenvolvimento, em /app/dev/ds. Dados inventados aqui, nunca no ds. */
import { type ReactNode, useState } from "react"
import * as ds from "@/src/ds"
import "./vitrine.css"

const nada = () => {}
const FOCO = "outline-3 outline-offset-2 outline-ring"

function Bloco({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <section aria-label={nome} className="grid grid-cols-1 gap-3 px-4 py-8">
      <h2 className="disp text-titulo-3">{nome}</h2>
      {children}
    </section>
  )
}

function Caso({ estado, children }: { estado: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <span className="text-legenda text-muted-foreground">{estado}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

const negocio: ds.Negocio = {
  nome: "Frio Norte",
  tipo: "Ar-condicionado",
  bairro: "Parque 10",
  icone: "ac_unit",
  forma: "biscoito9",
}

const fotos: ds.Midia[] = ["apartment", "kitchen", "interior", "crib", "cake", "friends.webp"].map(
  (nome) => ({
    tipo: "foto",
    aviso: nome === "apartment",
    src: `${import.meta.env.BASE_URL}demo/${nome.includes(".") ? nome : `${nome}.jpg`}`,
    largura: 800,
    altura: 600,
  }),
)

function Acoes() {
  return (
    <Bloco nome="Ações">
      {(["principal", "tonal", "contorno", "texto", "perigo", "ceu"] as const).map((v) => (
        <Caso key={v} estado={`Botao ${v}: normal, foco, desativado, carregando`}>
          <ds.Botao variante={v}>Salvar</ds.Botao>
          <ds.Botao variante={v} className={FOCO}>
            Salvar
          </ds.Botao>
          <ds.Botao variante={v} disabled>
            Salvar
          </ds.Botao>
          <ds.Botao variante={v} carregando textoCarregando="Salvando">
            Salvar
          </ds.Botao>
        </Caso>
      ))}
      <Caso estado="BotaoIcone">
        <ds.BotaoIcone icone="share" rotulo="Compartilhar" />
        <ds.BotaoIcone icone="share" rotulo="Compartilhar (foco)" className={FOCO} />
        <ds.BotaoIcone icone="share" rotulo="Compartilhar (desativado)" disabled />
        <ds.BotaoIcone icone="share" rotulo="Enviando" carregando />
        <ds.BotaoIcone icone="notifications" rotulo="Avisos" ponto tamanho="p" variante="tonal" />
        <ds.BotaoSalvar salvo={false} aoAlternar={nada} />
        <ds.BotaoSalvar salvo aoAlternar={nada} />
        <ds.BotaoCoracao on onClick={nada} />
      </Caso>
    </Bloco>
  )
}

function Escolhas() {
  const [valor, setValor] = useState("a")
  const [aberto, setAberto] = useState(false)
  const [marcado, setMarcado] = useState(true)
  const [faixa, setFaixa] = useState(40)
  const opcoes: [string, string][] = [
    ["a", "Perto"],
    ["b", "Na vila"],
    ["c", "Todos"],
  ]
  return (
    <Bloco nome="Escolhas">
      <ds.Segmentado ops={opcoes} valor={valor} onChange={setValor} rotulo="Onde" />
      <ds.Pilulas ops={opcoes} valor={valor} onChange={setValor} rotulo="Filtro" />
      <ds.GrupoBotoes
        opcoes={opcoes.map(([v, r]) => ({ valor: v, rotulo: r }))}
        valor={valor}
        onChange={setValor}
        rotulo="Grupo"
      />
      <Caso estado="Chip: normal, ligado, menu, foco, desativado">
        <ds.Chip>Aberto</ds.Chip>
        <ds.Chip on conta={2}>
          Entrega
        </ds.Chip>
        <ds.Chip menu>Ordenar</ds.Chip>
        <ds.Chip className={FOCO}>Foco</ds.Chip>
        <ds.Chip disabled>Fechado</ds.Chip>
      </Caso>
      <ds.CartoesDeEscolha
        rotulo="Condição"
        valor={valor}
        trocar={setValor}
        ops={[
          { v: "a", t: "Novo", icone: "auto_awesome" },
          { v: "b", t: "Usado", icone: "history" },
        ]}
      />
      <Caso estado="Caixa, rádio e interruptor: normal e desativado">
        <ds.Checkbox checked={marcado} onCheckedChange={setMarcado} aria-label="Aceito" />
        <ds.Checkbox disabled aria-label="Desativado" />
        <ds.RadioGrupo
          aria-label="Ordem"
          value={valor}
          onValueChange={(v) => setValor(String(v))}
          className="grid-flow-col justify-start gap-2"
        >
          <ds.Radio value="a" aria-label="A" />
          <ds.Radio value="b" aria-label="B" />
          <ds.Radio value="c" aria-label="C" disabled />
        </ds.RadioGrupo>
        <ds.Interruptor checked={marcado} onCheckedChange={setMarcado} aria-label="Avisos" />
        <ds.Interruptor disabled aria-label="Avisos desativados" />
      </Caso>
      <ds.Slider valor={faixa} onChange={setFaixa} rotulo="Distância" />
      <ds.FabMenu
        aberto={aberto}
        aoMudar={setAberto}
        opcoes={[
          { icone: "sell", titulo: "Desapego", texto: "Venda ou doe", onEscolher: nada },
          {
            icone: "forum",
            titulo: "Pergunta",
            texto: "Peça indicação",
            onEscolher: nada,
            trancada: true,
          },
        ]}
      />
    </Bloco>
  )
}

function Formularios() {
  const [texto, setTexto] = useState("")
  const [codigo, setCodigo] = useState("")
  const [preco, setPreco] = useState("")
  const [foto, setFoto] = useState<string>()
  const [varias, setVarias] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  return (
    <Bloco nome="Formulário">
      <ds.Campo
        id="v-nome"
        rotulo="Título"
        ajuda="Como aparece na lista"
        contador={`${texto.length}/60`}
      >
        <ds.Entrada value={texto} onChange={(ev) => setTexto(ev.target.value)} />
      </ds.Campo>
      <ds.Campo id="v-erro" rotulo="Bairro" erro="Informe o bairro">
        <ds.Entrada />
      </ds.Campo>
      <ds.Campo id="v-desativado" rotulo="Cidade" opcional>
        <ds.Entrada disabled placeholder="Desativado" />
      </ds.Campo>
      <ds.Campo id="v-texto" rotulo="Descrição">
        <ds.AreaDeTexto cresce />
      </ds.Campo>
      <ds.Campo id="v-lista" rotulo="Categoria">
        <ds.Selecao>
          <option>Casa</option>
          <option>Crianças</option>
        </ds.Selecao>
      </ds.Campo>
      <ds.CampoPreco valor={preco} onChange={setPreco} />
      <ds.CampoBusca valor={texto} onChange={setTexto} rotulo="Buscar" onFalar={nada} />
      <ds.CodigoOTP valor={codigo} alterar={setCodigo} autoFocus={false} />
      <ds.CodigoOTP valor="12" alterar={nada} erro="Código incompleto" autoFocus={false} />
      <ds.CampoFoto
        {...(foto ? { foto } : {})}
        onChange={setFoto}
        ocupado={ocupado}
        setOcupado={setOcupado}
      />
      <ds.CampoFotos
        fotos={varias}
        onChange={setVarias}
        ocupado={ocupado}
        setOcupado={setOcupado}
      />
      <ds.Formulario
        onSubmit={nada}
        rodape={<ds.RodapeFormulario rotulo="Publicar" motivo="Falta o título" />}
      >
        <span className="text-corpo-p">Rodapé com motivo do botão desligado.</span>
      </ds.Formulario>
    </Bloco>
  )
}

function Navegacao() {
  const [aba, setAba] = useState("explorar")
  const [filtro, setFiltro] = useState("a")
  return (
    <Bloco nome="Navegação">
      {/* a barra é a de verdade: embaixo no celular, ao lado em tela larga */}
      <ds.BarraNav
        atual={aba}
        aoTrocar={setAba}
        abas={[
          { id: "explorar", icone: "explore", rotulo: "Explorar" },
          { id: "comunidade", icone: "forum", rotulo: "Comunidade", novas: 2 },
          { id: "desapegos", icone: "sell", rotulo: "Desapegos" },
          { id: "salvos", icone: "bookmark", rotulo: "Salvos" },
        ]}
      />
      <div className="rounded-folha bg-card">
        <ds.BarraTopo
          titulo="Explorar"
          rolado
          direita={
            <ds.Menu
              itens={[
                { icone: "share", rotulo: "Compartilhar", aoEscolher: nada },
                { icone: "flag", rotulo: "Relatar", aoEscolher: nada, desativado: true },
              ]}
            />
          }
        />
        <ds.BarraVoltar titulo="Detalhe" onVoltar={nada} rolado />
      </div>
      <ds.Abas value={filtro} onValueChange={(v) => setFiltro(String(v))}>
        <ds.AbasLista>
          <ds.AbasGatilho value="a">Perguntas</ds.AbasGatilho>
          <ds.AbasGatilho value="b">Respostas</ds.AbasGatilho>
          <ds.AbasGatilho value="c" disabled>
            Salvos
          </ds.AbasGatilho>
        </ds.AbasLista>
        <ds.AbasConteudo value="a">Conteúdo A</ds.AbasConteudo>
        <ds.AbasConteudo value="b">Conteúdo B</ds.AbasConteudo>
      </ds.Abas>
      <Caso estado="Dica e menu suspenso">
        <ds.ProvedorDica>
          <ds.Dica>
            <ds.DicaGatilho render={<ds.Botao variante="tonal">Passe o mouse</ds.Botao>} />
            <ds.DicaConteudo>Dica curta</ds.DicaConteudo>
          </ds.Dica>
        </ds.ProvedorDica>
        <ds.MenuSuspenso>
          <ds.MenuSuspensoGatilho render={<ds.Botao variante="contorno">Ordenar</ds.Botao>} />
          <ds.MenuSuspensoConteudo>
            <ds.MenuSuspensoRadioGrupo value={filtro} onValueChange={(v) => setFiltro(String(v))}>
              <ds.MenuSuspensoRadioItem value="a">Recentes</ds.MenuSuspensoRadioItem>
              <ds.MenuSuspensoRadioItem value="b">Perto</ds.MenuSuspensoRadioItem>
            </ds.MenuSuspensoRadioGrupo>
            <ds.MenuSuspensoDivisor />
            <ds.MenuSuspensoItem onClick={nada}>Limpar</ds.MenuSuspensoItem>
          </ds.MenuSuspensoConteudo>
        </ds.MenuSuspenso>
      </Caso>
      <ds.TituloSecao
        titulo="Perto de você"
        sub="Indicados por famílias"
        acao="Ver todos"
        onAcao={nada}
      />
      <ds.LinhaAjuste icone="lock" titulo="Privacidade" desc="Quem vê o quê" onClick={nada} />
      <ds.LinhaAjuste icone="delete" titulo="Excluir a conta" variante="perigo" onClick={nada} />
      <ds.GrupoEscolha>
        <ds.LinhaEscolha icone="home" titulo="Já moro aqui" onClick={nada} />
        <ds.LinhaEscolha
          icone="local_shipping"
          titulo="Vou me mudar"
          descricao="Desativado"
          disabled
          onClick={nada}
        />
      </ds.GrupoEscolha>
    </Bloco>
  )
}

function Conteudo() {
  const [salvo, setSalvo] = useState(false)
  const [visor, setVisor] = useState<number>()
  const alternar = () => setSalvo((s) => !s)
  return (
    <Bloco nome="Conteúdo">
      <ds.LinhaNegocio
        negocio={negocio}
        status={{ forte: "Aberto", resto: " até 18h", tom: "ok" }}
        atributos={[{ texto: "Entrega", destaque: true }]}
        indicacoes={{ rotulo: "3 famílias indicam", voce: true }}
        salvo={salvo}
        destaque={["frio"]}
        aoAbrir={nada}
        aoAlternarSalvo={alternar}
      />
      <ds.LinhaCatalogo
        negocio={negocio}
        salvo={salvo}
        fala="Resolveu no mesmo dia"
        aoAbrir={nada}
        aoAlternarSalvo={alternar}
        onChamar={nada}
      />
      <ds.LinhaEsqueleto />
      <ds.Trilho rotulo="Negócios">
        {["ac_unit", "bakery_dining", "pets"].map((i) => (
          <ds.CartaoNegocio
            key={i}
            negocio={{ ...negocio, icone: i as ds.NomeIcone }}
            selo="Na vila"
            aoAbrir={nada}
          />
        ))}
        <ds.CartaoVitrine
          nome="Sem foto"
          detalhe="Padaria, Flores"
          nota={{ icone: "schedule", texto: "Aberto até 19h" }}
          onAbrir={nada}
        />
        <ds.CartaoFixa titulo="Escolas perto da vila" detalhe="8 respostas" onAbrir={nada} />
        <ds.CartaoDesapego titulo="Berço desmontável" preco={0} bairro="Vila" onAbrir={nada} />
        <ds.CartaoSalvo
          titulo="Frio Norte"
          detalhe="Parque 10"
          icone="bookmark"
          imagem={<ds.FotoDesapego />}
          onAbrir={nada}
          onTirar={nada}
        />
      </ds.Trilho>
      <div className="columns-2 gap-3 lg:columns-4">
        <ds.CartaoDesapego
          variante="grade"
          titulo="Mesa de jantar"
          preco={350}
          bairro="Flores"
          ha="há 2 h"
          naVila
          onAbrir={nada}
        />
        <ds.CartaoDesapego variante="grade" titulo="Bicicleta" preco={200} onAbrir={nada} />
      </div>
      <ds.CartaoPergunta
        tag="Escola"
        titulo="Qual escola tem período integral?"
        respostas={0}
        ha="há 1 h"
        onClick={nada}
      />
      <ds.CartaoResposta
        quem="Família do bloco B"
        ha="há 3 h"
        txt="A da esquina aceita matrícula o ano todo."
        uteis={4}
        util
        onUtil={nada}
      />
      <ds.BotaoNome nome="Marina Duarte" onClick={nada} />
      <ds.CartaoResposta quem="Você" ha="" txt="Enviando agora." uteis={0} enviando />
      <ds.CartaoDestaque
        sobretitulo="Minha mudança"
        icone="local_shipping"
        titulo="Faltam 3 passos"
        descricao="Escola, casa e saúde"
        ilustracao="mudanca"
        onClick={nada}
      />
      <ds.ListaDeslizavel onAcao={nada}>
        <ds.LinhaAjuste icone="bookmark" titulo="Deslize para remover" onClick={nada} />
      </ds.ListaDeslizavel>
      <ds.CapaNegocio nome="Frio Norte" altura={336} arte={{ id: "frio", icone: "mode_fan" }}>
        <ds.Selo tipo="dono" />
      </ds.CapaNegocio>
      <ds.Galeria fotos={fotos} altura={180} aoAbrir={setVisor} />
      <ds.MosaicoFotos fotos={fotos} aoAbrir={setVisor} />
      {visor !== undefined && (
        <ds.Visor
          fotos={fotos}
          inicio={visor}
          titulo="Frio Norte"
          textoAviso="O preço na imagem pode ter mudado. Confirme com o negócio."
          aoFechar={() => setVisor(undefined)}
        />
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,4.5rem),1fr))] gap-2">
        <ds.AtalhoObjeto imagem={fotos[0]?.src ?? ""} titulo="Faxina" marcado onClick={nada} />
        <ds.CartaoObjeto imagem={fotos[1]?.src ?? ""} titulo="Frete" onClick={nada} />
      </div>
      <Caso estado="Avatar, selos, etiquetas e carimbo">
        <ds.Avatar iniciais="AB" />
        <ds.Avatar tamanho="p" />
        <ds.Selo tipo="verificado" />
        <ds.Selo tipo="vila" />
        <ds.SeloB className="size-8" />
        <ds.Carimbo batida={1} tamanho={56} rotulo="Indicado" />
        <ds.Etiqueta icone="check" tom="sucesso">
          Feito
        </ds.Etiqueta>
        <ds.NumeroAnimado valor={1234} />
        <ds.TextoMorph texto="Salvo" />
      </Caso>
    </Bloco>
  )
}

function Retorno() {
  const avisar = ds.useAvisos()
  const [confirmar, setConfirmar] = useState(false)
  const [folha, setFolha] = useState<"filtro" | "relatar" | "ajustavel">()
  const [topo, setTopo] = useState("")
  const [pedido, setPedido] = useState(true)
  const [empilhada, setEmpilhada] = useState<"fechada" | "aberta" | "saindo">("fechada")
  const fechar = () => setFolha(undefined)
  return (
    <Bloco nome="Retorno e padrões">
      <Caso estado="Avisos, confirmação, folha, aviso do topo e tela empilhada">
        <ds.Botao onClick={() => avisar({ texto: "Removido dos salvos", desfazer: nada })}>
          Aviso com Desfazer
        </ds.Botao>
        <ds.Botao
          variante="tonal"
          onClick={() => avisar({ texto: "Não foi enviado", tipo: "erro" })}
        >
          Aviso de erro
        </ds.Botao>
        <ds.Botao variante="perigo" onClick={() => setConfirmar(true)}>
          Confirmação
        </ds.Botao>
        <ds.Botao variante="contorno" onClick={() => setFolha("filtro")}>
          Folha
        </ds.Botao>
        <ds.Botao variante="contorno" onClick={() => setFolha("ajustavel")}>
          Folha ajustável
        </ds.Botao>
        <ds.Botao variante="contorno" onClick={() => setFolha("relatar")}>
          Relatar
        </ds.Botao>
        <ds.Botao variante="texto" onClick={() => setTopo("um")}>
          Aviso no topo
        </ds.Botao>
        <ds.Botao variante="texto" onClick={() => setEmpilhada("aberta")}>
          Tela empilhada
        </ds.Botao>
      </Caso>
      <ds.Confirmacao
        aberta={confirmar}
        alterar={setConfirmar}
        titulo="Excluir a conta?"
        detalhe="Não dá para desfazer."
        aceitar="Excluir"
        executar={nada}
      />
      <ds.Folha
        aberta={folha !== undefined}
        onFechar={fechar}
        ajustavel={folha === "ajustavel"}
        noComputador={folha === "ajustavel" ? "lado" : "centro"}
      >
        {folha === "ajustavel" ? (
          <>
            <ds.FolhaCabecalho titulo="Ajustável" />
            <ul className="min-h-0 flex-1 overflow-y-auto px-6">
              {Array.from({ length: 20 }, (_, i) => `Item ${i + 1}`).map((item) => (
                <li key={item} className="py-3">
                  {item}
                </li>
              ))}
            </ul>
            <div className="p-4">
              <ds.Botao cheio onClick={fechar}>
                Aplicar
              </ds.Botao>
            </div>
          </>
        ) : folha === "relatar" ? (
          <ds.FolhaRelatar
            titulo="O que está errado?"
            descricao="Escolha o que mais combina."
            opcoes={["Fechou", "Endereço errado"]}
            aoEnviar={fechar}
          />
        ) : (
          <>
            <ds.FolhaCabecalho titulo="Filtros" limpar onLimpar={nada} />
            <div className="p-6">Conteúdo da folha</div>
          </>
        )}
      </ds.Folha>
      <ds.AvisoTopo
        chave={topo}
        icone="chat"
        titulo="Nova resposta"
        texto="Sobre escolas"
        onAbrir={() => setTopo("")}
        onSair={() => setTopo("")}
      />
      {empilhada !== "fechada" && (
        <div className="fixed inset-0 z-30 lg:flex">
          <div className="hidden bg-card p-4 lg:block lg:w-80">Lista</div>
          <ds.TelaEmpilhada
            coluna
            saindo={empilhada === "saindo"}
            aoSair={() => setEmpilhada("fechada")}
          >
            <ds.BarraVoltar titulo="Tela nova" rolado onVoltar={() => setEmpilhada("saindo")} />
          </ds.TelaEmpilhada>
        </div>
      )}
      <ds.Faixa icone="visibility">Você está como visitante.</ds.Faixa>
      <ds.Faixa icone="cloud_off" tom="ceu">
        Sem internet.
      </ds.Faixa>
      <ds.Faixa
        icone="error"
        tom="perigo"
        acao={
          <ds.Botao variante="texto" tamanho="p">
            Tentar
          </ds.Botao>
        }
      >
        Não carregou.
      </ds.Faixa>
      {(["vazio", "erro", "sem-permissao", "sem-conexao", "sucesso"] as const).map((tipo) => (
        <ds.Estado key={tipo} tipo={tipo} {...ds.ESTADOS_DAS_TELAS[tipo]} onAcao={nada} />
      ))}
      <ds.Pedido
        visivel={pedido}
        icone="notifications"
        titulo="Quer ser avisado?"
        texto="Só quando responderem você."
        acao="Ativar"
        onAcao={() => setPedido(false)}
        onDepois={() => setPedido(false)}
      />
      <ds.CartaoCompartilhar
        nome="Doce Aroma"
        detalhe="Alimentação"
        assinatura="Bivaque · Manaus"
        semFoto={<ds.ArteNome id="1" nome="Doce Aroma" forma="sol" className="absolute inset-0" />}
      />
      <div className="relative h-90">
        <ds.CartaoIndicar
          nome="Doce Aroma"
          detalhe="Alimentação, São Lázaro"
          indicacoes="3 famílias indicam"
          semFoto={
            <ds.ArteNome id="1" nome="Doce Aroma" forma="sol" className="absolute inset-0" />
          }
          aoDecidir={nada}
          aoSair={nada}
          aoAbrir={nada}
        />
      </div>
      <ds.Novidades
        onFechar={nada}
        itens={[
          {
            id: "1",
            visual: <ds.Icon name="chat" />,
            rotulo: "Resposta nova",
            titulo: "Sobre escolas",
            detalhe: "há 1 h",
            onAbrir: nada,
          },
        ]}
      />
      <ds.FaixaMomento
        titulo="Volta às aulas"
        texto="Resolva antes da primeira semana."
        servicos={[
          { nome: "Condução escolar", icone: "directions_bus", onAbrir: nada },
          { nome: "Reforço escolar", icone: "school", onAbrir: nada },
          { nome: "Ajuste de uniforme", icone: "checkroom", onAbrir: nada },
        ]}
        onPerguntar={nada}
        onDesapegar={nada}
        onFechar={nada}
      />
      <Caso estado="Carregando">
        <ds.Spinner />
        <ds.CarregandoFormas className="size-12" />
        <ds.CarregandoFormas className="size-12" contido />
        <ds.Progresso valor={60} variante="anel" />
        <ds.Passos total={3} atual={2} />
      </Caso>
      <ds.Progresso valor={40} rotulo="Mudança" />
      <ds.Esqueleto variante="cartao" />
      <ds.Esqueleto variante="titulo" />
      <ds.Lista variante="linhas">
        <ds.LinhaAjuste icone="info" titulo="Lista em linhas" onClick={nada} />
      </ds.Lista>
    </Bloco>
  )
}

function Desenhos() {
  return (
    <Bloco nome="Desenhos">
      <Caso estado="Ilustrações">
        {ds.ILUSTRACOES.map((id) => (
          <ds.Ilustracao key={id} id={id} className="size-20 rounded-grande" />
        ))}
      </Caso>
      <Caso estado="Formas">
        <ds.Forma nome="biscoito9" className="size-12 text-primary" />
        <ds.Forma nome="sol" className="size-12 text-ceu" />
        <ds.Forma nome="arco" className="size-12 text-noite" />
      </Caso>
      <Caso estado="Ícones: linha e preenchido">
        <ds.Icon name="bookmark" />
        <ds.Icon name="bookmark" fill />
      </Caso>
      <h3 className="disp text-titulo-2">
        <ds.TituloAnimado texto="Boas-vindas à vizinhança" />
      </h3>
    </Bloco>
  )
}

export function Vitrine() {
  return (
    <ds.ProvedorDeAvisos>
      <main className="mx-auto max-w-xl pb-[calc(var(--bv-altura-barra,0px)+4rem)] lg:max-w-3xl lg:pl-[var(--bv-largura-barra,7rem)]">
        <h1 className="disp px-4 pt-6 text-display">Design System</h1>
        <Acoes />
        <Escolhas />
        <Formularios />
        <Navegacao />
        <Conteudo />
        <Retorno />
        <Desenhos />
      </main>
    </ds.ProvedorDeAvisos>
  )
}
