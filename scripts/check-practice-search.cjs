// Reconcile the browser against the edition it actually received. Read-only
// requests, disposable browser storage, and optional localhost-only fixtures.
const {chromium,webkit,expect}=require('@playwright/test')
const {readFileSync,mkdirSync}=require('node:fs')
const {join}=require('node:path')
const base=(process.argv[2]||'http://127.0.0.1:3194').replace(/\/$/,'')
const fixtures=process.argv.includes('--fixtures')
const dir=process.env.OPPORTUNITY_FIXTURES
if(fixtures && (!dir || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base))) throw Error('Use a localhost URL and OPPORTUNITY_FIXTURES')
const sizes=process.env.WIDTHS?.split(',').map(Number)||[1440,390,320]
const captures=process.env.CAPTURE_DIR
if(captures) mkdirSync(captures,{recursive:true})
const wait={timeout:35000}

async function run(browser,width) {
  const mobile=width<700
  const page=await browser.newPage({viewport:{width,height:width===320?568:mobile?844:900},
    hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
    if(r.url().startsWith(base+'/api/') && !['GET','HEAD'].includes(r.method())) errors.push('Unexpected write')
  })
  if(fixtures) {
    await page.route('**/api/directory-live*',route=>{
      const file=route.request().url().includes('nearby=1')?'nearby':'core'
      return route.fulfill({status:200,contentType:'application/json',headers:{etag:'"'+file+'-search"'},
        body:readFileSync(join(dir,file+'.json'))})
    })
  }
  const dialog=page.locator('dialog[open]').last()
  const map=page.locator('.of-map')
  const shot=async name=>{
    if(!captures)return
    await page.waitForTimeout(300)
    await page.screenshot({path:join(captures,name+'-'+width+'.png'),animations:'disabled'})
  }
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
  const colors=async()=>{await button('Change map colors').click();await dialog.getByLabel('Map tools').waitFor()}
  const close=async()=>{await dialog.locator('.dir-panel-header .dir-icon').last().click();await dialog.waitFor({state:'hidden'})}
  const shown=async n=>expect(map).toHaveAttribute('data-mapped-count',String(n),wait)
  const clear=async()=>button('Clear all').click()
  const quick=async name=>{
    await colors()
    await button('Quick searches',dialog).click()
    await check('shortcuts')
    await dialog.getByRole('button',{name}).click()
    await dialog.waitFor({state:'hidden'})
  }
  const check=async stage=>{
    const broken=await page.evaluate(()=>[...document.querySelectorAll('html,body,main,.of-feed,.of-legend,.of-swatches,dialog[open],.dir-panel-body,.of-edit,.of-fit,.of-recommendation,.of-header,.of-toolbar')]
      .filter(el=>el.scrollWidth>el.clientWidth+2).map(e=>e.className))
    expect(broken,stage+' '+width).toEqual([])
  }
  try {
    const raw=page.waitForResponse(r=>r.url().includes('/api/directory-live')&&r.status()===200,wait)
    await page.goto(base+'/?explore=0',{waitUntil:'domcontentloaded',timeout:60000})
    const edition=await (await raw).json()
    const offices=edition.visible.filter(o=>!edition.zips.some(z=>z.nearby&&z.zip===o.zip))
    const has=(o,tag,scope)=>o.profile?.notes?.some(n=>n.tags.includes(tag) && (!scope||scope===n.scope))
    const fees=offices.filter(o=>has(o,'fee_for_service'))
    const both=fees.filter(o=>has(o,'network') || o.profile.planStatements?.some(s=>s.status==='in_network'))
    const supported=both.filter(o=>has(o,'dso'))
    const branded=offices.filter(o=>has(o,'local_brand')&&has(o,'dso'))
    const mentoring=offices.filter(o=>has(o,'mentorship'))
    const branch=mentoring.filter(o=>has(o,'mentorship','office'))
    const early=branch.filter(o=>has(o,'new_grad','office'))
    expect(early.length,'Need an edition with new graduate evidence').toBeGreaterThan(0)
    await expect(map).toHaveAttribute('data-loaded','true',wait)
    await shown(offices.length)
    await check('start')
    await shot('start')
    await colors()
    await button('DSO support',dialog).click()
    await expect(map).toHaveAttribute('data-theme','support')
    await colors()
    await expect(dialog).toContainText(both.length+' of '+fees.length+' fee-for-service offices')
    await expect(dialog).toContainText(supported.length+' of those '+both.length)
    await check('support')
    await shot('support')
    await dialog.getByLabel('Find map color option').fill('FFS')
    await dialog.locator('.of-result-line').first().click()
    await expect(map).toHaveAttribute('data-theme','fact_fee_for_service')
    await shown(offices.length)
    await colors()
    await dialog.getByLabel('Matches only').check()
    await shown(fees.length)
    await close()
    await check('hide')
    await shot('fees')
    await button('End preview').click()
    await shown(offices.length)
    await colors()
    await button('Quick searches',dialog).click()
    await shot('choices')
    await dialog.getByRole('button',{name:/New grads with mentoring/}).click()
    await shown(early.length)
    await check('combination')
    await shot('results')
    const row=page.locator('.of-recommendation .of-office').first()
    expect(early.map(o=>o.location_id)).toContain(await row.getAttribute('data-key'))
    await row.locator('.of-name').click()
    await expect(dialog.locator('.of-fit')).toContainText('2027')
    await expect(dialog.locator('.of-fit .of-fit-item')).toHaveCount(1)
    await expect(dialog.locator('.of-fit .of-fit-item a')).toHaveAttribute('href',/^https:\/\//)
    await check('profile')
    await shot('profile')
    await close()
    await page.locator('.of-saved-button').click()
    await page.getByLabel('Search name').fill('Class of 2027')
    await button('Save search',dialog).click()
    await expect(dialog.getByText('Load these preferences')).toBeVisible()
    await close()
    await clear()
    await shown(offices.length)
    await page.reload({waitUntil:'domcontentloaded'})
    await page.locator('.of-saved-button').click()
    await dialog.getByText('Load these preferences').click()
    await shown(early.length)
    await clear()
    await quick(/Mentoring to investigate/)
    await shown(mentoring.length)
    await colors()
    await button('Require Dentist mentorship',dialog).click()
    await shown(branch.length)
    await clear()
    await quick(/Fee for service \+ network/)
    await shown(both.length)
    await clear()
    await quick(/Local brands with DSO support/)
    await shown(branded.length)
    await check('local brand')
    await clear()
    await button('More tools').click()
    await button('Quick searches',dialog).click()
    await expect(button('Quick searches',dialog)).toHaveAttribute('aria-pressed','true')
    await close()
    await page.goto(base+'/?sheet=quick',{waitUntil:'domcontentloaded'})
    await expect(button('Quick searches',dialog)).toHaveAttribute('aria-pressed','true',wait)
    await dialog.getByRole('button',{name:/New grads with mentoring/}).click()
    await shown(early.length)
    expect(errors).toEqual([])
    console.log(browser.browserType().name(),width,edition.edition.revision.slice(0,12),{
      offices:offices.length,fees:fees.length,both:both.length,supported:supported.length,
      branded:branded.length,mentoring:mentoring.length,branch:branch.length,early:early.length})
  } catch(e) {
    await shot('failed')
    console.error('FAIL',width,errors,(await page.locator('body').innerText()).slice(-550))
    throw e
  } finally {await page.close()}
}
;(async()=>{
  const browser=process.env.BROWSER==='webkit' ? await webkit.launch({headless:true}) :
    await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--enable-unsafe-swiftshader']})
  try {for(const width of sizes)await run(browser,width)}
  finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
