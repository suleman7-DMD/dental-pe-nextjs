// Read-only browser smoke tests. Test saves live only in a fresh context.
const {chromium,webkit,expect}=require('@playwright/test')
const fs=require('node:fs')
const capture=process.env.CAPTURE_DIR
const fixtures=process.argv.includes('--fixtures')
const local=base=>/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)
const max=45000
async function check(browser,base,width,{setup}={}) {
  const phone=width<=800,height=width<=330?568:phone?844:900
  if(fixtures && !local(base))throw Error('Fixtures require localhost')
  const ctx=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'})
  if(setup)await setup(ctx)
  const page=await ctx.newPage()
  page.setDefaultTimeout(15000)
  const errors=[],commutes=[]
  page.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,90)))
  page.on('request',r=>{
    const url=new URL(r.url())
    if(url.pathname==='/api/commute')commutes.push([r.method(),url.search])
    if(/[?&](homeLon|homeLat|workLon|workLat)=/i.test(url.search))errors.push('Pin in URL')
  })
  if(fixtures) {
    await page.route('**/api/directory-live*',r=>r.fulfill({status:200,contentType:'application/json',
      body:fs.readFileSync((process.env.OPPORTUNITY_FIXTURES||'../.work/next/fixtures/')+(r.request().url().includes('nearby=1')?'nearby':'core')+'.json')}))
    await page.route('**/api/daily-roles/history*',r=>r.fulfill({status:503,json:{error:'Unavailable'}}))
    await page.route('https://tiles.openfreemap.org/**',r=>r.abort())
  }
  const button=(name,root=page)=>root.getByRole('button',{name,exact:true})
  const xp=page.locator('.xp')
  const lens=async name=>{
    const view=button(name,page.locator('.xp-lenses'))
    if(phone && !await view.isVisible())await button('More views').click()
    await view.click()
  }
  const key=button('Map key and layers')
  const guide=button('Area guide')
  const chart=page.locator('.xp-chart')
  const show=async el=>{if(await el.getAttribute('aria-expanded')==='false')await el.click()}
  const shot=async name=>{
    if(!capture)return
    fs.mkdirSync(capture,{recursive:true})
    await page.waitForTimeout(220)
    await page.screenshot({path:capture+'/'+name+'-'+width+'.png',animations:'disabled'})
  }
  const checkWidth=async name=>{
    const tooWide=await page.evaluate(()=>[...document.querySelectorAll('html,body,.of-header,.of-toolbar,main,.xp-guide,.xp-guide-body,.xp-summary,.xp-key,.xp-key-body,.xp-lenses,.xp-stats,.xp-stops,.xp-depart,.xp-head')]
      .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className))
    expect(tooWide,'horizontal overflow at '+width+' on '+name).toEqual([])
  }
  const assertPins=async()=>{
    for(const end of ['home','work']) {
      const visible=await page.locator('.xp-'+end).evaluate(el=>{
        const b=el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))
      })
      expect(visible,end+' is visible and draggable at '+width).toBeTruthy()
    }
  }
  // A scaled canvas path used to lose corners in WebKit. A highlighted
  // ZIP should meet its strong outline before the transparent exterior.
  // Allow for antialiasing, narrow slivers, and the dashed four-mile ring.
  const checkOutline=async()=>{
    await expect.poll(async()=>page.locator('.xp-highlight').evaluate(canvas=>{
      const {width:w,height:h}=canvas
      const p=canvas.getContext('2d').getImageData(0,0,w,h).data
      let outline=0,cut=0
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++) {
        const i=(w*y+x)*4+3
        if(p[i]<24||p[i]>26)continue // Interior tint is 0x19.
        const neighbors=[p[i-4],p[i+4],p[i-w*4],p[i+w*4]]
        if(neighbors.some(a=>a<15))cut++
        if(neighbors.some(a=>a>=50))outline++
      }
      return outline>20 && outline>3*cut
    }),{timeout:max,message:'The outline follows the selected ZIP fill'}).toBe(true)
  }
  try {
    await page.goto(base+'/',{waitUntil:'domcontentloaded'})
    if(local(base))await page.addStyleTag({content:'nextjs-portal{display:none!important}'})
    await button('Explore').waitFor({timeout:max})
    // Opening the ordinary production URL must be enough to reach the map.
    await expect(chart).toHaveAttribute('data-offices',/^[1-9]\d+$/,{timeout:max})
    await expect(chart).toHaveAttribute('data-areas',/^[1-9]\d+$/,{timeout:max})
    await expect(page.locator('.of-feed')).toHaveCount(0)
    await expect(button('Explore')).toHaveAttribute('aria-pressed','true')
    await expect(button('Overview')).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('.xp-brief')).toContainText('residents across')
    await expect.poll(async()=>Number(await chart.getAttribute('data-visible'))).toBe(Number(await chart.getAttribute('data-offices')))
    await checkWidth('initial')
    await page.waitForTimeout(fixtures?350:2300)
    await shot('overview')
    if(!phone) {
      const box=await chart.boundingBox()
      const zips=new Set()
      for(const frac of [.4,.46,.5,.55,.6]) {
        await page.mouse.move(box.width*frac,box.y+box.height*.43)
        await page.waitForTimeout(220)
        const zip=await page.locator('.xp-area').first().evaluateAll(nodes=>nodes[0]?.dataset.zip)
        if(zip)zips.add(zip)
      }
      expect(zips.size,'hover visits several areas').toBeGreaterThan(1)
      await button('Pin area').click()
      await expect(button('Unpin')).toBeVisible()
      const hold=await page.locator('.xp-area').getAttribute('data-zip')
      await page.mouse.move(box.width*.46,box.y+box.height*.4)
      await page.waitForTimeout(220)
      await expect(page.locator('.xp-area')).toHaveAttribute('data-zip',hold)
      await button('Unpin').click()
      await button('Close area guide').click()
    }
    await page.getByLabel('Zoom to region').selectOption('Chicago')
    await expect(page.locator('.xp-view')).toContainText('in view')
    await button('All Chicagoland').click()
    await show(key)
    await expect(page.getByLabel('Area shading')).toHaveValue('flow')
    await page.getByLabel('Data bubbles').selectOption('population')
    await button('Close layers').click()
    await expect(page.locator('.xp-bubble-key')).toContainText('Residents')
    await shot('bubbles')
    await button('Filters').click()
    await button('Buy-in mentions',page.locator('.xp-filters')).click()
    await page.getByLabel('Filter by area').selectOption('suburbs')
    await expect(page.locator('.xp-panel-foot')).toContainText('Show')
    await button('Reset',page.locator('.xp-filters')).click()
    await button('List',page.locator('.xp-filters')).click()
    await expect(page.locator('.xp-results button')).toHaveCount(60)
    await page.getByLabel('Search these offices').fill('60108')
    await expect(page.locator('.xp-results button').first()).toContainText('60108')
    await button('Back to filters').click()
    await button('Close filters').click()
    await lens('Practices')
    await show(key)
    await page.locator('.xp-bin').filter({hasText:'Shared website'}).first().click()
    await button('Filters').click()
    const group=page.locator('.xp-filters .xp-checks button').filter({hasText:'Shared website'})
    await expect(group).toHaveAttribute('aria-pressed','true')
    await page.getByLabel('Filter by area').selectOption('city')
    await expect(group).toHaveAttribute('aria-pressed','true')
    await page.getByLabel('Filter by area').selectOption('all')
    await show(key)
    await button('Clear highlight').click()
    await lens('Market')
    await show(key)
    await expect(page.getByLabel('Area shading')).toHaveValue('balance')
    await page.getByLabel('Area shading').selectOption('supply')
    await page.getByLabel('Opacity').fill('45')
    await checkWidth('layers')
    await shot('market')
    await lens('Fees & plans')
    await show(key)
    await expect(page.getByLabel('Area shading')).toHaveValue('income')
    await lens('Compare traits')
    await page.getByLabel('First trait').selectOption('roster4')
    await page.getByLabel('Second trait').selectOption('jobs')
    await expect(page.locator('.xp-bin').first()).toContainText('Both documented')
    await checkWidth('traits')
    await shot('traits')
    await button('Try another pair').click()
    await lens('Teams')
    await lens('Hiring')
    await show(key)
    await expect(page.getByLabel('Area shading')).toHaveValue('heat')
    if(fixtures)await expect(page.locator('.xp-key')).toContainText('unavailable')
    await checkWidth('hiring')
    await shot('hiring')
    await lens('Ownership')
    await expect(xp).toHaveAttribute('data-lens','ownership')
    await lens('Overview')
    await guide.click()
    await expect(page.locator('.xp-area')).toHaveAttribute('data-pinned','true')
    const pinnedZip=await page.locator('.xp-area').getAttribute('data-zip')
    await expect.poll(()=>new URL(page.url()).searchParams.get('guide')).toBe(pinnedZip)
    await page.reload({waitUntil:'domcontentloaded'})
    if(local(base))await page.addStyleTag({content:'nextjs-portal{display:none!important}'})
    await expect(page.locator('.xp-area')).toHaveAttribute('data-zip',pinnedZip,{timeout:max})
    await checkOutline()
    await button('People',xp).click()
    await button('Under 18',xp).click()
    await expect(button('Under 18',xp)).toHaveAttribute('aria-pressed','true')
    await button('4 miles',xp).click()
    await expect(page.locator('.xp-area')).toContainText('Offices · 4 mi')
    await button('Market',page.locator('.xp-tabs')).click()
    await shot('area')
    await button('Compare',xp).click()
    await expect(page.locator('.xp-vs')).toContainText('Choose a second area')
    await expect(page.locator('.xp-pair-list button').first()).toBeVisible()
    await expect(page.locator('.xp-pair-table')).toHaveCount(0)
    const other=page.getByLabel('Compare against')
    const currentZip=await other.inputValue()
    const nextZip=currentZip==='60540'?'60108':'60540'
    await other.selectOption(nextZip)
    await expect(page.locator('.xp-vs')).toContainText(nextZip)
    await expect(page.locator('.xp-data-table')).toContainText(currentZip)
    await expect(page.locator('.xp-area')).toHaveAttribute('data-zip',nextZip)
    await expect.poll(()=>new URL(page.url()).searchParams.get('guide')).toBe(currentZip)
    await expect(page.locator('.xp-data-table')).toContainText('Buy-in mentions')
    await checkWidth('areas')
    await shot('guide')
    await button('End comparison',xp).click()
    await xp.getByRole('button',{name:/^See [\d,]+ offices?$/}).click()
    const list=xp.locator('.xp-results button')
    if(await list.count())await list.first().click()
    const save=button('Save',xp)
    await save.click()
    await expect(button('Saved',xp)).toBeVisible()
    await button('Zoom to dot',xp).click()
    await expect.poll(async()=>Number(await chart.getAttribute('data-zoom'))).toBeGreaterThan(13)
    const originalZoom=await chart.getAttribute('data-zoom')
    const originalOffice=await xp.locator('.xp-offices h2').innerText()
    await checkWidth('office')
    await shot('office')
    await button('Office profile',xp).click()
    const detail=page.getByRole('dialog',{name:'Office',exact:true})
    await expect(detail).toBeVisible()
    await detail.locator('.dir-panel-header .dir-icon').last().click()
    await expect(detail).toBeHidden()
    await button('Drive here',xp).click()
    await expect(page.locator('.xp-totals')).toBeVisible({timeout:max})
    await assertPins()
    const day=page.locator('.xp-totals strong').first(),week=page.locator('.xp-totals strong').nth(1)
    const daily=await day.innerText(),weekly=await week.innerText()
    await page.getByLabel('Days per week').selectOption('5')
    await expect(week).not.toHaveText(weekly)
    await expect(day).toHaveText(daily)
    const arrival=page.locator('.xp-depart small').first()
    const before=await arrival.innerText()
    await page.getByLabel('Leave home',{exact:true}).fill('08:10')
    await expect(arrival).not.toHaveText(before)
    await expect(day).toHaveText(daily)
    await checkWidth('drive')
    await shot('drive')
    const pin=await page.locator('.xp-home').boundingBox()
    const x=pin.x+pin.width/2,y=pin.y+pin.height/2
    const result=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/commute',{timeout:max})
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+(x>width*.5?-14:14),y+8,{steps:4})
    await page.mouse.up()
    await result
    await expect(page.locator('.xp-totals,.xp-error')).toBeVisible({timeout:max})
    await button('Drive planner').click()
    await expect(button('Drive planner')).toHaveAttribute('aria-expanded','false')
    await button('Exit drive planner').click()
    await expect(xp.locator('.xp-offices h2')).toHaveText(originalOffice)
    await expect(chart).toHaveAttribute('data-zoom',originalZoom)
    await button('Drive here',xp).click()
    await button('Show whole region').click()
    await lens('Overview')
    await button('Night map').click()
    await expect(xp).toHaveAttribute('data-day','false')
    await button('Day map').click()
    await expect(xp).toHaveAttribute('data-day','true')
    await lens('Practices')
    await button('Zoom in').click()
    await button('Zoom out').click()
    await button('Search practices and areas').click()
    const search=page.getByRole('searchbox')
    await search.fill('60540')
    await search.press('Enter')
    await expect(page.locator('.xp-guide')).toContainText('60540')
    await shot('search')
    await button('Scout ownership').click()
    await expect(page.locator('.of-feed')).toBeVisible()
    await expect(button('Scout ownership')).toHaveAttribute('aria-pressed','true')
    await button('Explore').click()
    await expect(xp).toBeVisible()
    await button('Find a job').click()
    await expect(button('Find a job')).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('.of-feed')).toBeVisible()
    expect(commutes.length).toBeGreaterThanOrEqual(2)
    expect(commutes.every(([method,query])=>method==='POST' && !query)).toBeTruthy()
    expect(errors).toEqual([])
    console.log('PASS Explore',width,fixtures?'fixtures / fallback':'live directory','views, traits, comparison, saved profile, two-way drive, pin drag, search and return')
  } catch(e) {
    await shot('failure').catch(()=>{})
    console.error('Explore failed at',width,'errors',errors.slice(0,2))
    throw e
  } finally {await ctx.close()}
}
module.exports={check}
if(require.main===module)void (async()=>{
  const web=process.env.BROWSER==='webkit'
  const b=await (web?webkit:chromium).launch(web?{}:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-unsafe-swiftshader']})
  try {
    const base=(process.argv[2]||'http://127.0.0.1:3000').replace(/\/$/,'')
    for(const size of (process.env.WIDTHS||'1366,390,320').split(','))await check(b,base,Number(size))
  } finally {await b.close()}
})().catch(e=>{console.error(e.message.slice(0,650),e.stack?.split('\n').filter(s=>s.includes('check-explore')).join('').slice(0,170));process.exitCode=1})
