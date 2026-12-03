# Carga inicial de negócios

Os arquivos de entrada e imagens ficam fora do repositório. A prévia não acessa o banco:

```powershell
node scripts/seed-negocios-manaus.mjs --dry-run [arquivo.json]
```

Sem caminho informado, o script usa `Downloads/Conversa do WhatsApp com Classificados ACVMAF/negocios_bivaque_manaus_v2.json` no diretório do usuário. A localidade Manaus é consultada em `public.localities`.

A importação requer as migrações de cold-start e de reserva de fotos aplicadas, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` no ambiente. Com a manutenção abaixo em operação, execute:

```powershell
node scripts/seed-negocios-manaus.mjs --import [arquivo.json]
```

A RPC decide conflitos, supressões e fichas já reivindicadas. Os contadores de fotos pendentes ou ignoradas não comprovam que todas foram anexadas: podem representar ficha removida, posição já preenchida ou reserva anterior ainda ativa. Uma nova tentativa após expirar a reserva permite retomar; não sobrescreve anexos. O script não imprime dados das fichas nem a resposta de erro do servidor.

A limpeza recorrente está integrada ao trabalhador agendado `api/admin/document-removals`, que precisa estar ativo e monitorado inclusive após o fim da carga e por toda a vida das reservas, pois um upload pode terminar depois de uma remoção ou varredura. O comando abaixo também permite executá-la manualmente. A fila de reservas abandonadas guarda marcadores permanentes e é percorrida novamente desde o início; a fila de exclusões de fotos anexadas só é confirmada após exclusão bem-sucedida do Storage. Uma execução pontual não substitui esse processo. Não iniciar a carga até que essa manutenção recorrente esteja ativa e monitorada.

```powershell
node scripts/seed-negocios-manaus.mjs --cleanup
```

A limpeza usa `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. Essas credenciais são secretas; não as inclua em comandos, arquivos versionados ou logs. O uso de uma chave privilegiada e do banco pretendido é responsabilidade do operador; a prévia não valida acesso, migrações nem disponibilidade do processo de limpeza.
