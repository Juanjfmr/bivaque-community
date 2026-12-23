import { BotaoIcone } from "@/src/ds"

/** O nome acessível diz de qual pergunta é o botão de salvar. */
export function rotuloDaSalva(titulo: string, salva: boolean): string {
  const nome = titulo.trim() === "" ? "esta pergunta" : titulo.trim()
  return salva ? `Remover dos salvos: ${nome}` : `Salvar pergunta: ${nome}`
}

/** Salvar da pergunta: identificado pelo título e com carregamento só no botão tocado. */
export function BotaoSalvarDaPergunta({
  titulo,
  salva,
  salvando,
  aoAlternar,
}: {
  titulo: string
  salva: boolean
  salvando: boolean
  aoAlternar: () => void
}) {
  return (
    <BotaoIcone
      icone="bookmark"
      preenchido={salva}
      rotulo={rotuloDaSalva(titulo, salva)}
      carregando={salvando}
      aria-pressed={salva}
      onClick={aoAlternar}
      className={salva ? "text-primary" : "text-muted-foreground"}
    />
  )
}
