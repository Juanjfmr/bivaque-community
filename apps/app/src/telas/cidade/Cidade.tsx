import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router"
import type { ConsultaDeCidade } from "@/lib/dados/cidade"
import { caminhoDaMudancaPara, useCidade } from "@/src/cidade/consulta"
import { rotuloDoPreco } from "@/src/desapegos/anuncio"
import { abrirAnuncio } from "@/src/desapegos/navegacao"
import {
  BarraVoltar,
  Botao,
  Esqueleto,
  Estado,
  Icon,
  LinhaAjuste,
  Lista,
  TituloSecao,
  usePassou,
} from "@/src/ds"
import {
  CATEGORIAS_DO_GUIA_EM_ORDEM,
  iconeDaCategoriaDoGuia,
  rotuloDaCategoriaDoGuia,
} from "@/src/guia/categorias"
import { caminhoDoVerbete, estadoComOrigemDaLista } from "@/src/guia/navegacao"
import { ErroDeLeitura } from "@/src/telas/ErroDeLeitura"
import { usePerfilDaConta } from "@/src/voce/consulta"

/** Outra cidade, só para ler (`/cidade/$id`): o Guia e os desapegos de lá. */
export function Cidade() {
  const { id = "" } = useParams({ strict: false }) as { id?: string }
  const navegar = useNavigate()
  const router = useRouter()
  const consulta = useCidade(id)
  const [marca, passou] = usePassou(true)
  const dados = consulta.data
  const voltar = () => {
    if (router.history.canGoBack()) router.history.back()
    else void navegar({ href: "/" })
  }
  return (
    <div className="-mx-4 -mt-6 min-w-0">
      <div className="mx-auto w-full max-w-3xl">
        <BarraVoltar titulo={dados?.cidade.nome ?? ""} rolado={passou} onVoltar={voltar} />
        {dados !== undefined ? (
          <Consulta dados={dados} marca={marca} />
        ) : consulta.isPending ? (
          <div className="px-4" role="status" aria-label="Carregando">
            <Esqueleto variante="titulo" className="mb-2" />
            <Esqueleto variante="cartao" className="mt-4" />
          </div>
        ) : (consulta.error as { status?: unknown }).status === 404 ? (
          <Estado
            tipo="vazio"
            ilustracao="busca"
            titulo="Cidade não encontrada"
            descricao="Confira o endereço ou escolha a cidade pelo Explorar."
            acao="Ir para o Explorar"
            onAcao={() => void navegar({ href: "/" })}
          />
        ) : (
          <ErroDeLeitura erro={consulta.error} tentar={() => void consulta.refetch()} />
        )}
      </div>
    </div>
  )
}

function Consulta({
  dados,
  marca,
}: {
  dados: ConsultaDeCidade
  marca: React.RefObject<HTMLSpanElement | null>
}) {
  const navegar = useNavigate()
  const { pathname } = useLocation()
  const perfil = usePerfilDaConta().data?.perfil
  const { cidade, atual, minha, guia, desapegos } = dados
  const podeMudar = !minha && perfil !== undefined && perfil.outbound === null
  const abrirGuia = (referencia: string) => {
    const href = caminhoDoVerbete(referencia)
    if (href !== null)
      void navegar({ href, state: (anterior) => estadoComOrigemDaLista(anterior, referencia) })
  }
  return (
    <div className="pb-8">
      <div className="px-4">
        <h1 className="disp text-titulo-1 leading-9 font-bold wrap-break-word">{cidade.nome}</h1>
        <span ref={marca} aria-hidden="true" className="block h-px" />
        <p className="text-corpo text-muted-foreground">{cidade.uf}</p>
        <div className="mt-4 flex items-start gap-3 rounded-folha bg-secondary p-4 text-secondary-foreground">
          <Icon name={minha ? "location_city" : "visibility"} className="flex-none text-primary" />
          <p className="min-w-0 text-corpo-p">
            <b className="block text-corpo font-semibold">
              {minha ? "Esta é a sua cidade" : "Só leitura"}
            </b>
            {minha
              ? "Perguntas, desapegos e negócios de lá estão no Explorar."
              : `${atual === null ? "" : `Sua cidade continua sendo ${atual.nome}. `}Só quem é de lá pergunta, vê os negócios e fala com quem anuncia.`}
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Botao
            variante={podeMudar ? "texto" : "tonal"}
            onClick={() => void navegar({ href: "/" })}
          >
            {atual === null || minha ? "Ir para o Explorar" : `Voltar para ${atual.nome}`}
          </Botao>
          {podeMudar && (
            <Botao
              variante="tonal"
              icone="local_shipping"
              onClick={() => void navegar({ href: caminhoDaMudancaPara(cidade.id) })}
            >
              Vou me mudar para cá
            </Botao>
          )}
        </div>
      </div>

      {guia.length === 0 && desapegos.length === 0 && (
        <Estado
          tipo="vazio"
          ilustracao="casa"
          titulo={`${cidade.nome} está começando`}
          descricao="Ainda não há nada publicado para quem olha de fora."
        />
      )}
      {guia.length > 0 && (
        <section aria-label="Guia da cidade">
          <TituloSecao titulo="Guia da cidade" />
          <Lista variante="linhas">
            {guia.map(({ id, nome, categoria }) => {
              const conhecida = CATEGORIAS_DO_GUIA_EM_ORDEM.find((item) => item === categoria)
              return (
                <LinhaAjuste
                  key={id}
                  icone={conhecida === undefined ? "menu_book" : iconeDaCategoriaDoGuia(conhecida)}
                  titulo={nome}
                  {...(conhecida === undefined ? {} : { desc: rotuloDaCategoriaDoGuia(conhecida) })}
                  onClick={() => abrirGuia(id)}
                />
              )
            })}
          </Lista>
        </section>
      )}
      {desapegos.length > 0 && (
        <section aria-label="Desapegos da cidade">
          <TituloSecao titulo="Desapegos da cidade" />
          <Lista variante="linhas">
            {desapegos.map(({ id, titulo, precoCents, bairro }) => (
              <LinhaAjuste
                key={id}
                icone="sell"
                titulo={titulo}
                desc={[rotuloDoPreco(precoCents), bairro].filter(Boolean).join(", ")}
                onClick={() => void abrirAnuncio({ navegar, id, origem: pathname })}
              />
            ))}
          </Lista>
        </section>
      )}
    </div>
  )
}
