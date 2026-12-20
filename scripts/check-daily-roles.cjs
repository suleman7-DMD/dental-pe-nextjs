// Browser-only workflow against an already running app. Uses an isolated
// context per device. Never posts to an ingestion or correction API.
const {chromium,webkit,expect}=require('@playwright/test')
const {mkdirSync}=require('node:fs')
const wait={timeout:35000}
const button=(ctx,name)=>ctx.getByRole('button',{name,exact:true})
const api='/api/daily-roles/history'
async function check(browser,base,width,{setup,commute=false}={}) {
  const height=width===320?568:width<720?844:925
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720,reducedMotion:'reduce'})
  if(setup) await setup(context)
  const page=await context.newPage()
  page.setDefaultTimeout(25000)
  const errors=[],unexpected=[]
  const privateMarker='LOCAL-ONLY-TEST-7D2'
  const dashboard=page.locator('.jc-dashboard'),map=page.locator('.of-map')
  const office=page.getByRole('dialog',{name:'Office',exact:true})
  const dialog=page.locator('dialog[open]').last()
  const close=async()=>{await dialog.locator('.dir-panel-header .dir-icon').last().click()}
  const shot=async label=>{
    const broken=await page.evaluate(()=>[...document.querySelectorAll('html,body,main,.of-feed,.of-legend,.jc-dashboard,dialog[open],.dir-panel-body,.jc-card,.jc-changes,.jc-filters,.jc-profile')]
      .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className))
    expect(broken,label+' overflow').toEqual([])
    if(process.env.CAPTURE_DIR) {
      mkdirSync(process.env.CAPTURE_DIR,{recursive:true})
      await page.waitForTimeout(550)
      await page.screenshot({path:process.env.CAPTURE_DIR+'/'+label+'-'+width+'.png',animations:'disabled'})
    }
  }
  page.on('pageerror',e=>errors.push(e.name))
  page.on('request',request=>{
    const u=new URL(request.url())
    if((request.postData()||'').includes(privateMarker)||request.url().includes(privateMarker)) unexpected.push('private marker')
    if(u.origin!==base || !u.pathname.startsWith('/api/')) return
    if(request.method()!=='GET' && !(u.pathname==='/api/commute-screen' && request.method()==='POST')) unexpected.push('write')
    if(u.pathname.startsWith('/api/daily-roles') && [...u.searchParams.keys()].some(k=>!['page','sequence'].includes(k))) unexpected.push('job parameters')
  })
  try {
    const history=page.waitForResponse(r=>new URL(r.url()).pathname===api && r.status()===200,wait)
    const start=Date.now()
    await page.goto(base+'/?explore=0',{waitUntil:'domcontentloaded',timeout:60000})
    const startChecks=button(page,'Daily Job Checks')
    await expect(startChecks).toBeVisible(wait)
    await startChecks.click()
    const response=await (await history).json()
    const receipt=response.receipt
    await expect(dashboard.locator('.jc-list-head h2')).toBeVisible(wait)
    const count=async()=>parseInt(await dashboard.locator('.jc-list-head h2').innerText())
    const openingCount=await count()
    expect(openingCount).toBe(receipt.current.core)
    await expect(map).toHaveAttribute('data-theme','hiring')
    const updates=dashboard.locator('.jc-change-row')
    const save=(await updates.count())?updates.first().locator('.dir-bookmark'):dashboard.locator('.jc-card .dir-bookmark').first()
    const savedName=(await save.getAttribute('aria-label')).replace(/^Save /,'')
    await save.click()
    await expect(save).toHaveAttribute('aria-pressed','true')
    const duration=Date.now()-start
    expect(duration).toBeLessThan(60000)
    console.log('Save',width,duration+'ms from cold page, 2 user actions,',openingCount,'core ads')
    await shot('saved')
    if(await updates.count()) await updates.first().locator('.jc-event').click()
    else await dashboard.locator('.jc-card-title').first().click()
    await expect(office).toContainText(savedName)
    await expect(office.locator('.jc-profile')).toBeVisible()
    await office.locator('.jc-timeline > summary').click()
    await expect(office.locator('.jc-timeline article').first()).toBeVisible()
    const terms=office.locator('.jc-timeline .jc-original').first()
    if(await terms.count()) {
      await terms.locator('summary').click()
      await expect(terms.locator('.jc-difference').first()).toBeVisible()
    }
    await expect(office.locator('.jc-sources a').first()).toHaveAttribute('href',/^https?:\/\//)
    await office.getByLabel('Job search status',{exact:true}).selectOption('contacted')
    await office.locator('textarea').first().fill(privateMarker)
    await shot('office')
    await close()
    await page.reload({waitUntil:'domcontentloaded'})
    await expect(dashboard.locator('.jc-list-head h2')).toBeVisible(wait)
    await page.locator('.of-saved-button').click()
    await expect(dialog).toContainText(savedName)
    await expect(dialog.locator('button.jc-saved-ad')).toHaveCount(1,wait)
    await expect(dialog.getByLabel('Job search status',{exact:true})).toHaveValue('contacted')
    await dialog.locator('button.jc-saved-ad').click()
    await expect(office.locator('.jc-job').first()).toHaveAttribute('data-key',await page.locator('button.jc-saved-ad').first().getAttribute('data-key'))
    await expect(office.locator('textarea')).toHaveValue(privateMarker)
    await close()
    await expect(office).toBeHidden()
    await close()
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    for(const name of ['7 days','30 days','90 days','All','Today']) {
      const period=button(dashboard.locator('.jc-range'),name)
      await period.click()
      await expect(period).toHaveAttribute('aria-pressed','true')
    }
    const quick=dashboard.locator('.jc-quick')
    for(const [caption,k] of [['Class of 2027','class2027'],['New grads','newGrads']]) {
      await button(quick,caption).click()
      const n=await count()
      expect(n).toBeLessThanOrEqual(receipt.current[k])
      expect(n).toBeGreaterThanOrEqual(receipt.current[k]-receipt.current.nearby)
      await expect(button(quick,caption)).toHaveAttribute('aria-pressed','true')
      if(n) {
        const cards=dashboard.locator('.jc-card')
        const more=dashboard.locator('.jc-locations')
        if(await more.count()) {
          await more.first().locator('summary').click()
          await expect(more.first().locator('.dir-bookmark').first()).toBeVisible()
          await more.first().locator('summary').click()
        }
        await expect(cards.first()).toContainText(caption)
      }
      await shot(k)
      await button(quick,caption).click()
      expect(await count()).toBe(openingCount)
    }
    for(const sort of ['posted','mentor','updated','class2027','match']) {
      await dashboard.getByLabel('Sort ads').selectOption(sort)
      await expect(dashboard.getByLabel('Sort ads')).toHaveValue(sort)
    }
    const settings=dashboard.locator('.jc-control')
    await settings.click()
    await button(dialog,'Mentorship').click()
    const matched=await dialog.locator('.jc-sub').first().textContent()
    await shot('filters')
    await dialog.locator('.jc-filter-footer .of-primary').click()
    expect(await count()).toBe(parseInt(matched))
    if(await count()) await expect(dashboard.locator('.jc-card').first()).toContainText(/mentor/i)
    await settings.click()
    await button(dialog,'Mentorship').click()
    await dialog.getByLabel('Radius center').selectOption('60540')
    await dialog.getByLabel('Within (mi)').fill('20')
    await dialog.getByLabel('Pay basis').selectOption('advertised')
    await dialog.getByLabel('Pay unit').selectOption('day')
    await dialog.getByLabel('At least ($)').fill('500')
    await dialog.locator('.jc-filter-footer .of-primary').click()
    await expect(dashboard).toContainText('20 mi from 60540')
    const nearby=await count()
    if(nearby) {
      await expect(dashboard.locator('.jc-card').first()).toContainText('/day')
      await expect(dashboard.locator('.jc-trip').first()).toContainText('mi')
    }
    await shot('radius')
    await page.reload({waitUntil:'domcontentloaded'})
    await expect(dashboard).toContainText('20 mi from 60540',wait)
    expect(await count()).toBe(nearby)
    await button(dashboard,'Reset').click()
    expect(await count()).toBe(openingCount)
    if(receipt.current.nearby) {
      await dashboard.getByRole('button',{name:/Include nearby ZIPs/}).click()
      await expect.poll(count).toBe(receipt.current.listed)
    }
    await map.getByRole('button',{name:'Refine hiring map'}).click()
    await dialog.getByLabel('Show offices with unknown hiring').check()
    await dialog.locator('.jc-filter-footer .of-primary').click()
    await expect.poll(async()=>Number(await map.getAttribute('data-mapped-count'))).toBeGreaterThan(2000)
    await map.getByRole('button',{name:'Refine hiring map'}).click()
    await dialog.getByLabel('Show offices with unknown hiring').uncheck()
    await dialog.locator('.jc-filter-footer .of-primary').click()
    if(!receipt.stale && await dashboard.locator('.jc-pin').count()) {
      await dashboard.locator('.jc-pin').first().click()
      await expect(map).toBeVisible()
      await expect(map.locator('.jc-map-office')).toBeVisible()
      await expect(map.locator('.jc-map-office')).toContainText(/\d{5}/)
      await expect(map.locator('.jc-map-lead .dir-bookmark')).toBeVisible()
      await shot('pin')
      await map.locator('.jc-map-office').click()
      await expect(office.locator('.jc-profile')).toBeVisible()
      await close()
      await expect(office).toBeHidden()
      await button(map,'Clear map selection').click()
      if(width<801) await map.locator('.of-map-return').click()
    }
    if(commute) {
      await button(page,'Home & commute').click()
      await dialog.getByLabel('Home city or ZIP').fill('60540')
      await dialog.locator('.of-suggestions button').first().click()
      await expect(dialog.locator('.of-home-use b')).toHaveCount(1,wait)
      await dialog.locator('.of-apply .of-primary').click()
      await expect(dashboard).toContainText('60540',wait)
      await dashboard.getByLabel('Sort ads').selectOption('commute')
      if(await count()) await expect(dashboard.locator('.jc-trip').first()).toContainText(/min out|junction/)
      await shot('drives')
    }
    await page.goto(base+'/directory?tab=saved',{waitUntil:'domcontentloaded'})
    await expect(page.locator('.dir-office').first()).toContainText(savedName,wait)
    await expect(page.locator('.dir-office .jc-badge').first()).toBeVisible(wait)
    await shot('directory')
    await page.goto(base+'/?sheet=roles',{waitUntil:'domcontentloaded'})
    const menu=page.getByRole('dialog',{name:'Dentist role leads',exact:true})
    await expect(menu).toContainText('Directory role mentions',wait)
    await expect(menu.locator('.jc-receipt')).toBeVisible(wait)
    const graduates=menu.getByRole('button',{name:/^Class of 2027 ·/})
    const matches=Number((await graduates.innerText()).split('·').pop())
    await shot('role-sheet')
    await graduates.click()
    await expect(menu).toBeHidden()
    await expect(button(dashboard.locator('.jc-quick'),'Class of 2027')).toHaveAttribute('aria-pressed','true',wait)
    await expect.poll(count).toBe(matches)
    await dashboard.locator('.jc-receipt > summary').click()
    await expect(dashboard.locator('.jc-receipt')).toContainText(receipt.run.id)
    await shot('receipt')
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
    console.log('PASS',width,'history, local return, stages, periods, evidence, filters, map and directory')
  } catch(e) {
    if(process.env.CAPTURE_DIR) await shot('failure').catch(()=>{})
    throw e
  } finally {await context.close()}
}
async function main() {
  const base=(process.argv[2]||'http://127.0.0.1:3248').replace(/\/$/,'')
  const browser=process.env.BROWSER==='webkit'?await webkit.launch({headless:true}):
    await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--enable-unsafe-swiftshader']})
  try {
    for(const width of (process.env.WIDTHS||'390,1366,320').split(',').map(Number))
      await check(browser,base,width,{commute:width===1366})
  } finally {await browser.close()}
}
module.exports={check}
if(require.main===module) main().catch(e=>{console.error(e.message.slice(0,700));process.exitCode=1})
