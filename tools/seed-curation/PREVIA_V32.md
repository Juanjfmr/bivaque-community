# Prévia local V3.2

> Retrato de 12/2026. A API ordena por ID e o app está em reconstrução. Confira `apps/web/app/api/app/negocios/route.ts` e `apps/app/src/roteador.tsx`.

Use o ambiente de V31.md. O diretório de saída precisa ser privado, exclusivo e externo ao repositório. A ferramenta confere a origem com o manifesto, cruza os IDs da V3.1 com a população da V3 e usa apenas o modo de prévia do importador. Não forneça credenciais de banco.

```powershell
python -B seed32.py --src $origem --previous $v3 --pilot $v31 --output $privado
python -B -m unittest discover
```

O argumento opcional --deny aceita um JSON local com uma lista de IDs de origem ou telefones E.164. A lista bloqueia também contatos secundários e alternativos. Mesmo com lista informada, a ferramenta não libera carga.

A prévia verifica formato e projeção por categoria para as fichas comunitárias sem conflitos conhecidos. Por decisão do responsável, Manaus identifica o catálogo. A seleção dispensa evidência territorial e não consulta conversas nem arquivos de território. Sede, área de atendimento e entrega permanecem desconhecidas. A origem de cada ficha é preservada, inclusive quando indicada por terceiros. A fonte V2 não comprova autorização comercial ou titularidade. Não deduzir cobertura a partir do DDD, do nome ou da presença no grupo. A descrição transporta o segmento da taxonomia e, quando disponível, um fato aceito da curadoria V3.1. Exige fila A, estado candidato, correspondência integral com um fato de serviço ou produto e redação de vocabulário fechado. Fotos e bairros são omitidos. A contagem histórica é zerada.

Somente resumo.json pode ser compartilhado. O envelope previa-privada.json é aceito exclusivamente por --dry-run. Não extraia uma lista para carga. A oposição e a autorização de publicação continuam pendentes. O diretório utiliza ordem alfabética após paginação por ID.

## Descrições a partir do resumo V2

Use uma pasta nova para comparar a saída com a execução anterior.

```powershell
python -B seed32.py --src $origem --previous $v3 --pilot $v31 --output $privadoNovo --enrich
```

A opção `--enrich` aplica a lista de expressões de `enrich_preview.py` somente após a seleção e as supressões. Ela verifica a categoria, corta a seção de nomes alternativos e recusa perguntas, termos de risco e alguns padrões de negação. Apenas rótulos predefinidos entram na descrição. A auditoria privada registra a linha quando há ganho. A saída sem a opção preserva o comportamento anterior.

As regras são específicas para resumos comerciais V2. Aplicá-las diretamente a mensagens avulsas pode atribuir uma oferta ao sujeito errado. Segmento, preço atual, indicação, sede e autorização de publicação não são inferidos. Um termo no resumo histórico não garante disponibilidade atual.

Para acrescentar uma expressão, teste termos genéricos, perguntas, negações e repetição de uma segunda execução. Confira a origem e a contagem de contatos elegíveis antes de comparar buscas. O índice de imagens usa caminhos relativos completos e recusa ambiguidades. Refaça inventários antigos antes de consultar hashes de fotos com nomes repetidos.
