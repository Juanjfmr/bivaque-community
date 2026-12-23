# Product decision risk matrix

Situação hoje: histórica quanto ao aceite por delegação, previsto aqui e no [ADR de 05/11](ADR-20261105-entrada-enxuta-e-r3-sem-parada.md); a [régua atual](../decisoes/README.md) diz que só o dono aceita ou recusa. As regras de segurança e incidentes continuam como referência.

This matrix decides whether a plan can be executed directly or must pass product decision review first.

## Delegation (owner, 02/11/2026)

The owner, who wrote this matrix, delegated R3 decisions to the coordinating agent for the launch:
decide, record in an ADR, list in [`RATIFICACAO.md`](RATIFICACAO.md), and present the list for
ratification at the end of the work. Delegation does not cover real personal data or real CPF in
tests, production databases, secrets in the repository, or signing a postmortem's §7.

## Lean execution (owner, 05/11/2026)

[ADR-20261105-entrada-enxuta-e-r3-sem-parada](ADR-20261105-entrada-enxuta-e-r3-sem-parada.md) narrows
how the levels below are applied. Where this section and the table disagree, this section wins:

- **No stop for approval.** R2 and R3 work is implemented without waiting; the decision is listed in
  `RATIFICACAO.md` and ratified by the owner in batch at the end.
- **ADR only for a new decision.** Work that follows an accepted ADR or the prototype cites that ADR in
  its card; it needs no new ADR and no product-critic verdict. The minimum evidence below applies only
  to a new ADR.
- **One review per PR, not per round.** R3: one `security-auditor` pass before merge, alongside the
  single contract review. Between rounds the gate is CI.
- **At most one fix round after review.** Blocking or high findings are fixed in it; medium and low
  findings become board cards, not another round.

## Levels

| Level | Meaning | Approval rule |
| --- | --- | --- |
| R0 | Mechanical implementation with no product behavior change. Examples: formatting, build wiring, narrow test fixes. | Executor may proceed if the plan is otherwise valid. |
| R1 | Reversible local UX or copy change that does not affect access, privacy, security, onboarding, retention, pricing, or data shape. | May proceed after product-critic returns `PASS`. |
| R2 | Product behavior, onboarding, auth, recovery, notifications, visibility, scope, access, retention, moderation, or exclusion decisions. | Requires approved ADR and `critic_verdict: pass`. |
| R3 | Security, privacy, personal data, permissions, RLS, destructive migrations, payments, monetization, legal/compliance, or irreversible decisions. | Requires an ADR and `critic_verdict: pass`. Under the owner's delegation of 02/11/2026 the agent may accept it (`Aceito por delegação — aguarda ratificação`) with `security-auditor` and an independent reviewer; the ADR is listed in [`RATIFICACAO.md`](RATIFICACAO.md) for the owner to ratify. |

## Automatic elevation terms

Any plan containing these terms is at least R2 unless a human explicitly downgrades it in an ADR:

```text
auth
login
senha
password
OAuth
magic link
onboarding
cadastro
convite
acesso
privacidade
visibilidade
notificação
retenção
monetização
pricing
marketplace
recuperação de conta
exclusão de escopo
```

Any plan touching RLS, private data, identity verification, Supabase policies, secrets, or destructive database operations is R3.

## R3 automatic terms

A plan containing any of these is R3; it needs an ADR
accepted by the owner or by delegation (listed in `RATIFICACAO.md`), and the
`security-auditor` runs alongside the reviewer.

```text
pagamento
payments
cobrança
monetização
monetization
pricing
marketplace
verificação de identidade
identity verification
dado pessoal
personal data
lgpd
compliance
```

RLS, policies, secrets, CPF, the `private` schema and `supabase/migrations` are also R3;
they name code as well as policy.

## Minimum evidence for R2/R3

- Baseline market or reference pattern.
- Explicit divergence from that baseline, or `None`.
- At least three alternatives considered.
- Risks and reversal cost.
- Success metric and reopen condition.
- Independent critic verdict of exactly `PASS`.
- Human approval recorded in the ADR, or acceptance by delegation listed in `RATIFICACAO.md`.

## Incidents (postmortem is not optional)

An **incident** is any of: a privacy or personal-data leak, unauthorized access or
visibility, a destructive/irreversible operation, a CI red state caused by tooling
that writes to the local database (e.g. the "Visual Capture" ghost), or a
regression that shipped. When one happens in this repo:

- Open [`POSTMORTEM.md`](POSTMORTEM.md) **before** fixing, so the timeline captures
  the reproducing state (the fix alone often erases the evidence).
- The postmortem is **not closed** by a fix landing. It closes only when every action
  in its §5 is `[*]` with a real closing proof **and** the §6 prevention checkboxes are
  all marked, **and** a named human verifier signs §7.
- If the postmortem opens a debt entry (medium/low finding or follow-up action), it
  must be tracked in the visual/known-issues ledger — never left as prose only.
- An agent may open and fill a postmortem (R0/R1 evidence) but **may not sign §7**:
  closing an incident is a human-only act, mirroring the R3 rule.
