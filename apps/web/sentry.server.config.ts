import { scrubEvent } from "@bivaque/domain"
import * as Sentry from "@sentry/nextjs"

Sentry.init({
  integrations: [
    Sentry.httpIntegration({
      ignoreIncomingRequestBody(url) {
        const path = url.split("?")[0]?.replace(/\/+$/, "") ?? ""
        return (
          path.startsWith("/api/app/sessao/") ||
          path === "/api/app/sessao" ||
          path === "/api/app/entry/otp/verify" ||
          path === "/api/app/voce/sair" ||
          // COLD-001: o corpo traz contato e mensagem de quem pede assumir ou remover.
          /^\/api\/app\/negocios\/[0-9a-f-]{36}\/reivindicacao$/.test(path)
        )
      },
    }),
  ],
  dsn: process.env["SENTRY_DSN"],
  beforeBreadcrumb(breadcrumb) {
    return scrubEvent(breadcrumb) as typeof breadcrumb
  },
  beforeSend(event) {
    return scrubEvent(event) as typeof event
  },
})
