// The data and failure cases below are only for a local server. No directory
// requests or mutations escape this browser, even when simulating a bad refresh.
const {chromium,expect}=require('@playwright/test')
const {readFileSync,mkdirSync}=require('node:fs')
const base=(process.argv[2]||'http://localhost:3000').replace(/\/$/,'')
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw Error('Run this fixture suite on localhost')
const path=process.env.OPPORTUNITY_FIXTURES || '../.work/next/fixtures/'
const edition=JSON.parse(readFileSync(path+'nearby.json','utf8'))
const core=JSON.parse(readFileSync(path+'core.json','utf8'))
const captures=process.env.CAPTURE_DIR
if(captures) mkdirSync(captures,{recursive:true})
const wait={timeout:20000}

async function view(browser,width=390,{noGL=false,blocked=false,error=false}={}) {
  const page=await browser.newPage({viewport:{width,height:width===320?568:width>800?900:844},hasTouch:width<=800,isMobile:width<=800,reducedMotion:'reduce'})
  page.setDefaultTimeout(15000)
  const failures=[]
  page.on('pageerror',e=>failures.push(e.message))
  const status={error}
  await page.addInitScript(({noGL,blocked})=>{
    if(noGL) {
      const get=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind.includes('webgl')?null:get.call(this,kind,...args)}
    }
    if(blocked) Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Storage blocked','SecurityError')}})
  },{noGL,blocked})
  await page.route('**/api/**',route=>{
    const req=route.request()
    const url=new URL(req.url())
    if(url.pathname==='/api/directory-live' && req.method()==='GET') {
      if(status.error) return route.fulfill({status:503,body:'Unavailable'})
      const expanded=url.searchParams.has('nearby')
      const etag=expanded?'"edge-nearby"':'"edge-core"'
      if(req.headers()['if-none-match']===etag) return route.fulfill({status:304,headers:{etag}})
      return route.fulfill({json:expanded ? edition:core,headers:{etag}})
    }
    if(url.pathname==='/api/commute-screen') return route.fulfill({status:503,json:{error:'Road model unavailable'}})
    if(url.pathname==='/api/daily-roles/history' && req.method()==='GET' && !url.search)
      return route.fulfill({status:503,json:{error:'Ad feed unavailable'}})
    failures.push('Unexpected endpoint '+url.pathname)
    return route.abort()
  })
  const dialog=page.locator('dialog[open]').last()
  const button=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
  const open=async(name,root)=>button(name,root).click()
  const esc=async()=>{await page.keyboard.press('Escape');await page.locator('dialog[open]').first().waitFor({state:'detached'})}
  const apply=async()=>{await dialog.locator('.of-apply .of-primary').click();await dialog.waitFor({state:'hidden'})}
  const screenshot=async(name)=>{
    if(captures) await page.screenshot({path:captures+'/edge-'+name+'-'+width+'.png',animations:'disabled'})
  }
  const finish=async()=>{expect(failures).toEqual([]);await page.close()}
  const ready=async()=>page.waitForSelector('.of-recommendation',wait)
  await page.goto(base+'/?explore=0',{waitUntil:'domcontentloaded'})
  return {page,open,button,dialog,esc,apply,screenshot,finish,ready,status}
}

