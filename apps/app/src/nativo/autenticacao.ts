import { App } from "@capacitor/app"
import { Browser } from "@capacitor/browser"
import { requisitar } from "@/lib/api/cliente"
import { apagarPkce, lerPkce } from "@/lib/nativo/cofre"
import { aceitarPar } from "@/lib/nativo/sessao"
import { retornoValido } from "@/src/entrada/retorno"
import { avisarMudancaDeSessao } from "@/src/sessao/cache"

let processamento = Promise.resolve()

export async function receberAutenticacao(link: string): Promise<void> {
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return
  }
  if (url.protocol !== "bivaque:" || url.host !== "auth-callback") return
  const retorno = processamento.then(() => processarRetorno(url))
  processamento = retorno.catch(() => undefined)
  await retorno
}

async function processarRetorno(url: URL): Promise<void> {
  let trocou = false
  let mostrarRetorno = false
  let fecharNavegador = false
  let redirect: string | null = null
  try {
    const fluxo = await lerPkce()
    if (!fluxo) return
    redirect = retornoValido(fluxo.redirect ?? null)
    const code = url.searchParams.get("code")
    const erroDoProvedor = url.searchParams.has("error")
    const idade = Date.now() - fluxo.criadoEm
    const expirado = idade < 0 || idade >= 600_000
    if (!expirado && (!code || erroDoProvedor)) {
      mostrarRetorno = erroDoProvedor
      return
    }
    mostrarRetorno = true
    fecharNavegador = true
    // A troca tem uma única tentativa, inclusive quando a resposta se perde.
    await apagarPkce()
    if (!expirado && code) {
      const resposta = await requisitar("/api/app/sessao/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, code_verifier: fluxo.verificador }),
      })
      if (resposta.ok) {
        await aceitarPar(await resposta.json())
        trocou = true
      }
    }
  } catch {
    // A entrada permite tentar novamente quando a troca falha.
  } finally {
    if (fecharNavegador) await Browser.close().catch(() => undefined)
    if (mostrarRetorno) {
      const busca = new URLSearchParams()
      if (redirect) busca.set("redirect", redirect)
      if (!trocou) busca.set("erro", "provedor")
      window.history.replaceState(
        window.history.state,
        "",
        busca.size ? `/app/entrar?${busca}` : "/app/entrar",
      )
      window.dispatchEvent(new PopStateEvent("popstate"))
    }
    if (trocou) avisarMudancaDeSessao()
  }
}

export async function ouvirAutenticacao(): Promise<void> {
  await App.addListener("appUrlOpen", ({ url }) => {
    void receberAutenticacao(url)
  })
  const inicial = await App.getLaunchUrl()
  if (inicial) await receberAutenticacao(inicial.url)
}
