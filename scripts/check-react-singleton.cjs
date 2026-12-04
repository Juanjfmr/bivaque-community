const path = require("node:path")

const consumers = ["apps/app", "apps/web"]
const versions = consumers.map((consumer) => {
  const file = require.resolve("react/package.json", { paths: [path.resolve(consumer)] })
  return require(file).version
})
for (const [index, consumer] of consumers.entries()) console.log(consumer, versions[index])
if (new Set(versions).size !== 1) {
  console.error("FALHA: versões distintas de React")
  process.exitCode = 1
}
