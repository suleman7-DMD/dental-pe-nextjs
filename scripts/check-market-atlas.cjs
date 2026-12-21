// Fresh browser storage only. Optional audits, simulated reviews and failed
// feeds are restricted to localhost. The app's data sources stay read-only.
const {chromium,webkit,expect}=require('@playwright/test')
const {mkdirSync}=require('node:fs')
const base=(process.argv[2]||'http://127.0.0.1:3248').replace(/\/$/,'')
const local=/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)
const audit=process.argv.includes('--audit')
const simulate=process.argv.includes('--previous-review')
const recovery=process.argv.includes('--recovery')
const captures=process.env.CAPTURE_DIR
if((audit||simulate||recovery)&&!local)throw Error('These flags require a local server.')
const timeout=45000

// CDP emits the native sequence, including the synthetic mouse click that
// can hit a sheet which appeared between touchstart and touchend.
async function checkMapTouches(p) {
  const input=await p.context().newCDPSession(p)
  const touch=(type,...points)=>input.send('Input.dispatchTouchEvent',{type:'touch'+type,
    touchPoints:points.map(([x,y],i)=>({x,y,id:i+1}))})
  const site=p.locator('.xp-site'),stats=site.locator('.xp-stats'),map=p.locator('.xp-chart')
  // On a 320 × 568 phone this map location becomes the collapse button.
  await touch('Start',[173,278])
  try {await expect(stats).toBeVisible()} finally {await touch('End')}
  await p.waitForTimeout(300)
  await expect(stats).toBeVisible()
  const box=await p.locator('.xp-probe').last().boundingBox()
  const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2)
  const reading=await stats.innerText(),zoom=Number(await map.getAttribute('data-zoom'))
  await touch('Start',[x-34,y],[x+34,y])
  for(let d=40;d<80;d+=6)await touch('Move',[x-d,y],[x+d,y])
  await touch('End')
  await expect.poll(async()=>Number(await map.getAttribute('data-zoom'))).toBeGreaterThan(zoom+.5)
  expect(await stats.innerText()).toBe(reading)
  await site.getByRole('button',{name:'Close area guide'}).tap()
  await p.getByRole('button',{name:'Show whole region'}).tap()
  await input.detach()
}

