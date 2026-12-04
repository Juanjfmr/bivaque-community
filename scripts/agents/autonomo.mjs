#!/usr/bin/env node
// A seleção automática dependia do Kanban aposentado. O backlog é uma lista
// para planejamento, sem contrato de execução automática ou critérios de fechamento.
console.error(
  "Execução autônoma desativada: consulte docs/BACKLOG.md e defina a tarefa antes de executar.",
)
process.exitCode = 1
