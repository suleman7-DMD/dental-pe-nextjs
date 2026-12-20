// Local only, with the same axe-core setup as scripts/check-jobs-access.cjs.
const {chromium,expect}=require('@playwright/test')
const base=process.argv[2]||'http://127.0.0.1:3248'
if(!/^http:\/\/(?:localhost|127\.0\.0\.1)(:\d+)?$/.test(base))throw Error('Use a local server.')
const widths=[1600,1440,1411,1351,1280,1261,1200,1191,1120,1036,1035,1024,988,960,920,900,896,865,820,801,800,740,600,540,480,430,400,390,380,375,360,340,320]
const overflow=()=>[...document.querySelectorAll('html,body,.of-toolbar,.of-goal,.of-header,.xp-lenses,.xp-key,.xp-key-body,.xp-guide,.xp-guide-body,.xp-stats,.xp-stops,.xp-depart,.xp-head')]
  .filter(el=>el.scrollWidth>el.clientWidth+1)
  .map(el=>el.className+': '+el.scrollWidth+' vs '+el.clientWidth)
async function test(b) {
  const ctx=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const page=await ctx.newPage()
  const problems=[],errors=[]
  page.on('pageerror',e=>errors.push(e.name))
  const click=async name=>page.getByRole('button',{name,exact:true}).first().click()
  await page.goto(base+'/?explore=1',{waitUntil:'domcontentloaded'})
  await page.locator('.xp-plot').waitFor({timeout:45000})
  await page.addStyleTag({content:'nextjs-portal{display:none!important}'})
  await page.addScriptTag({path:require.resolve('axe-core')})
  const audit=async label=>{
    await page.waitForTimeout(200)
    const results=await page.evaluate(async()=>{
      const r=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
      return r.violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target.join(' '),n.failureSummary.slice(0,155)])])
    })
    console.log(label,JSON.stringify(results))
    if(results.length)problems.push(label)
  }
  await audit('desktop')
  await click('Night map')
  await audit('night')
  await click('Day map')
  await click('Filters')
  await audit('filters')
  await click('Close filters')
  await click('Explore highlights')
  await audit('highlights')
  await click('Close highlights')
  for(const name of ['Hiring','Market','Compare traits','Drive time']) {
    await click(name)
    if(name==='Drive time')await page.locator('.xp-totals,.xp-error').waitFor({timeout:35000})
    await audit(name)
  }
  for(const width of widths) {
    await page.setViewportSize({width,height:width===320?568:width<800?844:768})
    const issues=await page.evaluate(overflow)
    if(issues.length)problems.push([width,...issues])
  }
  await audit('small drive')
  await click('Overview')
  await audit('small overview')
  await click('Area guide')
  await audit('small area')
  await click('People')
  await audit('people')
  await click('4 miles')
  await audit('nearby')
  await click('More views')
  await click('Compare traits')
  await audit('small traits')
  for(const width of [...widths].reverse()) {
    await page.setViewportSize({width,height:width===320?568:width<800?844:768})
    const issues=await page.evaluate(overflow)
    if(issues.length)problems.push([width,...issues])
  }
  await ctx.close()
  console.log('Problems',JSON.stringify(problems))
  expect(errors).toEqual([])
  expect(problems).toEqual([])
  console.log('PASS Explore accessibility and '+widths.length+' widths')
}
;(async()=>{
  const b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-unsafe-swiftshader']})
  try{await test(b)}finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1})
