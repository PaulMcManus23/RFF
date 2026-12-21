// Fails the build if the site about to be deployed holds league data. The repo and the site are
// public-facing; real seasons, workbooks and people.json live only in public/data on a dev machine.
// Usage: node scripts/check-no-league-data.mjs dist
import { readdirSync } from 'node:fs'
import path from 'node:path'

const root = process.argv[2] ?? 'dist'
const forbidden = [
  (name, isDir) => isDir && name === 'data',
  (name) => /\.xlsx?$/i.test(name),
  (name) => name === 'people.json',
  (name) => /^season-\d{4}(\.expected)?\.json$/.test(name),
]

const found = []
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (forbidden.some((f) => f(entry.name, entry.isDirectory()))) found.push(full)
    else if (entry.isDirectory()) walk(full)
  }
}
walk(root)

if (found.length) {
  console.error(`League data found in ${root}; it must not be deployed:\n${found.map((f) => `  ${f}`).join('\n')}`)
  process.exit(1)
}
console.log(`No league data in ${root}.`)
