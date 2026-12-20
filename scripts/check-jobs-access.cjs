// Check the job search in an empty browser, independently of the old finder.
// No submissions. Axe is injected only into a local page.
const {chromium,expect}=require('@playwright/test')
const base=process.argv[2]||'http://127.0.0.1:3248'
if(!/^http:\/\/(?:localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw Error('Use a local server')
const options={runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}
const widths=[1440,1280,1180,1120,1100,1091,1089,1030,995,960,951,941,920,900,860,820,810,801,800,768,680,600,540,480,430,410,390,375,360,359,340,320]
async function run(browser) {
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const findings=[],errors=[]
  const dash=page.locator('.jc-dashboard')
  const dialog=page.locator('dialog[open]').last()
  page.on('pageerror',e=>errors.push(e.name))
  await page.goto(base+'/?hiring=1',{waitUntil:'domcontentloaded'})
  await expect(dash.locator('.jc-card').first()).toBeVisible({timeout:45000})
  await page.addScriptTag({path:require.resolve('axe-core')})
  const audit=async location=>{
    await page.waitForTimeout(250)
    const issues=await page.evaluate(async options=>(await window.axe.run(document,options)).violations.map(v=>
      [v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary.slice(0,280)])]),options)
    if(issues.length) findings.push({location,issues})
    console.log('Audit',location,issues.length)
  }
  const close=async()=>{
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
  }
  const keys=async item=>{
    await item.focus()
    await page.keyboard.press('Enter')
  }
  await audit('desktop')
  const save=dash.locator('.jc-card .dir-bookmark').first()
  await keys(save)
  await expect(save).toHaveAttribute('aria-pressed','true')
  await keys(dash.locator('.jc-control'))
  await expect(dialog).toBeVisible()
  await audit('filters')
  await close()
  for(const width of widths) {
    await page.setViewportSize({width,height:width<=340?568:840})
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('html,body,main,.of-layout,.of-toolbar,.of-map,.of-legend,.of-header,.jc-dashboard,.jc-receipt,.jc-quick,.jc-card,.jc-changes,.jc-line,.jc-list-head,.jc-locations,.jc-event,.jc-applied')]
      .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth]))
    if(overflow.length) findings.push({width,overflow})
  }
  await audit('small phone')
  await keys(dash.locator('.jc-receipt > summary'))
  await audit('receipt')
  await keys(dash.locator('.jc-receipt > summary'))
  await keys(dash.locator('.jc-control'))
  await keys(dialog.locator('.jc-ranking > summary'))
  await audit('phone priorities')
  await close()
  await keys(dash.locator('.jc-card-title').first())
  await expect(dialog.locator('.jc-job').first()).toBeVisible()
  await keys(dialog.locator('.jc-terms > summary').first())
  await keys(dialog.locator('.jc-timeline > summary'))
  await audit('phone office')
  await close()
  await keys(page.locator('.of-saved-button'))
  await expect(dialog.locator('.jc-saved-ad').first()).toBeVisible()
  await audit('phone saved')
  await close()
  await keys(dash.locator('.jc-pin').first())
  await expect(page.locator('.jc-map-lead')).toBeVisible()
  await audit('phone map')
  await keys(page.locator('.jc-map-office'))
  await expect(dialog.locator('.jc-job').first()).toBeVisible()
  await close()
  await page.goto(base+'/?explore=0',{waitUntil:'domcontentloaded'})
  await expect(page.locator('.jc-brief')).toBeVisible({timeout:45000})
  await page.addScriptTag({path:require.resolve('axe-core')})
  await audit('small phone picks')
  await keys(page.locator('.jc-help'))
  await audit('how picks work')
  await keys(page.locator('.jc-help'))
  for(const width of widths) {
    await page.setViewportSize({width,height:width<=340?568:840})
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('html,body,main,.of-layout,.of-toolbar,.of-feed,.of-header,.of-feed-heading,.jc-brief,.jc-spot,.jc-spot-top,.jc-spot-footer,.of-recommendation')]
      .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth]))
    if(overflow.length) findings.push({home:width,overflow})
  }
  await page.setViewportSize({width:1366,height:910})
  await audit('desktop picks')
  expect(errors).toEqual([])
  if(findings.length) {
    console.error(JSON.stringify(findings).slice(0,4800))
    throw Error('Check accessibility findings')
  }
  console.log('PASS keyboard navigation, '+widths.length+' widths and automated dashboard accessibility checks.')
}
;(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--enable-unsafe-swiftshader']})
 try{await run(b)}finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,560));process.exitCode=1})
