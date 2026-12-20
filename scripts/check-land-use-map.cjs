// Browser acceptance: node scripts/check-land-use-map.cjs [base URL]
const { chromium, expect } = require('@playwright/test')
;(async () => {
  const base = process.argv[2] || 'http://localhost:3102'
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--enable-unsafe-swiftshader'] })
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1200 } })
    const errors = []
    const tileRequests = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', r => { if (r.url().includes('/api/land-use-tiles/')) tileRequests.push(r.url()) })
    await page.goto(base + '/directory?tab=map', { waitUntil: 'domcontentloaded', timeout: 120000 })
    const panelButton = page.getByRole('button', { name: 'Map layers', exact: true })
    await panelButton.click({ timeout: 120000 })
    const choose = label => page.getByRole('radio', { name: label, exact: true }).click()
    await expect(page.getByRole('radio', { name: 'Practices only', exact: true })).toHaveAttribute('aria-checked', 'true', { timeout: 120000 })
    expect(tileRequests.length).toBe(0)
    const counts = await page.getByRole('group', { name: 'Map status filters' }).textContent()
    await choose('Land use · homes & landscape')
    await expect(page.getByText('Land-use tiles loaded', { exact: true })).toBeVisible({ timeout: 120000 })
    await expect(page.getByText(/Land-use tiles are unavailable/)).toHaveCount(0)
    expect(tileRequests.length).toBeGreaterThan(0)
    const canvas = page.locator('.maplibregl-canvas')
    const dots = page.getByRole('checkbox', { name: 'Show practice dots', exact: true })
    await dots.uncheck()
    await canvas.scrollIntoViewIfNeeded()
    const box = await canvas.boundingBox()
    let found = false
    for (const x of [0.4, 0.5, 0.6, 0.3, 0.7]) {
      for (const y of [0.3, 0.5, 0.7]) {
        await page.mouse.move(box.x + box.width * x, box.y + box.height * y)
        try { await expect(page.locator('.maplibregl-popup-content')).toContainText('CMAP · 2023 land use', { timeout: 1500 }); found = true; break } catch {}
      }
      if (found) break
    }
    expect(found).toBe(true)
    console.log('LAND HOVER', await page.locator('.maplibregl-popup-content').innerText())
    await dots.check()
    await page.mouse.move(0, 0)
    if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/dental-land-use-full.png`, fullPage: true })
    for (const [label, mode] of [['Where people live', 'homes'], ['Commercial & medical', 'sites'], ['Full land use', 'full']]) {
      await page.getByRole('button', { name: label, exact: true }).click()
      await expect(page.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-pressed', 'true')
      expect(new URL(page.url()).searchParams.get('landUse')).toBe(mode)
      await expect(page.getByRole('group', { name: 'Map status filters' })).toHaveText(counts)
      await page.mouse.move(0, 0)
      await canvas.scrollIntoViewIfNeeded()
      await page.waitForTimeout(700)
      if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/dental-land-use-${mode}.png`, fullPage: true })
    }
    await page.getByRole('button', { name: 'Where people live', exact: true }).click()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await panelButton.click({ timeout: 120000 })
    await expect(page.getByRole('radio', { name: 'Land use · homes & landscape', exact: true })).toHaveAttribute('aria-checked', 'true', { timeout: 120000 })
    await expect(page.getByRole('button', { name: 'Where people live', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('Land-use tiles loaded', { exact: true })).toBeVisible({ timeout: 120000 })
    await choose('Median household income')
    await expect(page.getByRole('radio', { name: 'Median household income', exact: true })).toHaveAttribute('aria-checked', 'true')
    await expect(page.locator('.maplibregl-popup-content')).toHaveCount(0)
    await choose('Practices only')
    await expect(page.getByRole('slider', { name: 'Layer strength' })).toHaveCount(0)
    expect(errors).toEqual([])
    console.log('PASS lazy loading, rendering, hover, three views, counts unchanged, URL restoration, prior layers and no browser exceptions')

    const failed = await browser.newPage()
    await failed.route('**/api/land-use-tiles/**', r => r.fulfill({ status: 503, body: 'Unavailable' }))
    await failed.goto(base + '/directory?tab=map&mapLayer=landuse', { waitUntil: 'domcontentloaded', timeout: 120000 })
    await failed.getByRole('button', { name: 'Map layers', exact: true }).click({ timeout: 120000 })
    await expect(failed.getByRole('region', {name:'Map layers'}).getByRole('alert')).toContainText('Land-use tiles are unavailable', { timeout: 120000 })
    await expect(failed.getByRole('group', { name: 'Map status filters' })).toBeVisible()
    await failed.unroute('**/api/land-use-tiles/**')
    await failed.getByRole('button', { name: 'Retry land-use layer' }).click()
    await expect(failed.getByText('Land-use tiles loaded', { exact: true })).toBeVisible({ timeout: 120000 })
    await expect(failed.getByRole('region', {name:'Map layers'}).getByRole('alert')).toHaveCount(0)
    console.log('PASS outage visibly warned and retry recovered')
    await page.setViewportSize({ width: 390, height: 844 })
    await choose('Land use · homes & landscape')
    await expect(page.getByRole('button', { name: 'Where people live', exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/dental-land-use-mobile.png`, fullPage: true })
    console.log('PASS mobile controls and no horizontal overflow')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
