import { useState } from "react"
import { Avatar } from "../Avatar"
import { Badge } from "../Badge"
import { Button } from "../Button"
import { Card } from "../Card"
import { Chip } from "../Chip"
import { Dialog } from "../Dialog"
import { EmptyState } from "../EmptyState"
import { ErrorState } from "../ErrorState"
import { Input, Textarea } from "../Field"
import { Icon } from "../Icon"
import { IconButton } from "../IconButton"
import { ICONES, type NomeDoIcone } from "../icones/gerados"
import { Container, Inline, Section, Stack } from "../Layout"
import { ListRow } from "../ListRow"
import { MediaFrame } from "../MediaFrame"
import { Price } from "../Price"
import { Checkbox, Switch } from "../SelectionControl"
import { Sheet } from "../Sheet"
import { Skeleton } from "../Skeleton"
import { Tabs } from "../Tabs"
import { ToastProvider, useAvisos } from "../Toast"
import "../ui.css"

// Vitrine do Design System — só existe no build de desenvolvimento (/app/dev/kit).

const CORES = [
  "canvas",
  "paper",
  "subtle",
  "ink",
  "ink-muted",
  "hairline",
  "card-border",
  "border",
  "forest",
  "forest-tint",
  "terracotta",
  "danger",
  "danger-tint",
  "success",
  "success-tint",
  "warning",
  "warning-tint",
  "info",
  "info-tint",
]

const PAPEIS = [
  ["bv-display", "Encontre seu lugar em Manaus"],
  ["bv-h1", "Mercado da vizinhança"],
  ["bv-h2", "Próximos encontros"],
  ["bv-title", "Apartamento mobiliado na Ponta Negra, próximo à Av. Coronel Teixeira"],
  ["bv-body", "São José · Indicações · Ç Ã Ê Ó — texto corrido em 16 px para leitura confortável."],
  ["bv-body-sm", "Descrição compacta de uma resposta na comunidade."],
  ["bv-label", "Rótulo de botão"],
  ["bv-caption", "Adrianópolis · há 2 dias"],
  ["bv-nav", "Comunidade"],
] as const

const CHIPS = [
  "Tudo",
  "Imóveis",
  "Desapegos",
  "Grátis",
  "Móveis",
  "Eletrônicos",
  "Bebês",
  "Livros",
  "Esporte",
  "Casa",
  "Pets",
  "Serviços",
]

