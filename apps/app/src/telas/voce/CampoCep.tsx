import { useEffect, useRef, useState } from "react"
import {
  buscarBairroPeloCep,
  cepComTraco,
  mensagemDaFalhaDoCep,
  mensagemDoCep,
  numerosDoCep,
} from "@/lib/dados/cep"
import { Botao, Campo, Entrada } from "@/src/ds"

/**
 * CEP que preenche o bairro. A busca sai sozinha no oitavo número e o CEP some
 * com o campo: não vai para rascunho, perfil nem sugestão.
 */
export function CampoCep({
  id,
  onAchou,
  onSemCep,
}: {
  /** o mesmo do campo do bairro, que volta com ele e recebe o foco */
  id: string
  onAchou: (bairro: string) => void
  onSemCep: () => void
}) {
  const [texto, setTexto] = useState("")
  const [procurando, setProcurando] = useState(false)
  const [erro, setErro] = useState("")
  const caixa = useRef<HTMLDivElement>(null)
  /* só vale a resposta do último CEP escrito */
  const vez = useRef(0)

  useEffect(() => {
    caixa.current?.querySelector("input")?.focus()
    return () => {
      vez.current += 1
    }
  }, [])

  const devolverFoco = () => window.setTimeout(() => document.getElementById(id)?.focus(), 60)

  const mudar = async (valor: string) => {
    const cep = numerosDoCep(valor)
    setTexto(cepComTraco(valor))
    setErro("")
    vez.current += 1
    const minha = vez.current
    setProcurando(cep.length === 8)
    if (cep.length < 8) return
    try {
      const resposta = await buscarBairroPeloCep(cep)
      if (minha !== vez.current) return
      setProcurando(false)
      if (resposta.estado === "achado") {
        onAchou(resposta.bairro)
        devolverFoco()
      } else setErro(mensagemDoCep(resposta))
    } catch (falha) {
      if (minha !== vez.current) return
      setProcurando(false)
      setErro(mensagemDaFalhaDoCep(falha))
    }
  }

  return (
    <div ref={caixa} className="grid justify-items-start gap-1">
      <Campo
        id={id}
        rotulo="CEP, para achar o bairro"
        ajuda="Usamos o CEP só para achar o bairro. Ele não fica guardado."
        erro={erro === "" ? undefined : erro}
        className="w-full gap-2"
      >
        <Entrada
          id={id}
          value={texto}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="00000-000"
          onChange={(evento) => void mudar(evento.target.value)}
        />
      </Campo>
      <p role="status" className="text-corpo-p text-muted-foreground">
        {procurando ? "Procurando o CEP" : ""}
      </p>
      <Botao
        variante="texto"
        tamanho="p"
        onClick={() => {
          onSemCep()
          devolverFoco()
        }}
      >
        Não sei meu CEP
      </Botao>
    </div>
  )
}
