import { useNavigate } from "@tanstack/react-router"
import { Estado, TEXTOS } from "@/src/ds"
import { caminhoDeEntrada } from "@/src/sessao/guarda"

export function ConviteParaEntrar({ caminho, busca }: { caminho: string; busca: string }) {
  const navegar = useNavigate()
  return (
    <Estado
      tipo="sem-permissao"
      titulo="Entre para participar"
      descricao={TEXTOS.ajuda.visitante}
      acao={TEXTOS.acoes.entrar}
      onAcao={() => void navegar({ href: caminhoDeEntrada(caminho, busca) })}
      className="mx-auto max-w-2xl"
    />
  )
}
