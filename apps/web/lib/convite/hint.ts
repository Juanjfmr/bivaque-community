// Shared mask rule with the SQL function private.family_invite_email_hint:
// display at most two characters of the local part and two of the domain, then
// a mask. The mask identifies a pending invite in the list without letting
// anyone reconstruct the e-mail.
//
// Lives in `lib/convite` because both the family Server Action
// (`lib/convite/familia-acoes.ts`) and `/api/app/voce/familia` (RUN-018) must
// mask the same way: one rule, two doors. O caminho antigo
// `app/(shell)/profile/family-invite-email-hint.ts` morreu com a tela (RUN-172).
export function emailHint(email: string): string {
  const trimmed = email.trim().toLowerCase()
  const at = trimmed.indexOf("@")
  if (at <= 0 || at === trimmed.length - 1) return "***@***"
  const local = trimmed.slice(0, at)
  const domain = trimmed.slice(at + 1)
  const visibleLocal = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2)
  // O ÚLTIMO ponto, não o primeiro: com `indexOf` o rótulo de
  // 'familiar@bivaque.example.invalid' virava 'bi***.example.invalid' e o CHECK
  // da tabela (`^[^@\s]{1,2}\*{3}@[^@\s]{1,2}\*{3}\.[a-z]{2,}$`) recusava o
  // convite — medido em runtime em 15/09/2026, e valia para qualquer domínio de
  // dois níveis ('@exemplo.com.br').
  // Rótulo curto antes do ponto ('joao@me.com', 'ana@x.com') também leva o TLD:
  // com `dot > 2` a dica saía 'jo***@me***', o CHECK recusava e o convite de quem
  // usa iCloud (@me.com) nunca era criado. O trecho visível para antes do ponto.
  const dot = domain.lastIndexOf(".")
  const firstLabel = dot > 0 ? domain.slice(0, domain.indexOf(".")) : domain
  const visibleDomain = firstLabel.length <= 2 ? firstLabel.slice(0, 1) : firstLabel.slice(0, 2)
  const tld = dot > 0 ? domain.slice(dot) : ""
  return `${visibleLocal}***@${visibleDomain}***${tld}`
}