async function recovery(browser) {
  const {page,open,button,dialog,esc,status,apply,screenshot,finish,ready}=await view(browser,390,{noGL:true,blocked:true,error:true})
  await expect(page.getByText('Directory unavailable')).toBeVisible(wait)
  status.error=false
  await open('Retry')
  await ready()
  await expect(page.getByText(/Browser storage unavailable/)).toBeVisible()
  const save=page.locator('.of-recommendation .of-save').first()
  await save.tap()
  await expect(save).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.of-regional')).toBeVisible()
  await expect(page.locator('.of-reduced')).toBeVisible(wait)
  await screenshot('offline-map')
  await open('Practice type')
  await open('FQHC',dialog)
  await open('Must have',dialog)
  await expect(dialog.locator('.of-primary')).toContainText('See why none match')
  await apply()
  await expect(page.locator('.of-empty')).toContainText('No offices meet this search')
  const suggestion=page.locator('.of-suggest').first()
  await expect(suggestion).toContainText('Include leads for FQHC')
  await screenshot('no-match')
  await suggestion.click()
  await ready()
  await expect(page.locator('.of-summary')).toContainText('0 fully documented')
  await expect(page.locator('.of-office').first()).toContainText('Lead')
  await open('Clear all')
  await open('Home & commute')
  await page.getByLabel('Home city or ZIP').fill('60540')
  await dialog.locator('.of-suggestions button').first().click()
  await expect(dialog.locator('.of-apply .of-primary')).toBeDisabled()
  await expect(dialog).toContainText('Drive unavailable')
  await open('Remove home 60540',dialog)
  await apply()
  await ready()
  await open('More tools')
  await open('About the directory & sources')
  status.error=true
  await open('Check for updates',dialog)
  await expect(page.locator('.dir-alert')).toContainText('Refresh unavailable',wait)
  status.error=false
  await esc()
  await button('Retry').click()
  await expect(page.locator('.dir-alert')).not.toContainText('Refresh unavailable')
  await expect(save).toHaveAttribute('aria-pressed','true')
  await finish()
  console.log('PASS: failed load and refresh recovery, blocked storage, WebGL fallback, empty search, failed drives')
}

async function research(browser) {
  const {page,open,dialog,esc,apply,screenshot,finish,ready}=await view(browser)
  await ready()
  await open('Area preferences')
  await open('More rural',dialog)
  await apply()
  await ready()
  await expect(page.locator('.of-recommendation').first()).toContainText('outside urban areas')
  await open('Scout ownership')
  await expect(page.locator('.of-empty')).toContainText('Check coverage')
  await expect(page.locator('.of-empty .of-result-line')).toHaveCount(3)
  await screenshot('rural')
  await page.locator('.of-empty .of-result-line').first().click()
  await expect(page.locator('.of-evidence')).toBeVisible()
  await open('All recommendations')
  await open('Clear all')
  await ready()
  await page.locator('.of-area-title').first().click()
  await expect(page.locator('.of-radius')).toBeVisible()
  await page.locator('.of-evidence summary').click()
  await expect(page.locator('.of-evidence')).toContainText('Within 4 miles')
  await expect(page.locator('.of-map')).toHaveAttribute('data-loaded','true',wait)
  await page.waitForTimeout(400)
  await screenshot('circle')
  await open('All recommendations')
  await ready()
  await open('Find a job')
  await open('Area preferences')
  const atLeast=dialog.getByLabel('At least')
  await atLeast.selectOption('125000')
  await dialog.getByLabel('At most').selectOption('100000')
  await expect(dialog.locator('.of-primary')).toBeDisabled()
  await dialog.getByLabel('At most').selectOption('0')
  await open('Chicago only',dialog)
  await apply()
  await expect(page.locator('.of-recommendation').first()).toContainText('median household income')
  await open('Clear all')
  await open('Area preferences')
  await dialog.getByLabel('Include nearby ZIPs').check()
  await apply()
  await expect(page.locator('.of-footnote')).toContainText(edition.visible.length.toLocaleString('en-US'))
  await open('Clear all')
  await open('Insurance & fees')
  await open('Find a specific plan',dialog)
  await dialog.getByRole('searchbox').fill('BCBS')
  await open('BCBS Illinois dental',dialog)
  await expect(dialog.locator('.of-rule input')).toBeChecked()
  const listed=core.visible.filter(o=>o.profile?.listings?.some(n=>core.plans[n.ref].product==='bcbsil')).length
  await expect(dialog.locator('.of-primary')).toContainText(listed.toLocaleString('en-US'))
  await screenshot('plan')
  await apply()
  await expect(page.locator('.of-summary')).toContainText('0 fully documented')
  await expect(page.locator('.of-office').first()).toContainText('listing')
  await open('Office details')
  await expect(dialog).toContainText('Lead only')
  await esc()
  await open('Clear all')
  await open('Change map colors')
  await dialog.getByLabel('Find map color option').fill('BCBS Illinois dental')
  await dialog.locator('.of-result-line').first().click()
  await expect(page.locator('.of-preview')).toContainText('BCBS Illinois dental')
  await expect(page.locator('.of-office').first()).toContainText('listing')
  await expect(page.locator('.of-chips')).toHaveCount(0)
  await screenshot('preview')
  await open('Prefer these leads')
  await expect(page.locator('.of-chips')).toContainText('BCBS Illinois dental + leads')
  await page.reload({waitUntil:'domcontentloaded'})
  await ready()
  await expect(page.locator('.of-chips')).toContainText('BCBS Illinois dental + leads')
  await open('Clear all')
  await expect(page.locator('.of-map')).toHaveAttribute('data-loaded','true',wait)
  const pin=core.visible.find(o=>o.location_id==='iema-9085911')
  const colocated=core.visible.filter(o=>o.latitude===pin.latitude&&o.longitude===pin.longitude)
  await open('Search practices and areas')
  await dialog.getByRole('searchbox').fill(pin.practice_name)
  await dialog.getByText(pin.practice_name,{exact:true}).first().click()
  await open('Show on map',dialog)
  await page.waitForTimeout(900)
  const canvas=page.locator('.maplibregl-canvas')
  const bounds=await canvas.boundingBox()
  await canvas.tap({position:{x:bounds.width/2,y:bounds.height/2}})
  await expect(dialog).toContainText(colocated.length+' offices at this pin')
  await expect(dialog).toContainText('Check the suite')
  await screenshot('shared')
  await finish()
  console.log('PASS: rural coverage, regional context, income and scope, '+listed+' plan leads, '+colocated.length+' offices at one pin')
}

