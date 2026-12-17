# Curadoria do diretório

Ferramentas locais para exportações V2. A saída é material de revisão privado. Não existe caminho de importação ou atualização de perfil. A versão V3 modela candidatos a ficha comunitária com reputação zero. Reivindicar ou criar vitrine deverá preservar o mesmo identificador persistente após resolução da identidade.

## Reprodução em Windows

Use Python 3.12 em ambiente virtual fora do repositório. Execute a partir de `tools/seed-curation`. Defina `$origem` como a pasta local somente leitura, `$anterior` como a pasta do primeiro piloto e `$privado` como uma pasta externa com ACL exclusiva do operador. Destinos diferentes precisam de espaço privado independente. O manifesto contém nomes reais.

```powershell
python -m pip install -r requirements.txt
python -B -m unittest discover
python -B inventory.py --input $origem --output "$privado/inventario" --zip $zipGrande --zip $zipPequeno
python -B run.py --city Manaus --input $origem --output "$privado/base" --offline --dry-run
python -B run.py --city Manaus --input $origem --output "$privado/base" --offline --previous "$anterior/controle/dados.json"
python -B vision.py $origem "$privado/base"
python -B search.py $anterior "$privado/RESULTADOS_BUSCA.json"
```

Ajuste `--config` para outra cidade com os nomes de arquivo e padrão de conversa. O leitor pressupõe planilhas aprovadas e de revisão V2, chat Android em português e telefones brasileiros. `--suppressions` recebe lista JSON local de IDs ou E.164. Sem essa lista não há elegibilidade para publicação. Nenhuma sessão precisa de Supabase. Não use origem como saída. Para retomar, repita os mesmos argumentos e acrescente `--resume`. Mudança de conteúdo exige nova rodada. A chave aleatória local, os arquivos de entrada e a ordem da planilha determinam os IDs. IDs não sobrevivem a reordenação ou mudança de campos de identidade. Guarde a chave junto ao lote sob controle de acesso.

## Piloto autorizado

O bloco abaixo é opcional e consome franquia. Não repita a rodada entregue. Antes confirme assinatura, cota, saldo extra desligado e ausência de integrações externas. `SEED_CLI` pode apontar para o executável OpenCode 2 local. Não configure outro provedor. O adaptador usa servidor privado, diretório temporário, configuração sem ferramentas e uma lista de variáveis de processo. O cliente usa a autenticação instalada. A configuração não é sandbox de sistema operacional.

```powershell
python -B run.py --city Manaus --input $origem --output "$privado/base" --previous "$anterior/controle/dados.json" --provider opencode-go --model opencode-go/deepseek-v4.1-flash --batch-size 25 --concurrency 2 --limit 100 --pilot --quota-confirmed --resume
python -B repair.py "$privado/base"
python -B blind.py "$privado/base"
python -B audit.py "$privado/base"
```

Use repair apenas após os quatro lotes de 25 e apenas para formato inválido do executor 05. A chave excedente é ignorada, a proposta original válida é reaproveitada. Uma tentativa de reformatação por lote fica em cache separado. O cache guarda brutos. Timeout de 300 s por chamada. Retomada automática de estados incertos é proibida. Um marcador started exige conciliação manual. Não rode duas instâncias no mesmo destino. A CLI pode ter tentativas internas. Nunca copie resultados para Git.

## Revisão

Preencha primeiro a aba Referência cega de revisao.xlsx. A ordem dos termos é reduzida e as mensagens são vínculos possíveis por número. Consulte evidencias.json e a fonte local sempre que necessário. A linha de planilha inclui o cabeçalho, o número de mensagem é ordinal. Não use as propostas para formar a referência. Após congelá-la, abra proposals.json e predictions.json e preencha a segunda aba usando sim, nao ou na. Registre sim em caso de falha. Rode audit.py de novo. O denominador exclui campos vazios e não aplicáveis. O índice zero significa abstenção. A classificação micro soma erros entre classes como FP e FN. A referência humana e o controle dos riscos críticos são necessários mesmo com F1 alto.

## Visão

O OCR Windows usa pt-BR, lê apenas derivados WebP da V2 e descarta o texto. Para outra execução autorizada, go.py recebe a pasta privada e cria um desafio sintético. A função authorized_review de vision.py exige prova de capacidade, até 30 PNGs comerciais previamente tarjados identificados pelo SHA-256 e atestações humanas individuais. Nunca aponte para o acervo bruto. Fotos não herdam autorização do contato. Preço e vínculo permanecem pendentes.

A auditoria da V2, a arquitetura e o plano de importação descrevem os limites. As métricas de regressão não autorizam processamento integral.
