---
id: ADR-20261102-progresso-da-entrada
status: Aceito por delegação — aguarda ratificação
Situação hoje: "Vigente, com a leitura de versão substituída em parte pelo [ADR-20261122](ADR-20261122-entrada-enxuta.md): converte v2 em v3; a escrita exige a versão atual."
risk: R3
owner: Juan
approved_at: 2026-11-02 (por delegação do dono em 02/11; aguarda ratificação)
expires_at:
linked_plan: docs/LANCAMENTO.md (fase 2, LAN-F01)
critic_verdict: pendente — revisão independente e security-auditor não disponíveis neste executor; listado em RATIFICACAO.md
critic_review:
---

# O rascunho da entrada mora numa tabela própria, com leitura só do dono e escrita só pela rota

## Decision

- Uma tabela `public.entry_progress`, uma linha por pessoa (`user_id` = `auth.users.id`),
  com `versao` do fluxo, `etapa` atual, `estado` JSONB das escolhas ainda não gravadas e
  `created_at`/`updated_at`.
- O rascunho é **mínimo**: só o que ainda não está no banco canônico. Nome, cidade, momento,
  interesses, grupos e avisos vão para as tabelas que já são donas deles no provisionamento
  (`profiles`, `member_entry_moments`, `user_group_interests`, preferências de notificação).
- **RLS habilitada e forçada.** `authenticated` tem apenas `SELECT`, e a única policy é
  `user_id = auth.uid()`. Não existe grant nem policy de INSERT/UPDATE/DELETE: quem grava é a
  rota `/api/app/entry/progress`, com o cliente do usuário vindo do resolvedor de sessão e
  escrita por `service_role` autorizada no código — nunca a partir de parâmetro do cliente.
- `anon` não lê nem escreve; `service_role` tem a tabela inteira.
- CHECKs garantem no banco a faixa da versão, o formato da etapa e a forma do estado
  (objeto JSON). A lista de etapas do fluxo (`apps/app/src/previa-f01/fluxo.ts`) fica com a
  rota, única escritora, e com o app; o banco não repete a lista literal porque o scanner de
  dado pessoal do repositório (`tests/privacy`) lê nomes de etapa com aparência de PII como
  coluna proibida — e a coluna é `text` livre de formato controlado, não um conjunto de
  valores de negócio.
- O rascunho e o marcador são apagados ao fim da entrada e na purga da conta. O provisionamento troca o rascunho por marcador, conforme a emenda de 05/11.
- A leitura converte v2 para v3; a escrita recusa versão diferente da atual. Outras versões incompatíveis devolvem o progresso inicial na leitura, no servidor e no app.

## Consequences — emenda de 04/11/2026 (SEC-007, lote A do F01)

- A emenda de 04/11 previa apagar o rascunho no provisionamento; a emenda de 05/11 substituiu essa regra pela gravação do marcador.
- **A versão é regra do validador**, não só da leitura: `validarProgresso` recusa versão diferente de `VERSAO_DO_FLUXO`, e
  o app confere a versão de novo ao montar o progresso.
- **Sobrenome vazio é aceito** no rascunho (quem tem um nome só avança); o nome continua obrigatório.

## Consequences — emenda de 04/11/2026 (lote B: o combinado)

O lote B liga a tela aprovada ao servidor real e precisa decidir onde mora o registro do "combinado" — a etapa que mostra
as quatro regras de convivência em linguagem simples depois da prévia da cidade, com a versão do Código de Conduta na tela.
O ADR de entrada §3 diz que ele **não é um segundo aceite jurídico**; por isso não reusa `consent_acceptances` (que é o
aceite) nem uma coluna em `profiles` (que é lida por outros membros sob as regras de visibilidade e não deve ganhar um dado
novo de graça).

- **Tabela própria, fechada por padrão.** `public.entry_commitments` (`user_id` chave primária com cascade de
  `auth.users`, `versao` inteira de 1 a 1000, `aceito_em`) tem RLS habilitada e forçada; `authenticated` só faz `SELECT` da
  própria linha; `anon` não tem privilégio; a escrita é só do `service_role`, pela rota `POST /api/app/entry/combinado`, que
  aceita apenas a versão atual do contrato (`CODE_OF_CONDUCT_VERSION`, hoje 2) com o id da sessão.
