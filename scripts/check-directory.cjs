// Run against a server with an installed office edition, using an empty browser context.
const { chromium, expect } = require('@playwright/test')
const { readFile } = require('node:fs/promises')

async function check(browser, base, width) {
  const page = await browser.newPage({viewport:{width, height:850}, hasTouch:width<720})
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const button = (name,scope=page) => scope.getByRole('button',{name,exact:true})
  const nav = page.getByRole('navigation',{name:'Directory navigation'})
  const first = page.locator('.dir-office .dir-name a').first()
  const detail = page.getByRole('dialog',{name:'Office',exact:true})
  const query = page.getByLabel('Search directory',{exact:true})
  const local = 'Test note in an isolated browser context'
  const checkWidth = async () => expect(await page.evaluate(() =>
    ['body','main','dialog[open]'].every(selector=>{
      const el=document.querySelector(selector)
      return !el || el.scrollWidth<=el.clientWidth+1
    }))).toBe(true)
  try {
    const snapshot = page.waitForResponse(r=>new URL(r.url()).pathname==='/api/directory-live' && r.status()===200)
    await page.goto(base+'/directory',{waitUntil:'domcontentloaded'})
    const {edition,zips,visible} = await (await snapshot).json()
    expect(edition.revision).toMatch(/^[a-f0-9]{64}$/)
    expect(zips.length).toBeGreaterThan(250)
    expect(visible.length).toBeGreaterThan(2500)
    expect(visible.filter(o=>!o.proof || !o.latitude || !o.longitude || !o.phone)).toHaveLength(0)
    for (const key of ['ownership_tier','estimated_revenue','year_established','employee_count','owner_doctor_or_group','general_note']) {
      expect(visible.filter(o=>o[key]!=null)).toHaveLength(0)
    }
    const nearby = new Set(zips.filter(z=>z.nearby).map(z=>z.zip))
    const core = visible.filter(o=>!nearby.has(o.zip)).length
    await first.waitFor()
    await expect(page.locator('.dir-total strong')).toHaveText(core.toLocaleString('en-US')+' offices')
    await checkWidth()
    await button('Filters').click()
    await checkWidth()
    await button('Close filters').click()
    const name = await first.innerText()
    await query.fill(name)
    await page.getByRole('link',{name,exact:true}).first().click()
    await expect(detail.getByRole('heading',{name,exact:true})).toBeVisible()
    await checkWidth()
    const id = new URL(page.url()).searchParams.get('office')
    expect(id).toBeTruthy()
    await button('Save '+name,detail).click()
    await detail.getByLabel('Job search status',{exact:true}).selectOption('contacted')
    await detail.locator('textarea').fill(local)
    await button('Close office',detail).click()
    await nav.getByRole('link',{name:/Saved/}).click()
    await page.reload({waitUntil:'domcontentloaded'})
    await first.waitFor()
    await expect(first).toHaveText(name)
    await expect(page.getByLabel('Job search status',{exact:true})).toHaveValue('contacted')
    await first.click()
    await expect(detail.locator('textarea')).toHaveValue(local)
    expect(new URL(page.url()).searchParams.get('office')).toEqual(id)
    await button('Close office',detail).click()
    const download = page.waitForEvent('download')
    await button('Export CSV').click()
    const csv = await readFile(await (await download).path(),'utf8')
    expect(csv).not.toContain(local)
    expect(csv.length).toBeGreaterThan(100)
    await nav.getByRole('link',{name:'Compare ZIPs'}).click()
    const table = page.locator('.dir-zip-table')
    await table.waitFor()
    await checkWidth()
    await table.getByRole('button',{name:/^Compare \d{5}$/}).first().click()
    await expect(page.getByRole('region',{name:'Selected ZIPs'})).toBeVisible()
    await checkWidth()
    await table.getByRole('button',{name:/^List offices in \d{5}$/}).first().click()
    expect(new URL(page.url()).searchParams.get('zip')).toMatch(/^\d{5}$/)
    expect(errors).toEqual([])
    console.log('PASS',width,edition.revision.slice(0,12),core,'watched offices, search, detail, saved notes, status, CSV, ZIP comparison and layout')
  } finally { await page.close() }
}

;(async () => {
  const base=(process.argv[2]||'http://localhost:3000').replace(/\/$/,'')
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined})
  try {
    for (const width of [1440,390,320]) await check(browser,base,width)
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
