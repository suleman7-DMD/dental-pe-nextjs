// Production smoke check: node scripts/check-socioeconomic-map.cjs [base URL]
// Optional PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH for an existing browser install.
const { chromium, expect } = require('@playwright/test')

;(async () => {
  const base = process.argv[2] || 'http://localhost:3101'
  const browser = await chromium.launch({ headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/directory?tab=map', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.getByRole('button', { name: 'Map layers', exact: true }).click({timeout:120000})
    const choose = label => page.getByRole('radio', {name:label,exact:true}).click()
    const summary = page.getByRole('group', {name:'Map status filters'})
    await expect(page.getByRole('button', {name:'Fit all dots'})).toBeEnabled({timeout:120000})
    const counts = await summary.textContent()
    const data = await page.request.get(base + '/data/chicagoland-acs-2024.geojson')
    expect(data.ok()).toBe(true)
    expect((await data.json()).features).toHaveLength(2339)
    const canvas = page.locator('.maplibregl-canvas')
    const dots = page.getByRole('checkbox', { name: 'Show practice dots', exact: true })
    const popup = page.locator('.maplibregl-popup-content')
    for (const metric of ['income', 'education']) {
      await choose(metric === 'income' ? 'Median household income' : 'Education: bachelor’s degree or higher')
      await expect(page.getByText(/Illinois census-tract estimates/)).toBeVisible()
      await expect(page.getByText('Loading layer…', { exact: true })).toBeHidden({ timeout: 60000 })
      await expect(page.getByText(/Layer unavailable/)).toHaveCount(0)
      await expect(page.getByRole('slider', { name: 'Layer strength' })).toBeEnabled()
      await dots.uncheck()
      await canvas.scrollIntoViewIfNeeded()
      const box = await canvas.boundingBox()
      // Find a land tract in the initial Chicago viewport; don't depend on one pixel.
      let found = false
      for (const x of [0.55, 0.45, 0.65, 0.35]) {
        await page.mouse.move(box.x + box.width * x, box.y + box.height * 0.5)
        try { await expect(popup).toContainText('90% MOE', { timeout: 3000 }); found = true; break } catch {}
      }
      expect(found).toBe(true)
      await expect(popup).toContainText(metric === 'income' ? 'Median household income' : 'Education: bachelor’s degree or higher')
      await expect(popup).toContainText(metric === 'income' ? '±$' : 'pts')
      console.log(metric.toUpperCase(), await popup.innerText())
      await dots.check()
      await expect(summary).toHaveText(counts)
      await canvas.scrollIntoViewIfNeeded()
      if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/dental-${metric}-map.png` })
    }
    await choose('Practices only')
    await expect(page.getByRole('slider', { name: 'Layer strength' })).toHaveCount(0)
    await expect(popup).toHaveCount(0)
    await choose('Population density')
    await expect(page.getByText(/WorldPop 2026 modeled population on/)).toBeVisible()
    await expect(summary).toHaveText(counts)
    expect(errors).toEqual([])
    console.log('PASS: both rendered layers, tract hover values/MOE, practice toggles, unchanged counts, population selectable; no browser errors.')

    const failed = await browser.newPage()
    await failed.route('**/data/chicagoland-acs-2024.geojson', route => route.fulfill({ status: 503, body: 'Unavailable' }))
    await failed.goto(base + '/directory?tab=map', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await failed.getByRole('button', {name:'Map layers',exact:true}).click({timeout:120000})
    await failed.getByRole('radio', {name:'Median household income',exact:true}).click()
    await expect(failed.getByText(/Layer unavailable/)).toBeVisible({ timeout: 60000 })
    await expect(failed.getByRole('group', {name:'Map status filters'})).toBeVisible()
    console.log('PASS: failed Census request visibly warned; office layer retained.')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
