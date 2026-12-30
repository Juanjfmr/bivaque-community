import { createContext, useContext } from "react"

/** Na folha do celular o título já está no cabeçalho dela. */
export const OpcaoNaFolha = createContext(false)

/** O título de uma opção do Você quando ela é a página. */
export function TituloDaOpcao({ children }: { children: string }) {
  if (useContext(OpcaoNaFolha)) return null
  return <h1 className="disp text-titulo-2">{children}</h1>
}
