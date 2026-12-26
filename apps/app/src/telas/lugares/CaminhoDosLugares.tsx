import { GrupoEscolha, LinhaEscolha } from "@/src/ds"
import { useLugares } from "@/src/lugares/consulta"
import { FILTROS_VAZIOS, useAbrirLugares } from "@/src/lugares/navegacao"

const DAS_CATEGORIAS: Readonly<Record<string, "saude" | "escolas">> = {
  saude_e_bem_estar: "saude",
  educacao_e_aulas: "escolas",
}

/** Em Negócios, quem filtra saúde ou aulas acha também a lista oficial da cidade, quando ela existe. */
export function CaminhoDosLugares({ categoria }: { categoria: string | null }) {
  const area = DAS_CATEGORIAS[categoria ?? ""] ?? ""
  const abrir = useAbrirLugares()
  const consulta = useLugares({ ...FILTROS_VAZIOS, area })
  if (area === "" || consulta.isPlaceholderData || !consulta.data?.pages[0]?.total) return null
  const saude = area === "saude"
  return (
    <section aria-label="Na lista oficial da cidade" className="px-4 pt-2 pb-4">
      <h2 className="pb-2 text-corpo-p font-semibold text-muted-foreground">
        Na lista oficial da cidade
      </h2>
      <GrupoEscolha>
        <LinhaEscolha
          icone={saude ? "stethoscope" : "school"}
          titulo={saude ? "Médicos, hospitais e postos" : "Escolas e creches"}
          descricao={saude ? "Por especialidade e bairro" : "Por etapa e bairro"}
          onClick={() => abrir({ area })}
        />
      </GrupoEscolha>
    </section>
  )
}
