# Carga inicial de negócios

Os arquivos de entrada e imagens ficam fora do repositório. A prévia não acessa o banco e exige o
caminho do JSON — não existe caminho padrão:

```powershell
node scripts/seed-negocios-manaus.mjs --dry-run C:\caminho\negocios_bivaque_manaus.json
```

A prévia imprime o resumo antes de recusar categoria pendente de revisão, então o que foi pulado e o
motivo aparecem mesmo quando o comando termina em erro. Na importação, a localidade Manaus é consultada em
`public.localities`.

A importação requer as migrações de cold-start e de reserva de fotos aplicadas, `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY` no ambiente. A carga está bloqueada e exige autorização própria, conforme `tools/seed-curation/PLANO_DE_IMPORTACAO.md`. Após autorização e com a manutenção abaixo em operação:

```powershell
node scripts/seed-negocios-manaus.mjs --import C:\caminho\negocios_bivaque_manaus.json
```

### Quem mora ou entrega na vila

Um segundo arquivo, também fora do repositório, liga cada negócio à vila pelo mesmo `telefone_normalizado` da carga ([decisão 0005](decisoes/0005-filtro-da-vila-por-declaracao.md)). O contrato do arquivo da carga não muda, e sem `--vila` a carga é a de sempre.

```powershell
node scripts/seed-negocios-manaus.mjs --dry-run C:\caminho\negocios.json --vila C:\caminho\vila.json
node scripts/seed-negocios-manaus.mjs --import C:\caminho\negocios.json --vila C:\caminho\vila.json
```

```json
{
  "vila": "nome da vila, como no bairro do perfil",
  "negocios": [
    { "telefone_normalizado": "…", "vinculo": "mora", "descricao_servico": "texto sem a menção" }
  ]
}
```

- `vinculo` é `mora` ou `entrega`; sem ele, a linha só troca o texto.
- `nome_exibicao` e `descricao_servico` são opcionais e substituem os da carga. A cidade inteira lê esses textos, então a carga para se algum ainda disser “Ajuricaba” ou “Vila Militar”.
- A carga também para se houver telefone repetido ou que não está no arquivo principal. O resumo diz quantos moram, quantos entregam e quantos textos foram trocados, sem nome nem telefone.
- A importação grava a marca logo depois da ficha, por `provider_village_marks`. Rodar de novo atualiza a marca, mas não o texto de ficha que já existe: use `--vila` já na primeira importação.

`--dry-run` e `--import` exigem arquivo; `--cleanup` não recebe arquivo. Argumentos inválidos exibem a mensagem de uso.

A RPC decide conflitos, supressões e fichas já reivindicadas. Os contadores de fotos pendentes ou ignoradas não comprovam que todas foram anexadas: podem representar ficha removida, posição já preenchida ou reserva anterior ainda ativa. Uma nova tentativa após expirar a reserva permite retomar; não sobrescreve anexos. O script não imprime dados das fichas nem a resposta de erro do servidor.

A limpeza recorrente está integrada ao trabalhador agendado `api/admin/document-removals`, que precisa estar ativo e monitorado inclusive após o fim da carga e por toda a vida das reservas, pois um upload pode terminar depois de uma remoção ou varredura. O comando abaixo também permite executá-la manualmente. A fila de reservas abandonadas guarda marcadores permanentes e é percorrida novamente desde o início; a fila de exclusões de fotos anexadas só é confirmada após exclusão bem-sucedida do Storage. Uma execução pontual não substitui esse processo. Não iniciar a carga até que essa manutenção recorrente esteja ativa e monitorada.

```powershell
node scripts/seed-negocios-manaus.mjs --cleanup
```

A limpeza usa `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. Essas credenciais são secretas; não as inclua em comandos, arquivos versionados ou logs. O uso de uma chave privilegiada e do banco pretendido é responsabilidade do operador; a prévia não valida acesso, migrações nem disponibilidade do processo de limpeza.

## Pedidos de assumir ou remover

Abra **Pedidos sobre negócios** no painel do operador e revise primeiro a aba **Abertos**. Confirme uma remoção direta somente depois de validar o pedido de oposição sobre uma ficha comunitária sem titular. A confirmação retira a ficha de circulação, descarta contato e nota dos pedidos associados e agenda a exclusão das fotos.

Encaminhe reivindicações e pedidos de remoção sobre fichas com titular para o atendimento de privacidade e titularidade. A aba **Em verificação** mantém o pedido acompanhado até a equipe responsável conferir a identidade e decidir o encaminhamento adequado. Consulte o contato apenas na fila restrita. Use o identificador do pedido como referência no acompanhamento e evite copiar o contato e a mensagem para anotações ou logs.

Encerre o pedido na fila depois de concluir o atendimento e dar retorno à pessoa pelo canal autorizado da equipe. O encerramento descarta o contato e a nota e preserva o registro operacional. Consulte **Registro das ações** para auditar quem encaminhou, encerrou ou removeu a ficha. A remoção registra também a referência de cada pedido associado que encerrou na mesma operação.
