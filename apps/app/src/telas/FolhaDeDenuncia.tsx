import { MOTIVOS_DA_DENUNCIA } from "@/lib/dados/denuncias"
import { Botao, Folha, FolhaCabecalho, FolhaRelatar } from "@/src/ds"

const ROTULOS_DOS_MOTIVOS = MOTIVOS_DA_DENUNCIA.map((item) => item.rotulo)

/**
 * A mesma folha de denúncia para pergunta, resposta e anúncio: motivo fechado
 * da lista do servidor e detalhe opcional. O envio e os estados ficam com a
 * jornada que a abre.
 */
export function FolhaDenunciar({
  aberta,
  onFechar,
  enviando,
  aoEnviar,
  erro,
  limiteDaNota = 280,
  enviado = false,
}: {
  aberta: boolean
  onFechar: () => void
  enviando: boolean
  aoEnviar: (relato: { motivo: string; nota: string }) => void
  erro?: string | null | undefined
  limiteDaNota?: number
  /** Sucesso: a confirmação ocupa o lugar do formulário. */
  enviado?: boolean
}) {
  return (
    <Folha aberta={aberta} onFechar={onFechar}>
      {enviado ? (
        <div className="min-h-0 overflow-y-auto pb-6">
          <FolhaCabecalho
            titulo="Denúncia enviada"
            descricao="Recebemos sua denúncia. Vamos analisar."
          />
          <div className="px-6">
            <Botao cheio arredondado="bloco" onClick={onFechar}>
              Fechar
            </Botao>
          </div>
        </div>
      ) : (
        <FolhaRelatar
          titulo="Denunciar para a moderação"
          descricao="Conte o que está errado. A equipe confere antes de decidir."
          opcoes={ROTULOS_DOS_MOTIVOS}
          aoEnviar={aoEnviar}
          enviando={enviando}
          erro={erro}
          limiteDaNota={limiteDaNota}
        />
      )}
    </Folha>
  )
}