function Conteudo() {
  const avisar = useAvisos()
  const [sol, setSol] = useState(false)
  const [chips, setChips] = useState<string[]>(["Tudo"])
  const [aba, setAba] = useState("anuncios")
  const [folha, setFolha] = useState(false)
  const [dialogo, setDialogo] = useState(false)
  const [marcado, setMarcado] = useState(true)
  const [ligado, setLigado] = useState(false)
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle")

  return (
    <div className="bv-kit" data-sol={sol || undefined}>
      <Container>
        <Stack gap={8}>
          <header className="bv-kit__topo">
            <h1 className="bv-display">Design System Bivaque</h1>
            <Switch
              rotulo="Modo Sol"
              descricao="Simula tela ao sol forte"
              marcado={sol}
              aoMudar={setSol}
            />
          </header>

          <Section titulo="01 · Cores">
            <div className="bv-kit__grade">
              {CORES.map((cor) => (
                <div key={cor} className="bv-kit__cor">
                  <span className="bv-kit__amostra" style={{ background: `var(--bv-${cor})` }} />
                  <span className="bv-caption">--bv-{cor}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section titulo="01 · Tipografia">
            <Stack gap={3}>
              {PAPEIS.map(([papel, texto]) => (
                <div key={papel} className="bv-kit__papel">
                  <span className="bv-caption bv-kit__nome">{papel}</span>
                  <p className={papel}>{texto}</p>
                </div>
              ))}
              <Inline gap={4}>
                <Price valor={1250000} tamanho="lg" />
                <Price valor={0} />
                <Price valor={null} />
                <Price valor={890} vendido />
              </Inline>
            </Stack>
          </Section>

          <Section titulo="02 · Ícones">
            <Inline gap={3}>
              {(Object.keys(ICONES) as NomeDoIcone[]).map((nome) => (
                <span key={nome} className="bv-kit__icone" title={nome}>
                  <Icon nome={nome} />
                  <Icon nome={nome} peso="fill" />
                </span>
              ))}
            </Inline>
          </Section>

          <Section titulo="02 · Botões">
            <Stack gap={3}>
              <Inline gap={2}>
                <Button>Publicar</Button>
                <Button variante="secondary">Salvar rascunho</Button>
                <Button variante="soft" iconStart="filtro">
                  Filtros
                </Button>
                <Button variante="ghost">Ver todos</Button>
                <Button variante="danger-ghost">Apagar</Button>
                <Button disabled>Indisponível</Button>
              </Inline>
              <Inline gap={2}>
                <Button tamanho="sm">Pequeno</Button>
                <Button tamanho="lg">Grande</Button>
                <Button
                  status={status}
                  onClick={() => {
                    setStatus("loading")
                    window.setTimeout(() => setStatus("done"), 900)
                    window.setTimeout(() => setStatus("idle"), 2200)
                  }}
                >
                  Enviar pedido
                </Button>
                <IconButton icone="salvar" rotulo="Salvar" />
                <IconButton icone="salvar" rotulo="Salvo" ativo />
                <IconButton icone="compartilhar" rotulo="Compartilhar" />
              </Inline>
              <Button fullWidth tamanho="lg">
                Continuar
              </Button>
            </Stack>
          </Section>

          <Section titulo="03 · Mercado (padrão real)">
            <Stack gap={4}>
              <Inline gap={2} rolar>
                {CHIPS.map((chip) => (
                  <Chip
                    key={chip}
                    selecionado={chips.includes(chip)}
                    onClick={() =>
                      setChips((atual) =>
                        atual.includes(chip) ? atual.filter((c) => c !== chip) : [...atual, chip],
                      )
                    }
                  >
                    {chip}
                  </Chip>
                ))}
              </Inline>
              <div className="bv-kit__cartoes">
                <Card como="article">
                  <Stack gap={3}>
                    <MediaFrame
                      src="/app/kit-nao-existe.webp"
                      alt="Sala do apartamento na Ponta Negra"
                    />
                    <Badge tom="success">Verificado</Badge>
                    <h3 className="bv-title bv-kit__duas-linhas">
                      Apartamento mobiliado na Ponta Negra, próximo à Av. Coronel Teixeira, com
                      varanda e vista
                    </h3>
                    <Price valor={3200} />
                    <span className="bv-caption bv-kit__mudo">Ponta Negra · há 2 dias</span>
                  </Stack>
                </Card>
                <Card como="article">
                  <Stack gap={3}>
                    <Skeleton forma="midia" />
                    <Skeleton largura="75%" />
                    <Skeleton largura="33%" />
                  </Stack>
                </Card>
                <Card como="article" elevacao="raised">
                  <Stack gap={3}>
                    <MediaFrame src={null} alt="Berço de madeira" aspecto="1/1" />
                    <Badge>Desapego</Badge>
                    <h3 className="bv-title">Berço de madeira com colchão</h3>
                    <Price valor={0} />
                  </Stack>
                </Card>
              </div>
            </Stack>
          </Section>

          <Section titulo="03 · Formulário">
            <Container largura="formulario">
              <Stack gap={4}>
                <Input
                  rotulo="Título do anúncio"
                  obrigatorio
                  placeholder="Ex.: Sofá de 3 lugares"
                />
                <Input rotulo="Bairro" descricao="Aparece no anúncio" erro="Informe o bairro" />
                <Textarea rotulo="Descrição" />
                <Checkbox
                  rotulo="Aceito combinar a entrega"
                  marcado={marcado}
                  aoMudar={setMarcado}
                />
                <Switch rotulo="Avisar novas mensagens" marcado={ligado} aoMudar={setLigado} />
              </Stack>
            </Container>
          </Section>

          <Section titulo="03 · Listas e abas">
            <Tabs
              rotulo="Seus itens"
              valor={aba}
              aoMudar={setAba}
              abas={[
                {
                  valor: "anuncios",
                  rotulo: "Anúncios",
                  painel: (
                    <Card densidade="compacto">
                      <ListRow
                        titulo="Ana Souza"
                        subtitulo="Família · 3 pessoas"
                        inicio={<Avatar nome="Ana Souza" />}
                        aoTocar={() => {}}
                      />
                      <ListRow
                        titulo="Avisos"
                        fim={<Badge tom="warning">2 novos</Badge>}
                        aoTocar={() => {}}
                      />
                      <ListRow titulo="Cidade" subtitulo="Manaus" />
                    </Card>
                  ),
                },
                {
                  valor: "salvos",
                  rotulo: "Salvos",
                  painel: (
                    <EmptyState
                      icone="salvar"
                      titulo="Nada salvo ainda"
                      descricao="Toque no marcador de um anúncio para guardar aqui."
                      acao={<Button variante="secondary">Explorar o Mercado</Button>}
                    />
                  ),
                },
                {
                  valor: "erro",
                  rotulo: "Erro",
                  painel: <ErrorState oQue="os anúncios" tipo="rede" aoTentarDeNovo={() => {}} />,
                },
              ]}
            />
          </Section>

          <Section titulo="04 · Sobreposições">
            <Inline gap={2}>
              <Button variante="secondary" onClick={() => setFolha(true)}>
                Abrir folha
              </Button>
              <Button variante="danger-ghost" onClick={() => setDialogo(true)}>
                Apagar anúncio
              </Button>
              <Button
                variante="secondary"
                onClick={() =>
                  avisar({ texto: "Anúncio arquivado", tipo: "sucesso", desfazer: () => {} })
                }
              >
                Mostrar aviso
              </Button>
            </Inline>
            <Sheet
              aberto={folha}
              aoMudar={setFolha}
              titulo="Filtros"
              descricao="Refine o que aparece no Mercado."
              acoes={
                <Button fullWidth onClick={() => setFolha(false)}>
                  Ver 42 resultados
                </Button>
              }
            >
              <Inline gap={2}>
                {CHIPS.slice(0, 6).map((chip) => (
                  <Chip key={chip} selecionado={chip === "Grátis"}>
                    {chip}
                  </Chip>
                ))}
              </Inline>
            </Sheet>
            <Dialog
              aberto={dialogo}
              aoMudar={setDialogo}
              tom="danger"
              titulo="Apagar este anúncio?"
              descricao="Quem salvou deixa de ver. Não dá para desfazer."
              confirmar="Apagar anúncio"
              aoConfirmar={() => avisar({ texto: "Anúncio apagado" })}
            />
          </Section>
        </Stack>
      </Container>
    </div>
  )
}

export function Kit() {
  return (
    <ToastProvider>
      <Conteudo />
    </ToastProvider>
  )
}
