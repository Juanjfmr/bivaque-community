# Lições de servidor, banco e segurança

Todo contrato futuro cola este arquivo no contexto da tarefa. Cada lição tem o
**sintoma** (o que se vê), a **causa** (por que acontece) e o **jeito certo**.
Onde o repositório já tem um exemplo, o caminho aparece em `código`.

## pgTAP

1. **`select` solto no meio do arquivo vira "teste".**
   - Sintoma: linhas `ok` e números aparecem e o leitor de TAP conta como testes.
   - Causa: toda saída é TAP para o leitor.
   - Jeito certo: chamadas de preparo vão num `do $$ begin perform ...; end $$;`.
   - `código`: `supabase/tests/community-batch-approval.sql`.
2. **`UPDATE` dentro de subconsulta é recusado.**
   - Sintoma: erro de sintaxe/planejamento ao tentar atualizar dentro de um `select`.
   - Causa: não se aninha data-modifying statement em subconsulta.
   - Jeito certo: CTE no nível de cima — `with x as (update ...) select is(...)`.
3. **A pessoa da fixture precisa existir em `auth.users`.**
    - Sintoma: FK/insert falha, ou a RLS nega sem motivo aparente.
    - Causa: a persona ainda não é um usuário de verdade.
    - Jeito certo: inserir em `auth.users` antes de usá-la, com `reset role`.
    - `código`: `supabase/tests/community-join-reason.sql` (`reset role`), fixtures em `supabase/tests/fixtures/`.
4. **Uma exceção desfaz a transação inteira da chamada RPC.**
    - Sintoma: a "tentativa" inserida antes desaparece quando a RPC lança, e o teste não conta.
    - Causa: a exceção faz rollback de tudo o que a chamada tocou.
    - Jeito certo: limite de tentativa devolve status, não lança — padrão de `consume_verification_attempt`.
    - `código`: `supabase/migrations/20260815133000_verification_attempt_limit.sql`.
5. **Teste de limite não insere tentativas direto na tabela.**
    - Sintoma: contar linhas na tabela não reflete o fluxo real.
    - Causa: a contagem é gerida pela função, não pela escrita crua.
    - Jeito certo: chamar a função e contar as linhas que ela devolver.
    - `código`: `supabase/tests/verification-attempt-limit.sql`.

## Migrations

6. **Cada frente paralela usa uma faixa própria de horário no nome.**
    - Sintoma: duas migrations com o mesmo prefixo de timestamp colidem ao juntar as frentes.
    - Causa: faixas de horário sobrepostas no nome do arquivo.
    - Jeito certo: reservar uma faixa por frente (por exemplo `HH:00–HH:29` e `HH:30–HH:59`).
    - `código`: `supabase/migrations/` (nomes timestampados).

## Build do Next

7. **Rotas tipadas: `href` vindo de variável precisa do tipo `Route`.**
    - Sintoma: `tsc -p apps/web` passa, e o `next build` falha no `href`.
    - Causa: o Next valida rotas tipadas no build; o `tsc` sozinho não pega.
    - Jeito certo: `import type { Route } from "next"` e tipar o `href`.

## Gate

8. **A varredura de segredos pode sinalizar literais inofensivos.**
    - Sintoma: `PASSWORD = "..."` derruba o gate no estágio `secrets`.
    - Causa: a varredura casa pelo nome ligado ao valor (`password`, `secret`, `api_key`, `credential`), não pela forma do valor.
    - Jeito certo: investigar o valor e as exceções do scanner; nunca renomear um segredo para passar, nem registrar segredo no repositório.
    - `código`: `tests/secrets-scan.mjs`.

## Concorrência e atomicidade, para o desenho

9. **Várias escritas pela Data API não são uma transação.**
    - Sintoma: a primeira escrita entra e a segunda falha, deixando estado pela metade.
    - Causa: cada chamada é sua própria transação.
    - Jeito certo: o que precisa ser junto vai numa função do banco.
    - `código`: `supabase/migrations/20260825181742_provider_invitations.sql`.
10. **Contagem seguida de insert precisa de trava.**
    - Sintoma: dois pedidos simultâneos passam do limite contado.
    - Causa: ler e escrever em passos separados abre corrida.
    - Jeito certo: `pg_advisory_xact_lock`.
    - `código`: `supabase/migrations/20260825181742_provider_invitations.sql`, `supabase/migrations/20260923120000_service_request_open_cap.sql`.
11. **Retomada idempotente depois de recarregar a tela.**
    - Sintoma: quem recarrega no meio do fluxo volta ao começo, ou é movido para outro lugar.
    - Causa: a retomada não tem caminho próprio e reaproveita o início.
    - Jeito certo: um caminho real de retomada, que não move a pessoa de lugar.
12. **Posse derivada da sessão não é parâmetro — e o teto viaja com ela.**
    - Sintoma: a função privilegiada recebe `p_user_id` e cria em nome de quem chamou; a rota resolve a sessão e o banco não. Quando a função ganha `execute` para `authenticated`, o parâmetro vira escolha de qualquer chamador. E o limitador externo devolve "pode passar" quando falta configuração.
    - Causa: a autoridade ficou no chamador (rota), não no banco; e a janela do Upstash era a única barreira de um caminho que passou a ser alcançável pela Data API.
    - Jeito certo: `auth.uid()` com `28000` sem sessão na função pública; contagem e insert sob `pg_advisory_xact_lock` por titular; limitador ausente é 503, nunca livre; e as assinaturas antigas com id de titular saem com `drop function`, senão o buraco volta pelo grant esquecido.

## Contagem de rotas da API

- Branches paralelos que mexem no `TOTAL_DE_ROTAS` (`apps/web/lib/security/api-surface.ts`)
  precisam re-sync após merges: o CI do PR roda no merge com a main, então a contagem inclui rotas
  de outros lotes já mergeados. F08 precisou bumpar 86→87 depois que a main ganhou a rota
  `resolucao` do F04. Merge da main + reconferir a contagem antes do push final.

## Antes de remover uma rota

- "Zero importador vivo" mede-se contra os SPECS E2E ATIVOS, não só contra imports de produto: o
  /explorar/servicos do F07 tinha importador vivo (busca global web + atalho do Início + 24 e2E)
  que o grep do lote não olhou; o CI achou. Antes de matar rota, roda o spec que a exerce (ou
  declara por que ele morreria junto).

## Merge só pelo `merge-seguro.mjs` (16/11, HRN-005)

- **Faça o merge sempre por `node scripts/agents/merge-seguro.mjs <numero-do-PR>`**, nunca à mão
  com `gh pr merge`: o script confere pela API que o SHA do head tem o PR CI completo (job
  `ci-core`) e o agregador verdes e só então mergeia por squash amarrado ao SHA completo.
  (O check visual saiu do rito com o workflow, na limpeza.) O rito do ADR-20261114
  segue valendo (aplicar `ci:full`), mas a conferência deixou de ser memória: os 4 merges com
  Visual vermelho da janela de 16/11 (#240, #241, #244, #245) passaram justamente onde havia só
  rito.
