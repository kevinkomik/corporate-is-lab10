import { readFileSync } from 'node:fs'

const data = JSON.parse(readFileSync('dist/stats.json', 'utf8'))
const { nodeParts, nodeMetas } = data

// moduleParts = { "assets/index-….js": partUid } — раскладываем модули по чанкам
const perChunk = new Map()
for (const meta of Object.values(nodeMetas)) {
  for (const [chunk, partUid] of Object.entries(meta.moduleParts ?? {})) {
    if (!perChunk.has(chunk)) perChunk.set(chunk, new Map())
    const modules = perChunk.get(chunk)
    const size = nodeParts[partUid]?.renderedLength ?? 0
    modules.set(meta.id, (modules.get(meta.id) ?? 0) + size)
  }
}

const chunks = [...perChunk.entries()]
  .map(([chunk, modules]) => ({
    chunk,
    modules,
    total: [...modules.values()].reduce((a, b) => a + b, 0),
  }))
  .sort((a, b) => b.total - a.total)

const main = chunks[0]
const rows = [...main.modules.entries()].sort((a, b) => b[1] - a[1])

console.log(`Основной файл: ${main.chunk} — ${(main.total / 1024).toFixed(1)} kB, модулей ${rows.length}\n`)
rows.slice(0, 16).forEach(([id, size]) =>
  console.log(String((size / 1024).toFixed(1)).padStart(8), 'kB  ', id.replace(/^.*node_modules\//, '')),
)

const devtools = rows.filter(([id]) => /devtools/i.test(id))
console.log('\nМодули devtools в основном файле:', devtools.length)
devtools.forEach(([id, size]) => console.log(String((size / 1024).toFixed(1)).padStart(8), 'kB  ', id))
