import { useNavigate } from "@tanstack/react-router"
import { Estado } from "@/src/ds"

export function NaoEncontrado() {
  const navegar = useNavigate()
  return (
    <div className="h-full overflow-y-auto">
      <Estado
        tipo="vazio"
        ilustracao="busca"
        titulo="Página não encontrada"
        descricao="O endereço que você abriu não existe no app."
        acao="Ir para o Explorar"
        onAcao={() => void navegar({ href: "/" })}
        className="mx-auto max-w-2xl"
      />
    </div>
  )
}
