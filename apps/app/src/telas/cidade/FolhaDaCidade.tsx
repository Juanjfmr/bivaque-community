import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { caminhoDaCidade } from "@/src/cidade/consulta"
import { Botao, Folha, FolhaCabecalho, Icon, type NomeIcone } from "@/src/ds"
import { cn } from "@/src/ds/cn"
import { usePerfilDaConta } from "@/src/voce/consulta"
import { EscolhaDeCidade } from "./EscolhaDeCidade"

function OpcaoDeCidade({
  icone,
  nome,
  detalhe,
  atual = false,
  onClick,
}: {
  icone: NomeIcone
  nome: string
  detalhe: string
  atual?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={atual}
      onClick={onClick}
      className={cn(
        "toque flex w-full items-center gap-3 rounded-folha p-4 text-left",
        atual ? "bg-secondary" : "bg-card",
      )}
    >
      <span
        className={cn(
          "grid size-12 flex-none place-items-center rounded-grande",
          atual ? "bg-primary text-primary-foreground" : "bg-background text-primary",
        )}
      >
        <Icon name={icone} fill={atual} />
      </span>
      <span className="min-w-0 flex-1 wrap-break-word">
        <b className="block text-subtitulo font-semibold">{nome}</b>
        <span className="block text-corpo-p text-muted-foreground">{detalhe}</span>
      </span>
      {atual && <Icon name="check_circle" fill className="text-primary" />}
    </button>
  )
}

/** A pílula da cidade no Explorar: olhar outra cidade sem sair da sua. */
export function FolhaDaCidade({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  const navegar = useNavigate()
  const perfil = usePerfilDaConta().data?.perfil
  const [outra, setOutra] = useState(false)
  const fechar = () => {
    setOutra(false)
    onFechar()
  }
  const ir = (href: string) => {
    fechar()
    void navegar({ href })
  }
  const saida = perfil?.outbound ?? null
  return (
    <Folha aberta={aberta} onFechar={fechar}>
      <div className="min-h-0 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
        <FolhaCabecalho
          titulo="Cidade"
          descricao="Escolha onde quer explorar. Isso preserva sua cidade de cadastro."
        />
        <div className="grid gap-2 px-4 pt-2">
          {perfil !== undefined && perfil.cidade.nome !== "" && (
            <OpcaoDeCidade
              icone="location_city"
              nome={perfil.cidade.nome}
              detalhe="Sua cidade"
              atual
              onClick={fechar}
            />
          )}
          {saida !== null && (
            <OpcaoDeCidade
              icone="visibility"
              nome={saida.nome}
              detalhe="Sua cidade de antes, só leitura"
              onClick={() => ir(caminhoDaCidade(saida.id))}
            />
          )}
          {outra ? (
            <section aria-label="Outra cidade" className="grid gap-3 pt-3">
              <h3 className="text-subtitulo font-semibold">Que cidade você quer conhecer?</h3>
              <EscolhaDeCidade
                id="explorar-cidade"
                escolher={(cidade) =>
                  cidade.id === perfil?.cidade.id ? fechar() : ir(caminhoDaCidade(cidade.id))
                }
              />
            </section>
          ) : (
            <Botao variante="tonal" cheio icone="add" onClick={() => setOutra(true)}>
              Conhecer outra cidade
            </Botao>
          )}
          <Botao variante="texto" cheio onClick={() => ir("/voce?opcao=cidade")}>
            Mudei de cidade
          </Botao>
        </div>
      </div>
    </Folha>
  )
}
