#!/usr/bin/env node
// Screenshot every Storybook story in light and dark, desktop and phone.
// Usage: pnpm screenshots [filter]   (builds Storybook first; filter matches story ids)
// Output: screenshots/<story-id>--<theme>--<viewport>.png (gitignored)
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright'

const root = resolve('storybook-static')
const out = resolve('screenshots')
const filter = process.argv[2] ?? ''
if (!existsSync(join(root, 'index.json'))) {
  console.error('Run `pnpm build-storybook` first (pnpm screenshots does this for you).')
  process.exit(1)
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }
const server = createServer(async (req, res) => {
  const path = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))
  try {
    const body = await readFile(path.endsWith('/') ? join(path, 'index.html') : path)
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(0)
const port = server.address().port

const index = JSON.parse(await readFile(join(root, 'index.json'), 'utf8'))
const stories = Object.values(index.entries).filter((e) => e.type === 'story' && e.id.includes(filter))
const viewports = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }
await mkdir(out, { recursive: true })

// CHROMIUM_PATH: use an already-installed Chromium instead of Playwright's download.
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
)
let n = 0
const failures = []
for (const [vpName, viewport] of Object.entries(viewports)) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 })
  let errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text().split('\n')[0]))
  for (const s of stories) {
    for (const theme of ['light', 'dark']) {
      errors = []
      await page.goto(`http://localhost:${port}/iframe.html?id=${s.id}&viewMode=story&globals=theme:${theme}`)
      await page.waitForSelector('#storybook-root > *', { timeout: 15000 })
      // Stories named *-dialog open a dialog in their play function.
      if (s.id.endsWith('-dialog')) await page.waitForSelector('[role=dialog], [role=alertdialog]', { timeout: 15000 })
      // Stories named *-menu open a dropdown (a menu or a select's list) in their play function.
      if (s.id.endsWith('-menu')) await page.waitForSelector('[role=menu], [role=listbox]', { timeout: 15000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
      // A full page resizes the window, which closes a select's list.
      await page.screenshot({ path: join(out, `${s.id}--${theme}--${vpName}.png`), fullPage: !s.id.endsWith('-menu') })
      if (errors.length) failures.push(`${s.id} (${theme}, ${vpName}): ${errors[0]}`)
      n++
    }
  }
  await page.close()
}
await browser.close()
server.close()
console.log(`${n} screenshots in ${out}`)
if (failures.length) {
  console.error(`\n${failures.length} stories logged errors:\n` + failures.join('\n'))
  process.exit(1)
}