async function check(browser,width) {
  const phone=width<=800,height=width<=330?568:phone?844:900
  const ctx=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(18000)
  const errors=[],guide=p.locator('.xp-site'),stats=guide.locator('.xp-stats'),brief=p.locator('.xp-research')
  p.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,120)))
  p.on('request',r=>{
    if(/wacker|weber|641101|122955|atlas%20qa|test observation/i.test(r.url()+' '+(r.postData()||'')))errors.push('Personal search or note in request')
  })
  const button=(name,root=p)=>root.getByRole('button',{name,exact:true})
  const click=(name,root)=>button(name,root).click()
  async function search(text,street=false) {
    await click('Search practices and areas')
    const field=p.getByRole('searchbox').first()
    await field.fill(text)
    if(street)await p.getByText('Estimated street location').waitFor()
    await field.press('Enter')
  }
  async function load() {
    await p.locator('.xp-chart[data-offices]').waitFor({timeout})
    if(local)await p.addStyleTag({content:'nextjs-portal{display:none!important}'})
    if(audit)await p.addScriptTag({path:require.resolve('axe-core')})
  }
  async function inspect(name) {
    await p.waitForTimeout(230)
    const overflow=await p.evaluate(()=>[...document.querySelectorAll(
      'html,body,.xp-guide,.xp-guide-body,.xp-stats,.xp-tabs,.xp-scatter,.xp-key,.xp-key-body,.xp-results,.xp-research,.xp-distance,.xp-scope-read,.xp-head'
    )].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className||e.tagName))
    if(overflow.length)errors.push([name,'overflow',overflow])
    if(captures)await p.screenshot({path:captures+'/'+name+'-'+width+'.png'})
    if(audit) {
      const issues=await p.evaluate(async()=>{
        const r=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
        return r.violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target.join(' '),n.failureSummary?.slice(0,180)])])
      })
      if(issues.length)errors.push([name,issues])
    }
  }
  async function drag(selector,dx,dy) {
    const node=p.locator(selector).first()
    const b=await node.boundingBox()
    const x=b.x+b.width/2,y=b.y+b.height/2
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x+dx,y+dy,{steps:12})
    await p.mouse.up()
  }
  try {
    await p.goto(base+'/?guide=60446',{waitUntil:'domcontentloaded',timeout})
    await load()
    await p.locator('.xp-study-here').click()
    await expect(stats).toContainText('83,283',{timeout})
    await inspect('point')
    await click('Peers',guide)
    await expect(button('3 mi',guide)).toHaveAttribute('aria-pressed','true')
    await expect(stats).toContainText('57,067')
    const similar=p.getByLabel('Compare a similar area')
    await similar.waitFor()
    await similar.scrollIntoViewIfNeeded()
    await inspect('peers')
    await similar.selectOption({index:1})
    await expect(guide.locator('table')).toContainText('57,067')
    await click('End comparison',guide)
    await click('4 mi',guide)
    await search('41.641101, -88.122955')
    await expect(stats).toContainText('91,960')
    await expect(guide).toHaveAttribute('data-zip','60446')
    await click('Watch location')
    await p.getByLabel('Location name').fill('Atlas QA')
    await p.getByLabel('Research notes').fill('Test observation')
    await inspect('watch')
    await click('Save location')
    await expect(guide.locator('.xp-saved-point')).toContainText('Atlas QA')
    await click('Compare',guide)
    await search('41.606489, -88.12378')
    await expect(guide.locator('table')).toContainText('94,498')
    await expect(guide.locator('.xp-overlap b')).toHaveText(['31,914','60,046','34,452'])
    await inspect('overlap')
    await click('Swap',guide)
    await expect(guide.locator('.xp-overlap b')).toHaveText(['34,452','60,046','31,914'])
    await click('End comparison',guide)
    for(const [m,n] of [[1,'8,020'],[3,'59,878'],[5,'147,242'],[4,'91,960']]) {
      await click(m+' mi',guide)
      await expect(stats).toContainText(n)
    }
    await click('Custom radius',guide)
    await p.getByLabel('Radius in miles').fill('2.25')
    await click('Apply',guide)
    await expect(guide.locator('.xp-distance')).toContainText('2.25')
    await drag('.xp-probe',phone?-45:-120,8)
    await expect(guide.locator('.xp-pin-hint')).toContainText('Drag')
    await search('233 South Wacker Drive, Chicago, IL 60606',true)
    await expect(guide).toContainText('Street estimate')
    await click('4 mi',guide)
    await click('People',guide)
    await inspect('people')
    await click('Supply',guide)
    const slider=p.getByLabel('Extra roster name weight')
    if(await slider.count())await slider.press('ArrowRight')
    await inspect('supply')
    await click('Access',guide)
    await inspect('access')
    await click('Leads',guide)
    await inspect('leads')
    await click('Close area guide')
    await click('Show whole region')
    if(width===320&&browser.browserType().name()==='chromium')await checkMapTouches(p)
    await click('Comparison lens')
    await drag('.xp-scope-grip',phone?25:90,-28)
    await p.getByLabel('Comparison layer').selectOption('localKids')
    await expect(p.locator('.xp-scope-read')).toContainText('3 mi')
    await inspect('glass')
    await click('Analyze lens center')
    await expect(button('3 mi',guide)).toHaveAttribute('aria-pressed','true')
    await click('Close area guide')
    await click('Show whole region')
    await click('Explore highlights')
    const pattern=p.getByLabel('Discovery pattern')
    await pattern.selectOption('growth')
    const start=p.locator('.xp-tours .xp-primary')
    await start.waitFor()
    await inspect('tours')
    // Floating legends and the toolbar should never intercept a tour marker.
    await expect.poll(()=>p.locator('.xp-tour-spot').evaluateAll(markers=>
      markers.length>0&&markers.every(el=>{
        const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
        return [[0,0],[-10,0],[10,0],[0,-10],[0,10]].every(([dx,dy])=>
          el.contains(document.elementFromPoint(x+dx,y+dy)))
      })
    )).toBe(true)
    await start.click()
    await expect(p.locator('.xp-mini')).toContainText('Units built since 2020')
    await click('Next tour stop')
    await inspect('stop')
    await p.locator('.xp-step .xp-link').first().click()
    await pattern.selectOption('contrast')
    await start.click()
    await expect(guide.locator('.xp-overlap')).toBeVisible()
    await p.locator('.xp-step .xp-link').first().click()
    await pattern.selectOption('hiring')
    if(await start.count()) {
      await start.click()
      await p.getByRole('button',{name:/supporting offices/}).click()
      await expect(p.locator('.xp-results .xp-checked').first()).toContainText(/Posted|Posting date|posting dates/)
      await inspect('ads')
      await click('Close offices')
    }
    if(simulate) {
      // Exercise a prior snapshot in this disposable context only. No request
      // is intercepted or sent to a writer. Leave today's real edition intact.
      await p.evaluate(()=>{
        const key='chi-atlas-reviewed-v1'
        const snapshot=JSON.parse(localStorage.getItem(key))
        const {point}=JSON.parse(localStorage.getItem('chi-atlas-notebook-v1')).watches[0].site
        const around=Object.values(snapshot.directory).filter(r=>r.point&&
          Math.hypot((r.point[0]-point[0])*51.47,(r.point[1]-point[1])*69.05)<3)
        if(around.length<2)throw Error('Need two nearby offices')
        for(const r of around.slice(0,2))r.team+=2
        if(snapshot.ads)snapshot.ads.roles={}
        localStorage.setItem(key,JSON.stringify(snapshot))
      })
    }
    await p.reload({waitUntil:'domcontentloaded',timeout})
    await load()
    await click('My market brief')
    if(simulate) {
      const affected=brief.getByRole('button',{name:'See 2 affected offices'})
      await affected.waitFor({timeout})
      await inspect('updates')
      await affected.click()
      await expect(p.locator('.xp-results button')).toHaveCount(2)
      await click('My brief',p.locator('.xp-offices'))
      await brief.getByRole('button',{name:/Mark all .* reviewed/}).click()
      await expect(brief.locator('.xp-review')).toContainText('Up to date today')
    }
    await click('History',brief)
    await inspect('history')
    await click('Watchlist',brief)
    await inspect('watchlist')
    await brief.getByRole('button',{name:/Atlas QA/}).click()
    await expect(p.locator('.xp-saved-point')).toContainText('Test observation',{timeout})
    await click('Night map')
    await inspect('night-point')
    await click('Edit saved point',guide)
    await expect(p.getByLabel('Research notes')).toHaveValue('Test observation')
    expect(errors).toEqual([])
    console.log(width+'px · point studies, matched markets, watches, street search, discovery, ads, layers and review passed')
  } catch(e) {
    if(captures)await p.screenshot({path:captures+'/failure-'+width+'.png'}).catch(()=>{})
    if(errors.length)console.error(JSON.stringify(errors))
    throw e
  } finally {await ctx.close()}
}

