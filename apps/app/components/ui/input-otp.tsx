import { OTPInput, OTPInputContext } from "input-otp"
import * as React from "react"
import { cn } from "@/lib/utils"

// Input OTP do registro oficial do shadcn (`npx shadcn@latest add input-otp`): o
// 21st.dev pediu autenticação. Normalizado no Lote 3: `cn` do app, casas de 56 px
// de altura que dividem a largura (alvo ≥ 44 px), texto de 16 px, cores só por token e foco em Floresta.

function InputOTP({
  className,
  containerClassName,
  ...props
}: React.ComponentProps<typeof OTPInput> & {
  containerClassName?: string
}) {
  return (
    <OTPInput
      data-slot="input-otp"
      containerClassName={cn("flex items-center has-disabled:opacity-50", containerClassName)}
      spellCheck={false}
      className={cn("text-base disabled:cursor-not-allowed", className)}
      {...props}
    />
  )
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-group"
      className={cn("flex items-center gap-2", className)}
      {...props}
    />
  )
}

function InputOTPSlot({
  index,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  index: number
}) {
  const inputOTPContext = React.useContext(OTPInputContext)
  const { char, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {}

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive}
      className={cn(
        "relative flex h-14 min-w-11 flex-1 items-center justify-center rounded-xl border border-(--input) bg-(--card) font-[family-name:var(--font-mono)] text-xl font-medium text-(--foreground) transition-colors outline-none aria-invalid:border-(--destructive) data-[active=true]:z-10 data-[active=true]:border-(--ring) data-[active=true]:outline-2 data-[active=true]:outline-solid data-[active=true]:outline-offset-1 data-[active=true]:outline-(--ring) data-[active=true]:aria-invalid:outline-(--destructive)",
        className,
      )}
      {...props}
    >
      {char}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-5 w-px animate-caret-blink bg-(--foreground) duration-1000" />
        </div>
      )}
    </div>
  )
}

export { InputOTP, InputOTPGroup, InputOTPSlot }
