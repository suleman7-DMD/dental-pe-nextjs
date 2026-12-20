// Public, live-data smoke test. Every action is in a fresh browser profile.
// For deterministic empty, pending, stale and changed runs see browser-history.ts.
const {chromium,webkit,expect}=require('@playwright/test')
const {mkdirSync}=require('node:fs')
const wait={timeout:45000}
const localKey='chi-opportunity-finder-v1'
async function check(browser,base,width,{setup}={}) {
  const height=width===320?568:width<801?844:900
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<=800,isMobile:width<=800,
    reducedMotion:width===320?'reduce':'no-preference',timezoneId:'America/Chicago'})
  if(setup) await setup(context)
  const page=await context.newPage(),issues=[]
  page.setDefaultTimeout(25000)
  const brief=page.locator('.jc-brief')
  const bookmark=brief.locator('.dir-bookmark')
  const modal=page.locator('dialog[open]').last()
  const close=()=>modal.locator('.dir-panel-header .dir-icon').last().click()
  const guide=page.locator('.of-map')
  const shot=async label=>{
    const broken=await page.evaluate(()=>[...document.querySelectorAll('html,body,main,.of-feed,.of-toolbar,.jc-brief,.jc-spot,.jc-banner,.jc-spot-footer,.dir-title,dialog[open],.dir-panel-body,.jc-changes,.jc-card,.jc-filters,.jc-quick')]
      .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className))
    expect(broken,label+' overflow').toEqual([])
    if(!process.env.CAPTURE_DIR) return
    mkdirSync(process.env.CAPTURE_DIR,{recursive:true})
    await page.waitForTimeout(420)
    await page.screenshot({path:process.env.CAPTURE_DIR+'/'+label+'-'+width+'.png',animations:'disabled'})
  }
  page.on('pageerror',e=>issues.push(e.name))
  page.on('request',r=>{
    const u=new URL(r.url())
    if(u.origin===base && u.pathname.startsWith('/api/') && r.method()!=='GET') issues.push('unexpected API write')
    // No review state belongs in requests, including tile requests.
    if([r.url(),r.postData()||''].some(s=>/chi-opportunity-finder|chi-saved-job|job-[0-9a-f]{24}/.test(s))) issues.push('local data')
  })
  try {
    const start=Date.now()
    await page.goto(base+'/?explore=0',{waitUntil:'domcontentloaded',timeout:60000})
    await expect(bookmark).toBeEnabled(wait)
    await expect(bookmark).toBeInViewport({ratio:1})
    await expect(brief.locator('.jc-progress')).toHaveText('0 of 3 explored')
    const name=await brief.locator('.jc-spot-name').innerText()
    expect(name).toBeTruthy()
    await bookmark.click()
    await expect(bookmark).toHaveAttribute('aria-pressed','true')
    const save=Date.now()-start
    expect(save).toBeLessThan(60000)
    console.log(width,'first-screen save',save+'ms, one tap')
    await expect(brief.locator('.jc-progress')).toHaveText('1 of 3 explored')
    const selection=await page.evaluate(()=>JSON.parse(localStorage.getItem('chi-saved-job-ids-v1')))
    const [entry]=Object.values(selection)
    expect(entry.ids.length).toBe(1)
    const job=entry.ids[0]
    await shot('pick-saved')
    await page.reload({waitUntil:'domcontentloaded'})
    await expect(bookmark).toHaveAttribute('aria-pressed','true',wait)
    await expect(brief.locator('.jc-progress')).toHaveText('1 of 3 explored')
    await expect(brief.locator('.jc-spot-name')).toContainText(name)
    const mapPick=guide.locator('[data-pick=true] button')
    if(browser.browserType().name()==='chromium'){
      await expect(guide).toHaveAttribute('data-loaded','true',wait)
      await expect(mapPick).toBeVisible(wait)
      await expect(mapPick).toHaveAccessibleName('Featured ad at '+name)
      await shot('map-pick')
      await mapPick.click()
      await expect(modal.locator('.jc-job').first()).toHaveAttribute('data-key',job)
      await close()
      await expect(modal).toBeHidden()
    }
    const next=brief.getByRole('button',{name:'Next pick'})
    await next.click()
    const second=await brief.locator('.jc-spot-name').innerText()
    expect(second).not.toBe(name)
    await expect(brief.locator('.jc-progress')).toHaveText('1 of 3 explored')
    await shot('second')
    await brief.locator('.jc-view').click()
    await expect(modal.locator('.jc-profile')).toBeVisible()
    await expect(modal).toContainText(second)
    await close()
    await expect(modal).toBeHidden()
    await expect(brief.locator('.jc-progress')).toHaveText('2 of 3 explored')
    await next.focus()
    await page.keyboard.press('ArrowRight')
    await expect(brief.locator('.jc-spot-name')).not.toContainText(second)
    await brief.locator('.jc-spot-name').click()
    await close()
    await expect(modal).toBeHidden()
    await expect(brief.locator('.jc-progress')).toHaveText('All explored')
    await shot('complete')
    await brief.locator('.jc-help').click()
    await expect(brief.locator('.jc-explain')).toContainText('midnight in Chicago')
    await brief.locator('.jc-help').click()
    await page.locator('.of-saved-button').click()
    await expect(modal.locator('.jc-saved-ad')).toHaveAttribute('data-key',job)
    await shot('return')
    await close()
    await expect(modal).toBeHidden()
    // A previous-day progress value must never remove a saved ad.
    await page.evaluate(key=>{
      const personal=JSON.parse(localStorage.getItem(key))
      personal.review.day='2024-01-01'
      localStorage.setItem(key,JSON.stringify(personal))
    },localKey)
    await page.reload({waitUntil:'domcontentloaded'})
    await expect(brief.locator('.jc-progress')).toHaveText('0 of 3 explored',wait)
    await expect(bookmark).toHaveAttribute('aria-pressed','true')
    await brief.getByRole('button',{name:'Daily Job Checks',exact:true}).click()
    await expect(page.locator('.jc-quick')).toBeVisible()
    await shot('board')
    const quick=page.locator('.jc-quick .jc-chip').first()
    const expected=Number(await quick.locator('span').innerText())
    await quick.click()
    await expect.poll(async()=>parseInt(await page.locator('.jc-list-head h2').innerText())).toBe(expected)
    await page.locator('.jc-control').click()
    await expect(modal.locator('.jc-filters')).toBeVisible()
    await shot('counts')
    await page.goto(base+'/directory?tab=saved',{waitUntil:'domcontentloaded'})
    await expect(page.locator('.dir-daily')).toBeVisible(wait)
    await expect(page.locator('.dir-office').first()).toBeVisible(wait)
    await expect(page.locator('.dir-office').first()).toContainText(name)
    await shot('directory')
    await page.locator('.dir-daily').click()
    await expect(page.locator('.jc-quick')).toBeVisible(wait)
    expect(issues).toEqual([])
    console.log('PASS',width,'picks, map, return, progress, reset, counts and directory')
  } catch(e) {
    await shot('failure').catch(()=>{})
    throw e
  } finally {await context.close()}
}
async function main() {
  const base=(process.argv[2]||'http://127.0.0.1:3248').replace(/\/$/,'')
  const browser=process.env.BROWSER==='webkit'?await webkit.launch({headless:true}):
    await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--enable-unsafe-swiftshader']})
  try {
    for(const width of (process.env.WIDTHS||'390,1366,320').split(',').map(Number))
      await check(browser,base,width)
  } finally {await browser.close()}
}
module.exports={check}
if(require.main===module) main().catch(e=>{console.error(e.message.slice(0,700));process.exitCode=1})
