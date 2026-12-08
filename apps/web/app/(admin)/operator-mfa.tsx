"use client"

import Image from "next/image"
import { type FormEvent, useRef, useState } from "react"
import { createBrowserClient } from "../../lib/supabase/client"

export function OperatorMfa({ factorId: initialFactorId }: { factorId: string | null }) {
  const [factorId, setFactorId] = useState(initialFactorId)
  const [enrollment, setEnrollment] = useState<{ qr: string; secret: string } | null>(null)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const codeInput = useRef<HTMLInputElement>(null)

  async function enroll() {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const { mfa } = createBrowserClient().auth
      const factors = await mfa.listFactors()
      if (factors.error || !factors.data) throw new Error("mfa")
      const verified = factors.data.totp.find((factor) => factor.status === "verified")
      if (verified) {
        setFactorId(verified.id)
        return
      }
      // Cadastros interrompidos não devem esgotar o limite de fatores da conta.
      for (const factor of factors.data.all) {
        if (factor.factor_type === "totp" && factor.status === "unverified") {
          const removed = await mfa.unenroll({ factorId: factor.id })
          if (removed.error) throw new Error("mfa")
        }
      }
      const { data, error } = await mfa.enroll({ factorType: "totp" })
      if (error || !data) throw new Error("mfa")
      setFactorId(data.id)
      setEnrollment({ qr: data.totp.qr_code, secret: data.totp.secret })
    } catch {
      setError("Não foi possível iniciar o cadastro. Tente novamente.")
    } finally {
      setBusy(false)
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !factorId || !/^[0-9]{6}$/.test(code)) return
    setBusy(true)
    setError("")
    try {
      const { error } = await createBrowserClient().auth.mfa.challengeAndVerify({ factorId, code })
      setCode("")
      if (error) throw new Error("mfa")
      setEnrollment(null)
      // Novo pedido completo: o servidor confere aal2 antes de renderizar o painel.
      window.location.reload()
    } catch {
      setCode("")
      setError(
        "Não foi possível confirmar. Digite o código atual do autenticador e tente novamente.",
      )
      codeInput.current?.focus()
      setBusy(false)
    }
  }

  return (
    <main className="operator-panel operator-mfa min-h-screen bg-background px-6 py-12 text-foreground">
      <section className="mx-auto flex w-full max-w-md flex-col gap-6" aria-labelledby="mfa-title">
        <p className="text-sm font-semibold">BIVAQUE · Operação</p>
        <h1 id="mfa-title" className="text-2xl font-semibold">
          Confirme seu acesso ao painel
        </h1>
        <p>Use um aplicativo autenticador para proteger o acesso ao painel do operador.</p>
        <div className="flex flex-col gap-4" data-sentry-mask data-sentry-block>
          {enrollment && (
            <>
              <p>Escaneie o QR no autenticador ou cadastre a chave manualmente.</p>
              <Image
                src={enrollment.qr}
                width={240}
                height={240}
                unoptimized
                alt="QR de cadastro no autenticador"
              />
              <p className="text-sm">Chave para cadastro manual</p>
              <code className="break-all rounded-md border border-border bg-surface p-3">
                {enrollment.secret}
              </code>
            </>
          )}
          {factorId ? (
            <form method="post" onSubmit={verify} className="flex flex-col gap-4">
              <label htmlFor="operator-totp">Código do autenticador (6 dígitos, obrigatório)</label>
              <input
                ref={codeInput}
                id="operator-totp"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                required
                value={code}
                onChange={(event) => {
                  setCode(event.target.value)
                  setError("")
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby="mfa-error"
                className="min-h-12 rounded-md border border-border bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-12 rounded-md bg-accent px-4 text-base text-accent-foreground disabled:opacity-60"
              >
                {busy ? "Confirmando…" : "Confirmar acesso"}
              </button>
            </form>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={enroll}
              className="min-h-12 rounded-md bg-accent px-4 text-base text-accent-foreground disabled:opacity-60"
            >
              {busy ? "Preparando…" : "Cadastrar autenticador"}
            </button>
          )}
        </div>
        <p id="mfa-error" role="alert">
          {error}
        </p>
        <p className="text-sm text-muted">
          Perdeu o autenticador? Peça ao responsável pelo Bivaque para recuperar seu acesso.
        </p>
        <a href="/app" className="inline-flex min-h-12 items-center underline">
          Voltar ao app
        </a>
      </section>
    </main>
  )
}