- **Some junto com a conta.** A purga (`finalize_account_deletion`, copiada na migration `20261104215006_entry_commitments`
  com o delete novo) apaga a linha; o rascunho da entrada é substituído por marcador no provisionamento e a purga cobre o
  caso de a conta ser apagada com o combinado já gravado.

A revisão independente desta emenda continua pendente e está em [RATIFICACAO.md](RATIFICACAO.md).

## Consequences — emenda de 05/11/2026 (RUN-004: retomada e prazo)

A revisão do PR #128 mediu que apagar o rascunho dentro do provisionamento (emenda do SEC-007) deixava
o GET sem saber em que etapa do fim da entrada a pessoa estava: quem recarregava logo depois de
provisionar ia direto ao Início, pulando interesses, o combinado e os avisos. A correção sem voltar a
aceitar escrita do cliente:

- **O provisionamento troca o rascunho por um marcador.** `provision_member_entry` grava
  `etapa = 'previa-cidade'`, `estado = '{"cidade": "<nome>"}'` (upsert) na mesma transação. O nome é
  só para a prévia exibir; o canônico continua no vínculo/IBGE. A tela não escreve mais o
  rascunho a partir daí: o PUT responde 409 `entrada-concluida` a quem já tem vínculo. O convite
  familiar grava o marcador `interesses`, porque o caminho dele pula a cidade e a prévia.
- **O marcador some no fim.** A rota dos avisos (última etapa) apaga a linha da sessão; a purga da
  conta continua cobrindo o caso de abandono. Ao final da entrada, `entry_progress` não tem linha da
  pessoa.
- **Rascunho abandonado expira em 30 dias.** O job diário `bivaque-entry-progress-purge` (pg_cron)
  apaga `entry_progress` com `updated_at` mais velho que 30 dias; a leitura do GET mantém a mesma
  regra como defesa e agora falha com 503 se o delete da limpeza falhar. Sem cron novo no servidor
  de aplicação e sem confiar no relógio do cliente.
- **A leitura decide pelo rascunho quando ele existe.** Com vínculo e marcador, a etapa devolvida é a
  do marcador; sem marcador, quem tem vínculo terminou (Início). Membro antigo, sem rascunho, também
  cai no Início — o marcador só existe para quem passou pela entrada nova.
## Consequences — emenda de 16/11/2026 (SEC-012: convite familiar)

O aceite por código familiar chama `family_invite_code_accept` — que consome o convite e
provisiona vínculo, perfil e membership numa transação — e grava o marcador `interesses` numa
segunda chamada, fora dessa transação. Se essa gravação falhar, a rota responde 503
`gravacao-indisponivel` sem expor o erro do banco e registra apenas uma mensagem estática: o
sucesso não é respondido enquanto um rascunho pessoal anterior pode continuar vivo.

A retomada não depende de o convite continuar `pending`. Ela funciona porque a rota **não
pré-valida o código com `family_invite_code_preview`** (que só casa convite `pending` e, depois do
aceite, responderia `unavailable` — gastando uma tentativa do limite e travando a segunda chamada
em 400). Quem decide é o próprio aceite: `family_invite_code_accept` reconhece quem já aceitou
aquele convite, devolve `ok` com o vínculo existente e **não** consulta o limite de tentativas
nesse caminho (bloco "Retomada", 20261023120000). A segunda chamada chega então à gravação do
marcador: 200 com `localityMember`, ou 503 de novo se ela falhar outra vez.

Código de outra pessoa continua recebendo exatamente a resposta genérica de hoje (`400
convite-invalido`, a mesma de código inexistente, vencido ou revogado): a verificação não virou
oráculo de quem aceitou o quê.

## Reopen condition

Um requisito de histórico da entrada, ou a decisão de manter o rascunho por mais de uma sessão de onboarding com dado adicional. Nesse caso, o ciclo de vida volta à mesa.

## Approval

Decisão de implementação da entrada ligada ao banco (LAN-F01). Tomada por delegação do dono em
02/11/2026 ("Você pode tomar decisões R3, apenas me traga no final do trabalho para que eu
ratifique"). A revisão independente e o parecer do `security-auditor` não puderam ser produzidos
neste executor (não há outro modelo disponível); ficam pendentes e listados em
[RATIFICACAO.md](RATIFICACAO.md) para a ratificação do dono.
