---
id: 0001
titulo: Indicação direta na ficha do negócio
status: aceita
data: 2026-12-22
aceita_em: 2026-12-22
substituida_por:
---

# 0001 — Indicação direta na ficha do negócio

## Contexto

O protótipo aprovado tem "Indicar" na ficha: uma por família, nota opcional de até 280 caracteres, opção de mostrar o bairro, editar e retirar. Hoje `app-negocios.ts` devolve `indicacoes: 0` fixo. O ADR-20260925-pagina-do-negocio (D4) só prevê reputação por negócio marcado em resposta de pergunta; não achei essa marcação nas migrations. A F07 (R2) diz que o histórico de menções não gera reputação nem ordenação. Já existem as notas de vizinhança (3 a 500 caracteres, até 3 por pessoa e negócio, sem edição, anônimas).

Em 17/12/2026 o dono concordou em afrouxar a regra, pedindo ADR aceito antes do código.

## Decisão

- Tabela nova de indicação (negócio, cidade, autor, nota opcional, mostrar bairro, retirada), com RLS habilitada e forçada e grants mínimos, em migration nova.
- **Família** é a chave de `private.family_key`: a raiz do vínculo em `private.family_account_links` (titular e familiares, transitivo); sem vínculo, a própria pessoa. A chave nunca sai do banco.
- Uma indicação ativa por família e negócio, garantida no banco com trava por família. A contagem é de chaves distintas calculada na leitura, para que um vínculo feito depois não conte em dobro.
- Só o autor edita ou retira. Outro familiar vê apenas que a família já indicou.
- Escreve quem é membro ativo da cidade do negócio e pode escrever conteúdo (mesmos vetos das notas). O responsável e a família dele não indicam a própria ficha. A cidade é derivada no banco.
- Lê quem é membro da cidade e enxerga a ficha, só por função que não devolve autor, id de usuário nem hora (só o dia). Bloqueio não filtra, para não revelar autoria. Conta com exclusão pedida ou apagada não conta.
- Bairro: opcional e desligado por padrão; mostra "Família de <bairro>" só para bairro civil. Vila militar nunca aparece.
- A nota pode ser denunciada; o operador pode ocultar a nota ou remover a indicação.
- `indicacoes` passa a ser a contagem real de famílias. `seed_referrals_count` (carga) não entra nela. Dinheiro nunca altera contagem nem ordem.
- **Convivência com D4:** quando a marcação em respostas existir, o número é a união por família (quem marcou e indicou conta uma vez).
- **Notas de vizinhança:** tabela e dados ficam; as telas novas não criam notas. Nota não é indicação e nenhuma é convertida.

## Alternativas

1. **Tabela própria (recomendada, a decisão acima).** Regras e semântica próprias: uma por família, editável, nota opcional.
2. **Marcar a nota de vizinhança como indicação.** Reaproveita leitura e denúncia, mas a nota exige texto, permite 3 por pessoa, não se edita e passaria a ter dois significados. Recusada.
3. **Só D4 (marcação em resposta).** Mantém a regra aceita e cada número tem conversa de origem, mas a ficha não teria o botão do protótipo e a contagem começaria zerada.
4. **Só o voto, sem nota.** Menos moderação e menos risco de identificar o autor, mas "Quem já indicou" ficaria sem conteúdo.

## Consequências

- Substitui em parte o D4 do ADR-20260925 (a ligação deixa de nascer só de quem responde; a contagem deixa de ser só de marcações) e a alternativa "marcação é a fonte da contagem" do mesmo ADR.
- A F07 precisa mudar a R2 no mesmo PR do código.
- Riscos: em cidade ou bairro pequeno, nota e data podem identificar a família; um familiar descobre que a família já indicou; quem acompanha a contagem pode datar uma indicação.
- Exige pgTAP positivo e negativo (outra cidade, `read_only`, dono, segunda conta da família, autor ausente na resposta).
- Suposição: o direito de indicar não exige o nível de verificação além do de membro ativo.
