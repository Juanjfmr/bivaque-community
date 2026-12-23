import { App } from "@capacitor/app"
import { aoVoltarNoAparelho } from "@/src/navegacao/voltar"
import { roteador } from "@/src/roteador"

/** No Android, o botão Voltar volta no histórico do roteador e sai só na primeira entrada. */
export async function ouvirVoltar(): Promise<void> {
  await App.addListener("backButton", ({ canGoBack }) => {
    aoVoltarNoAparelho(
      canGoBack,
      () => roteador.history.back(),
      () => void App.exitApp(),
    )
  })
}