// Break only reads in a disposable, local context. A geography failure must
// not produce zeros and a missing jobs edition must not look like job changes.
async function checkRecovery(browser) {
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,reducedMotion:'reduce',hasTouch:true})
  try {
    const p=await ctx.newPage(),errors=[]
    const click=(name,root=p)=>root.getByRole('button',{name,exact:true}).first().click()
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/market-context-v1.json*',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}))
    await p.route('**/data/streets-2025/**',r=>r.fulfill({status:500,body:'Error'}))
    await p.route('**/api/daily-roles/history**',r=>r.fulfill({status:503,body:'{}'}))
    await p.goto(base+'/?guide=60446',{waitUntil:'domcontentloaded',timeout})
    const chart=p.locator('.xp-chart[data-offices]'),guide=p.locator('.xp-site')
    await chart.waitFor({timeout})
    await p.addStyleTag({content:'nextjs-portal{display:none!important}'})
    const count=await chart.getAttribute('data-offices')
    await p.locator('.xp-study-here').click()
    await expect(guide).toContainText('Local estimates unavailable',{timeout})
    await expect(guide.locator('.xp-stats')).toHaveCount(0)
    await p.unroute('**/market-context-v1.json*')
    await click('Retry',guide)
    await expect(guide.locator('.xp-stats')).toContainText('83,283',{timeout})
    await expect(chart).toHaveAttribute('data-offices',count)
    await click('Search practices and areas')
    const q=p.getByRole('searchbox').first()
    await q.fill('233 S Wacker Dr 60606')
    await p.getByText(/Street estimates unavailable/).waitFor()
    await p.unroute('**/data/streets-2025/**')
    await click('Retry',p.locator('dialog[open]'))
    await p.getByText('Estimated street location').waitFor()
    await q.press('Enter')
    await expect(guide).toContainText('Street estimate')
    await click('Close area guide')
    await click('My market brief')
    await expect(p.locator('.xp-research')).toContainText('unavailable')
    await expect(p.locator('.xp-research')).not.toContainText(/Newly posted|Newly observed/)
    expect(errors).toEqual([])
    console.log('Geography and address retry, retained practice pins and missing jobs feed passed')
  } finally {await ctx.close()}
}

async function run() {
  if(captures)mkdirSync(captures,{recursive:true})
  const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({
    executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-unsafe-swiftshader']})
  try {
    for(const width of (process.env.WIDTHS||'1366,390,320').split(',').map(Number))await check(browser,width)
    if(recovery)await checkRecovery(browser)
  } finally {await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
