import { chromium } from 'playwright'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(__dirname, '../public/guides')

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 1800, height: 1000 },
  deviceScaleFactor: 2,
})
await page.goto('http://127.0.0.1:4173/guides/_frames.html', { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
for (let i = 1; i <= 4; i++) {
  await page.locator(`#frame-${i}`).screenshot({
    path: path.join(outDir, `step-${i}.png`),
    type: 'png',
  })
  console.log('saved step', i)
}
await browser.close()
