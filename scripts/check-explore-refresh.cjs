// Local, synthetic changes only. No test data is sent to an external server.
const {chromium,expect}=require('@playwright/test')
const {readFileSync}=require('node:fs')
const base=process.argv[2]||'http://127.0.0.1:3248'
if(!/^http:\/\/(?:localhost|127\.0\.0\.1)(:\d+)?$/.test(base))throw Error('Local server only')
const path=process.env.OPPORTUNITY_FIXTURES||'../.work/next/fixtures/'
const fixture=JSON.parse(readFileSync(path+'nearby.json','utf8'))
async function run(b) {
  const ctx=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',isMobile:true,hasTouch:true})
  const page=await ctx.newPage()
  const errors=[]
  let revision=1
  const study='60540'
  const original=fixture.visible.filter(p=>p.zip===study)
  expect(original.length).toBeGreaterThan(5)
  const next={...fixture,visible:fixture.visible.filter(p=>p.location_id!==original[0].location_id),plans:{...fixture.plans,
    future:{label:'Future test product',kind:'network',product:'refresh_test',link:'https://test.org/',date:'2026-12-01'}}}
  page.on('pageerror',e=>errors.push(e.name))
  await page.route('https://tiles.openfreemap.org/**',r=>r.abort())
  await page.route('**/api/**',r=>{
    const req=r.request(),{pathname}=new URL(req.url())
    if(pathname==='/api/directory-live' && req.method()==='GET'){
      if(revision===3)return r.fulfill({status:503,body:'Unavailable'})
      return r.fulfill({json:revision===1?fixture:next,headers:{etag:'"fixture-'+revision+'"'}})
    }
    if(pathname==='/api/daily-roles/history')return r.fulfill({status:503,body:'Unavailable'})
    if(pathname==='/api/commute' && req.method()==='POST')return r.fulfill({status:422,json:{error:'Move both pins closer to a road.'}})
    errors.push('unexpected API')
    return r.abort()
  })
  const btn=n=>page.getByRole('button',{name:n,exact:true}).first()
  const map=page.locator('.xp-chart')
  page.setDefaultTimeout(20000)
  await page.goto(base+'/?explore=1',{waitUntil:'domcontentloaded'})
  await expect(map).toHaveAttribute('data-areas',/^[1-9]\d+$/)
  const count=Number(await map.getAttribute('data-offices'))
  const xy=await page.locator('.xp-plot').evaluate(el=>{
    const ctx=el.getContext('2d'),{x,y,width,height}=el.getBoundingClientRect(),r=el.width/width
    const img=ctx.getImageData(0,0,el.width,el.height).data
    for(let j=Math.floor(height*.35*r);j<height*r*.7;j++)for(let i=Math.floor(width*.32*r);i<width*r*.68;i++){
      const k=4*(j*el.width+i)
      // Solid ink dot, avoiding the dark text halos and translucent field.
      if(Math.abs(img[k]-36)<4 && Math.abs(img[k+1]-38)<4 && Math.abs(img[k+2]-84)<4 && img[k+3]>235)return [x+i/r,y+j/r]
    }
  })
  expect(xy).toBeTruthy()
  await page.touchscreen.tap(...xy)
  const card=page.locator('.xp-offices')
  await expect(card).toBeVisible()
  if(await card.locator('.xp-results button').count())await card.locator('.xp-results button').first().tap()
  await btn('Save').tap()
  await expect(card.getByRole('button',{name:'Saved',exact:true})).toBeVisible()
  await btn('Close offices').tap()
  await btn('Search practices and areas').tap()
  await page.getByRole('searchbox').fill(study)
  await page.getByRole('searchbox').press('Enter')
  const area=page.locator('.xp-area')
  await expect(area).toHaveAttribute('data-zip',study)
  await expect(area.locator('.xp-stats strong').first()).toHaveText(String(original.length))
  await btn('More views').tap()
  await btn('Compare traits').tap()
  await page.getByLabel('First trait').selectOption('roster2')
  await btn('Map key and layers').tap()
  await btn('Zoom in').tap()
  await page.waitForTimeout(250)
  const zoom=await map.getAttribute('data-zoom')
  revision=2
  await expect.poll(async()=>Number(await map.getAttribute('data-offices')),{timeout:28000}).toBe(count-1)
  await expect(map).toHaveAttribute('data-zoom',zoom)
  await expect(area).toHaveAttribute('data-zip',study)
  await expect(area).toHaveAttribute('data-pinned','true')
  await expect(area.locator('.xp-stats strong').first()).toHaveText(String(original.length-1))
  await btn('Map key and layers').tap()
  await expect(page.getByLabel('First trait')).toHaveValue('roster2')
  await page.getByLabel('Second trait').selectOption('plan_refresh_test')
  await expect(page.locator('.xp-bin-list')).toContainText('Future test product')
  const fresh=await map.getAttribute('data-offices')
  revision=3
  await expect(page.locator('.dir-alert')).toContainText('last successful load',{timeout:28000})
  await expect(map).toHaveAttribute('data-offices',fresh)
  await btn('Drive time').tap()
  await expect(page.locator('.xp-error')).toContainText('Move both pins')
  await expect(page.locator('.xp-totals')).toHaveCount(0)
  await btn('Drive planner').tap()
  await btn('More views').tap()
  await btn('Teams').tap()
  await expect(map).toBeVisible()
  expect(errors).toEqual([])
  console.log('PASS actual dot tap + save, pinned area recount, edition swap, new product, preserved camera and trait, failed refresh and route gap')
  await ctx.close()
}
;(async()=>{
  const b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-unsafe-swiftshader']})
  try{await run(b)}finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,400),e.stack?.split('\n').filter(s=>s.includes('check-explore')).join('').slice(0,170));process.exitCode=1})
