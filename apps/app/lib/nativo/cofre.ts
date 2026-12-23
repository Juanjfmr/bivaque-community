import { Capacitor } from "@capacitor/core"

const RENOVACAO = "sessao.renovacao"
const PKCE = "sessao.pkce"

type FluxoPkce = Readonly<{ verificador: string; criadoEm: number; redirect?: string }>

type ModuloDoCofre = typeof import("@aparajita/capacitor-secure-storage")

let configuracao: Promise<ModuloDoCofre> | null = null

// O cofre só existe no aparelho; o navegador não baixa este código. Devolve o
// módulo, e não o plugin: o proxy do Capacitor seria tratado como promessa.
async function carregar(): Promise<ModuloDoCofre> {
  const modulo = await import("@aparajita/capacitor-secure-storage")
  await Promise.all([
    modulo.SecureStorage.setSynchronize(false),
    modulo.SecureStorage.setDefaultKeychainAccess(
      modulo.KeychainAccess.afterFirstUnlockThisDeviceOnly,
    ),
    modulo.SecureStorage.setKeyPrefix("bivaque."),
  ])
  return modulo
}

function configurar(): Promise<ModuloDoCofre> {
  if (configuracao === null) {
    configuracao = carregar().catch((erro: unknown) => {
      configuracao = null
      throw erro
    })
  }
  return configuracao
}

async function ler(chave: string): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null
  try {
    const { SecureStorage } = await configurar()
    const valor = await SecureStorage.get(chave)
    return typeof valor === "string" && valor ? valor : null
  } catch {
    return null
  }
}

async function gravar(chave: string, valor: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) throw new Error("cofre disponivel apenas no aparelho")
  const { SecureStorage } = await configurar()
  await SecureStorage.set(chave, valor)
}

async function apagar(chave: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) throw new Error("cofre disponivel apenas no aparelho")
  const { SecureStorage } = await configurar()
  await SecureStorage.remove(chave)
}

export const lerRenovacao = () => ler(RENOVACAO)
export const gravarRenovacao = (token: string) => gravar(RENOVACAO, token)
export const apagarRenovacao = () => apagar(RENOVACAO)
export const gravarPkce = (fluxo: FluxoPkce) => gravar(PKCE, JSON.stringify(fluxo))
export const apagarPkce = () => apagar(PKCE)

export async function lerPkce(): Promise<FluxoPkce | null> {
  const valor = await ler(PKCE)
  if (valor === null) return null
  try {
    const fluxo: unknown = JSON.parse(valor)
    if (typeof fluxo !== "object" || fluxo === null) return null
    const dados = fluxo as Record<string, unknown>
    if (typeof dados["verificador"] !== "string" || typeof dados["criadoEm"] !== "number") {
      return null
    }
    return {
      verificador: dados["verificador"],
      criadoEm: dados["criadoEm"],
      ...(typeof dados["redirect"] === "string" ? { redirect: dados["redirect"] } : {}),
    }
  } catch {
    return null
  }
}
