#!/usr/bin/env node
// Draw the RFF logo (an interlocked serif RFF woven through a footy) and write every icon the app uses.
// Usage: pnpm icons   (set CHROMIUM_PATH to use an already-installed Chromium)
// Output: src/assets/rff-mark.svg, public/images/{logo,logo-dark,favicon}.svg and the PNG icons.
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const blue = '#085dc7' // --primary, light
const lightBlue = '#4c9bf0' // --primary, dark
const white = '#ffffff'

// Letters on a 64 grid, drawn as square-ended strokes. The footy is a tilted outline around them.
const sw = 5
const gap = 2
const R = 'M10 52V12H18A9.5 9.5 0 0 1 18 31H10M16 31L27 52M4 52H16M4 12H10M22 52H32'
const F1 = 'M33 44V8M28 8H48V12.5M33 28H54M52.5 24.5V31.5M28 44H38'
const F2 = 'M47 58V18M42 18H61V24M47 38H57M56.5 34.5V41.5M41 58H53'
const s = 1.42
const ball = {
  d: `M${32 - 30 * s} 33C${32 - 25 * s} ${33 - 21 * s} ${32 + 25 * s} ${33 - 21 * s} ${32 + 30 * s} 33C${32 + 25 * s} ${33 + 21 * s} ${32 - 25 * s} ${33 + 21 * s} ${32 - 30 * s} 33Z`,
  t: 'rotate(-28 32 33)',
  sw: 4,
}
const parts = [ball, { d: R }, { d: F1 }, { d: F2 }]
// A part drawn later sits above earlier ones. Inside each circle the pair swaps, so strokes go over and under.
const weaves = [
  { top: 0, under: 3, x: 58, y: 6, r: 10 },
  { top: 2, under: 3, x: 48, y: 28, r: 9 },
]
const viewBox = { x: -13, y: -12, size: 90 }

/** The mark's SVG elements (defs and strokes) in the mark's own coordinates. */
function markElements(id, color) {
  const all = `x="-200" y="-200" width="464" height="464"`
  const halo = (p, attrs = '') =>
    `<g ${attrs}><path d="${p.d}"${p.t ? ` transform="${p.t}"` : ''} stroke="#000" stroke-width="${(p.sw ?? sw) + 2 * gap}"/></g>`
  let defs = ''
  let body = ''
  weaves.forEach((w, k) => {
    defs += `<clipPath id="${id}-in${k}"><circle cx="${w.x}" cy="${w.y}" r="${w.r}"/></clipPath>`
    defs += `<mask id="${id}-out${k}" maskUnits="userSpaceOnUse" ${all}><rect ${all} fill="#fff"/><circle cx="${w.x}" cy="${w.y}" r="${w.r}" fill="#000"/></mask>`
  })
  parts.forEach((p, i) => {
    let mask = `<rect ${all} fill="#fff"/>`
    parts.forEach((q, j) => {
      if (j === i) return
      const pair = weaves
        .map((w, k) => ({ ...w, k }))
        .filter((w) => (w.top === i && w.under === j) || (w.top === j && w.under === i))
      if (j > i) {
        const swaps = pair.filter((w) => w.top === i).map((w) => `mask="url(#${id}-out${w.k})"`)
        mask += halo(q, swaps.join(' '))
      } else {
        for (const w of pair.filter((w) => w.top === j)) mask += halo(q, `clip-path="url(#${id}-in${w.k})"`)
      }
    })
    defs += `<mask id="${id}-m${i}" maskUnits="userSpaceOnUse" ${all}>${mask}</mask>`
    body += `<g mask="url(#${id}-m${i})"><path d="${p.d}"${p.t ? ` transform="${p.t}"` : ''}${p.sw ? ` stroke-width="${p.sw}"` : ''}/></g>`
  })
  return `<defs>${defs}</defs><g fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="miter">${body}</g>`
}

/** The bare mark: transparent background. */
function mark(color) {
  const { x, y, size } = viewBox
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${size} ${size}"><title>RFF</title>${markElements('rff', color)}</svg>\n`
}

/** The mark on a blue tile. inset is the mark's share of the tile; radius 0 makes a full-bleed square. */
function tile({ inset, radius }) {
  const { x, y, size } = viewBox
  const box = size / inset
  const ox = x - (box - size) / 2
  const oy = y - (box - size) / 2
  const rx = radius * box
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ox} ${oy} ${box} ${box}"><title>RFF</title><rect x="${ox}" y="${oy}" width="${box}" height="${box}" rx="${rx}" fill="${blue}"/>${markElements('rff', white)}</svg>\n`
}

const web = resolve(import.meta.dirname, '..')
const out = (p) => resolve(web, p)

const svgs = {
  'src/assets/rff-mark.svg': mark('#000'), // used as a CSS mask, so only its shape matters
  'public/images/logo.svg': mark(blue),
  'public/images/logo-dark.svg': mark(lightBlue),
  'public/images/favicon.svg': tile({ inset: 0.86, radius: 0.22 }),
}
for (const [path, svg] of Object.entries(svgs)) await writeFile(out(path), svg)

const pngs = [
  // Install icons may be shown as they are, so they keep rounded corners.
  ['public/images/icon-192.png', 192, tile({ inset: 0.8, radius: 0.22 })],
  ['public/images/icon-512.png', 512, tile({ inset: 0.8, radius: 0.22 })],
  // Maskable: full bleed, mark inside the central 80% circle the platform may crop to.
  ['public/images/icon-maskable-512.png', 512, tile({ inset: 0.6, radius: 0 })],
  // iOS rounds the corners itself.
  ['public/images/apple-touch-icon.png', 180, tile({ inset: 0.74, radius: 0 })],
]
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
)
// One viewport for every size: resizing between shots can leave a stale frame in the capture.
const page = await browser.newPage({ viewport: { width: 640, height: 640 } })
for (const [path, size, svg] of pngs) {
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`
  )
  await page.locator('svg').screenshot({ path: out(path), omitBackground: true })
}
await browser.close()
console.log(`Wrote ${Object.keys(svgs).length} SVGs and ${pngs.length} PNGs.`)