async function access(browser) {
  const {page,open,esc,button,finish,ready,dialog}=await view(browser,1440)
  await ready()
  await expect(page.locator('.of-map')).toHaveAttribute('data-loaded','true',wait)
  await page.addScriptTag({path:require.resolve('axe-core')})
  const audit=async label=>{
    await page.waitForTimeout(220)
    const issues=await page.evaluate(async()=>{
      const run=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
      return run.violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>n.target)])
    })
    expect(issues,label).toEqual([])
  }
  await audit('first screen')
  const first=page.locator('.of-recommendation .of-save').first()
  await first.focus()
  await page.keyboard.press('Enter')
  await expect(first).toHaveAttribute('aria-pressed','true')
  await open('Dismiss')
  const search=button('Search practices and areas')
  await search.focus()
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('searchbox')).toBeFocused()
  await dialog.getByRole('searchbox').fill('60540')
  await page.keyboard.press('Enter')
  await expect(page.locator('.of-feed h1')).toContainText('Naperville')
  await page.keyboard.press('Escape')
  await ready()
  const widths=[1440,1280,1180,1120,1100,1091,1089,1030,995,960,951,941,920,900,860,820,810,801,800,768,680,600,540,480,430,410,390,375,360,359,340,320]
  for(const width of widths) {
    await page.setViewportSize({width,height:width<359?568:810})
    await expect(page.locator('.of-tag button:visible')).toHaveCount(3)
    const issues=await page.evaluate(()=>[...document.querySelectorAll('html,body,.directory-app,.of-header,.of-goal,.of-toolbar,.of-layout,.of-tuning,.of-feed,.of-legend,.of-recommendation,.of-office,.of-office-head,.of-swatches')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth]))
    expect(issues,'width '+width).toEqual([])
  }
  await audit('phone')
  for(const n of ['Practice type','Insurance & fees','Home & commute','Area preferences','Why these?','Office details']){
    await open(n)
    await dialog.waitFor()
    await audit(n)
    await esc()
  }
  await open('Scout ownership')
  await audit('scout')
  await finish()
  console.log('PASS: keyboard selection and navigation, '+widths.length+' responsive sizes, automated accessibility checks')
}

;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--enable-unsafe-swiftshader']})
  try{
    for(const run of [recovery,research,access]) if(!process.env.ONLY || process.env.ONLY===run.name) await run(browser)
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
