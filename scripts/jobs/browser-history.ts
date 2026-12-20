// Local-only end-to-end replay. All job publications and office identities are
// fictional. The browser receives synthetic responses via Playwright and never
// posts data to any backend. Use the existing public directory fixture for ZIPs.
import {readFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {chromium,webkit,expect,type Browser} from '@playwright/test'
import type {DirectorySnapshot,LiveOffice} from '../../src/lib/directory/live-directory'
import {officeBinding} from '../../src/lib/directory/daily-jobs'
import {apply,projection,publicId,type Book} from '../../src/lib/jobs/ledger'
import {directory,observation,iso,pub,seq} from '../../src/lib/jobs/test-support'
import type {JobsData} from '../../src/lib/jobs/public'
import {demand,type Status} from '../../src/lib/jobs/contract'

const base=process.argv[2] || 'http://127.0.0.1:3248'
const fixtures=process.env.OPPORTUNITY_FIXTURES || '../.work/next/fixtures/'
const capture=process.env.CAPTURE_DIR
const when=(day:number)=>Date.parse(iso(day))+7200_000
async function replay() {
  const sample=directory()
  const data=JSON.parse(readFileSync(join(fixtures,'nearby.json'),'utf8')) as DirectorySnapshot
  const clinics=sample.visible.map((p):LiveOffice=>({
    ...p,zip:'60540',city:'Naperville',latitude:41.77,longitude:-88.15,doing_business_as:null,
    provider_last_name:null,provider_npis:[],network_id:null,npi:'',proof:{grade:'direct',rule:'Fictional office',sources:{}},
  }))
  data.visible.unshift(...clinics)
  const binding=await officeBinding(clinics[0])
  let prior:Book|null=null
  const days:JobsData[]=[]
  const states:Status[]=['ad_visible','ad_visible','inaccessible','expired','ad_visible','confirmed_closed','confirmed_open']
  for(const [i,status] of states.entries()) {
    const day=i+1,checked=iso(day).slice(0,10)
    const v=observation(day,{status,binding})
    const ad=v.jobs[0]
    v.run.mode='snapshot'
    if(i===1) {
      const other=structuredClone(ad)
      const key='employer-job-aaaaaaaaaaaaaaaa'
      Object.assign(other,{id:publicId(key),requisition:'EX-5678',title:'lead',schedule:'part',days:['Sat'],
        firstSeen:checked,posted:checked,change:'posted',timing:'unspecified',clinical:undefined,compensation:undefined,newGrads:undefined})
      other.sources[0].key=key
      v.jobs.push(other)
    }
    if(i===2||i===3) {ad.lastVerified='2025-10-05';delete ad.compensation}
    if(i>=4) ad.lastListed='2025-10-08'
    if(i===4) ad.change='reposted'
    if(i>=5) ad.sources[0].type='employer_notice'
    if(i===6) ad.change='reopened'
    const book:Book=await apply(prior,pub(day,v),data,when(day))
    days.push(await projection(book,data,{attemptedAt:iso(day),problem:null,head:seq(day),failures:0},when(day)))
    prior=book
  }
  return {data,days}
}
async function run(browser:Browser,width:number,{data,days}:Awaited<ReturnType<typeof replay>>) {
  const context=await browser.newContext({viewport:{width,height:width===320?568:840},isMobile:width<720,hasTouch:width<720,reducedMotion:'reduce'})
  const page=await context.newPage(),errors:string[]=[]
  page.setDefaultTimeout(22000)
  const dash=page.locator('.jc-dashboard')
  const map=page.locator('.of-map')
  const office=page.getByRole('dialog',{name:'Office',exact:true})
  const saved=page.getByRole('dialog',{name:'Saved',exact:true})
  const close=async()=>page.locator('dialog[open]').last().locator('.dir-panel-header .dir-icon').last().click()
  const toolbar=page.locator('.of-saved-button')
  const screenshot=async(label:string)=>{
    expect(await page.evaluate(()=>[...document.querySelectorAll('body,main,.jc-dashboard,.jc-changes,.jc-card,.jc-job,.jc-profile,.dir-panel-body,.jc-saved-ad')]
      .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)),label).toEqual([])
    if(capture) {
      mkdirSync(capture,{recursive:true})
      await page.waitForTimeout(200)
      await page.screenshot({path:join(capture,label+'-'+width+'.png'),animations:'disabled'})
    }
  }
  let day=2,down=false,wrong=false,failed=false
  page.on('pageerror',e=>errors.push(e.name))
  page.on('request',r=>{if(r.method()!=='GET' && r.method()!=='HEAD') errors.push(r.method())})
  await page.route('**/api/directory-live*',route=>route.fulfill({json:wrong?
    {...data,visible:[{...data.visible[0],address:'123 Example Ave, Ste 302'},...data.visible.slice(1)]}:data}))
  await page.route('**/api/daily-roles/history*',route=>{
    if(down) return route.fulfill({status:503,json:{error:'Unavailable'}})
    const view=structuredClone(days[day-1])
    if(failed) Object.assign(view.receipt.health,{problem:'malformed',failures:1})
    return route.fulfill({json:{...view,pages:1,page:0}})
  })
  const visit=async(n:number,at=n,offset=0)=>{
    day=n
    await page.clock.setFixedTime(new Date(when(at)+offset))
    await page.goto(base+'/?hiring=1',{waitUntil:'domcontentloaded'})
    if(!down) await expect(dash.locator('.jc-list-head')).toBeVisible({timeout:40000})
  }
  try {
    await visit(2)
    const rows=dash.locator('.jc-card')
    const card=(requisition:string)=>rows.filter({hasText:requisition})
    await expect(rows).toHaveCount(2)
    await expect(map).toHaveAttribute('data-mapped-count','1')
    await expect(dash.locator('.jc-changes')).toContainText('New posting')
    await expect(dash.locator('.jc-changes')).toContainText('Terms changed')
    await expect(dash.locator('.jc-changes')).toContainText('$700/day')
    await expect(dash.locator('.jc-changes')).toContainText('$850/day')
    await screenshot('pay-change')
    for(const k of ['EX-1234','EX-5678']) await card(k).locator('.dir-bookmark').click()
    await card('EX-5678').locator('.jc-details').click()
    await expect(office.locator('.jc-job').first()).toContainText('EX-5678')
    await expect(office.locator('.jc-job').first()).not.toContainText('$850')
    await screenshot('two-jobs')
    await close()
    await expect(office).toBeHidden()
    await visit(2)
    await toolbar.click()
    await expect(saved.locator('.jc-saved-ad')).toHaveCount(2)
    await screenshot('saved-roles')
    await saved.locator('.jc-saved-ad').filter({hasText:'EX-5678'}).click()
    await expect(office.locator('.jc-job').first()).toContainText('EX-5678')
    await close()
    await expect(office).toBeHidden()
    await close()
    await expect(saved).toBeHidden()
    await card('EX-5678').locator('.dir-bookmark').click()
    await expect(card('EX-1234').locator('.dir-bookmark')).toHaveAttribute('aria-pressed','true')
    await card('EX-1234').locator('.jc-details').click()
    await office.locator('.jc-timeline > summary').click()
    await expect(office.locator('.jc-timeline')).toContainText('Mon, Tue, Wed, Thu')
    await expect(office.locator('.jc-timeline')).toContainText('Mon, Tue, Wed, Fri')
    await office.locator('.jc-timeline').scrollIntoViewIfNeeded()
    await screenshot('schedule-history')
    await visit(3)
    await expect(map).toHaveAttribute('data-mapped-count','0')
    await expect(dash.locator('.jc-changes')).toContainText('Source unavailable')
    await expect(dash.locator('.jc-changes')).toContainText('Absent from check')
    await expect(dash.locator('.jc-changes')).not.toContainText('Employer confirmed closed')
    await screenshot('issues')
    for(const [n,caption,pins] of [[4,'Ad expired',0],[5,'Ad reposted',1],[6,'Employer confirmed closed',0],[7,'Employer confirmed reopening',1]] as const) {
      await visit(n)
      await expect(dash.locator('.jc-changes')).toContainText(caption)
      await expect(map).toHaveAttribute('data-mapped-count',String(pins))
    }
    await dash.locator('.jc-range').getByText('7 days').click()
    await expect(dash.locator('.jc-tallies')).toContainText('Improved')
    await dash.locator('.jc-tallies').getByText('Improved').click()
    await expect(dash.locator('.jc-changes')).toContainText('$850/day')
    await dash.locator('.jc-event').first().click()
    await expect(office.locator('.jc-job').first()).toContainText('Employer confirmed open')
    await office.locator('.jc-terms > summary').first().click()
    await expect(office.locator('.jc-terms').first()).toContainText('2 including confirmed reopenings')
    await expect(office.locator('.jc-terms').first()).toContainText('1 recorded')
    await screenshot('reopened')
    await visit(7,8,-3*3600_000) // Before the following morning's research window.
    await dash.locator('.jc-range').getByText('Today').click()
    await expect(dash).toContainText('Today’s check hasn’t arrived')
    await expect(map).toHaveAttribute('data-mapped-count','1')
    await dash.getByText('See the last 7 days').click()
    await expect(dash.locator('.jc-changes')).toContainText('Employer confirmed reopening')
    failed=true
    await visit(7,9)
    await expect(dash).toContainText('Refresh overdue')
    await expect(dash).toContainText('Last known ad')
    await expect(map).toHaveAttribute('data-mapped-count','0')
    await screenshot('overdue')
    wrong=true
    failed=false
    await visit(7)
    await expect(rows).toHaveCount(0)
    await expect(dash).toContainText('office details have changed')
    await expect(dash.locator('.jc-changes')).not.toContainText('Example Dental')
    await expect(map).toHaveAttribute('data-mapped-count','0')
    await toolbar.click()
    await expect(saved).toContainText('Saved ad unavailable')
    down=true
    wrong=false
    await visit(7)
    await expect(dash).toContainText('Daily job checks unavailable',{timeout:35000})
    await expect(map).toHaveAttribute('data-mapped-count','0')
    down=false
    await dash.getByText('Retry',{exact:true}).click()
    await expect(map).toHaveAttribute('data-mapped-count','1')
    expect(errors).toEqual([])
    console.log('PASS synthetic history',width,'two roles, edits, status changes, rechecks, reopening, stale, suite correction and retry')
  } catch(e) {
    await screenshot('failure').catch(()=>{})
    throw e
  } finally {await context.close()}
}
async function main() {
  demand(/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(base),'unsafe')
  const state=await replay()
  const browser=process.env.BROWSER==='webkit'?await webkit.launch():
    await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--enable-unsafe-swiftshader']})
  try {
    for(const width of (process.env.WIDTHS||'390,1366').split(',').map(Number)) await run(browser,width,state)
  } finally {await browser.close()}
}
main().catch(e=>{console.error(String(e.message).slice(0,700));process.exitCode=1})
