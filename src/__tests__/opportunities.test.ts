import {describe, expect, it} from 'vitest'
import {existsSync, readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createIndex, defaults, evaluate, recommend, withAds, alternatives, withRule, countMatches, fitsTime, minutesSpare, previewRules, type Preferences} from '@/lib/opportunities/recommend'
import {activeProfile, type Profile, type ProfileNote, type PlanIndex, type PlanStatement} from '@/lib/directory/profiles'
import type {DirectorySnapshot, LiveOffice} from '@/lib/directory/live-directory'
import {officeCsv} from '@/lib/directory/explore'
import {mapData} from '@/lib/opportunities/colors'
import {combinations,requireFacts} from '@/lib/opportunities/quick-searches'
import {prospects} from '@/lib/opportunities/evidence'
import {placeTag} from '@/lib/opportunities/map-layers'
import {readPersonal} from '@/lib/opportunities/storage'

const day = '2026-12-20'
const link = 'https://office.org/'
const plans: PlanIndex = {insurer:{product:'policy',kind:'network',date:day,link:'https://insurer.org/',label:'Sample PPO'}}
const zips = [{zip:'60540',city:'Naperville'}]
function office(id:string, profile?:Profile) {
  return {location_id:id, practice_name:'Practice '+id, zip:'60540', city:'Naperville', latitude:41.77, longitude:-88.14,
    address:'7 Main Street Ste '+id, phone:'312-555-1234', website:link, profile,
    proof:{grade:'direct', sources:{site:day},rule:'website'}} as LiveOffice
}
const note = (kind:ProfileNote['kind'],tags:string[],text='Sample',scope:ProfileNote['scope']='office'):ProfileNote =>
  ({kind,tags,text,scope,link,date:day})
const must = (id:string,leads=false) => withRule(defaults,id,{leads,mode:'require'})

describe('office-level evidence for recommendations',()=>{
  it('separates an insurer listing, specific participation and contradictory documents end to end',()=>{
    const assertion: PlanStatement = {product:'policy',scope:'office',status:'out_of_network',link,date:day,text:'Specific plan is out of network.'}
    const record = (statements:PlanStatement[],notes?:ProfileNote[]) => {
      const row = office('one',activeProfile({listings:[{ref:'insurer'}],planStatements:statements,notes},plans,day,link))
      const idx = createIndex({visible:[row],zips,plans})
      const strict = recommend(idx,must('plan_policy'))
      const leads = recommend(idx,must('plan_policy',true))
      return {row, strict, leads, map:mapData('fact_plan_policy',leads,must('plan_policy',true)),csv:officeCsv([row],day,plans)}
    }
    const directory = record([])
    expect(directory.strict.matches).toHaveLength(0)
    expect(directory.leads.matches).toHaveLength(1)
    expect(directory.map.legend[0].label).toBe('Plan listing')
    const negative = record([assertion])
    expect(negative.row.profile?.paymentConflict).toBe(true)
    expect(negative.leads.matches).toHaveLength(0)
    expect(negative.map.legend.find(k => k.label==='Plan listing')).toBeUndefined()
    const outIdx=createIndex({visible:[negative.row],zips,plans})
    expect(recommend(outIdx,must('out_of_network')).matches).toHaveLength(0)
    expect(mapData('fact_plan_policy',recommend(outIdx,defaults),defaults).legend[0].label).toBe('Out of network')
    expect(negative.csv).not.toContain('insurer.org')
    expect(negative.csv).toContain(assertion.text)
    const positive: PlanStatement = {...assertion,status:'in_network',text:'Office states specific network participation.'}
    const direct = record([positive])
    expect(direct.strict.exact).toBe(1)
    expect(direct.leads.matches).toHaveLength(1)
    expect(direct.map.legend[0].label).toBe('Office policy')
    expect(record([positive,assertion]).leads.matches).toHaveLength(0)
    expect(record([positive],[note('payment',['claims']),note('payment',['out_of_network'])]).leads.matches).toHaveLength(0)
    for (const invalid of [{...positive,date:'2024-01-01'},{...positive,link:'javascript:alert(1)'},{...positive,product:'absent'}])
      expect(record([invalid]).strict.exact).toBe(0)
  })

  it('keeps overlapping attributes, community credentials, ownership and branded support separate',()=>{
    const rows = prospects([
      office('a',{notes:[note('team',['owner_associate','dentist_owned','independent']),
        note('affiliation',['affiliation','local_brand','dso']), note('payment',['fee_for_service','network'])]}),
      office('b',{notes:[note('affiliation',['affiliation','fqhc','community_clinic'])]}),
      office('c',{notes:[note('team',['private','family_owned'])]}),office('d'),
    ])
    for (const id of ['multi_dentist','owner_associate','independent','local_support','fee_for_service','network'])
      expect(rows[0].facts.get(id)?.kind).toBe('documented')
    expect(rows[0].facts.has('out_of_network')).toBe(false)
    expect(rows[1].facts.get('fqhc')?.kind).toBe('documented')
    expect(rows[1].facts.has('affiliated')).toBe(false)
    const [clinic]=prospects([office('lookalike',{notes:[note('affiliation',['affiliation','community_clinic','fqhc','fqhc_look_alike']),
      note('work',['operatories'],'The center reports six treatment rooms.') ]})])
    expect(clinic.facts.get('fqhc')?.label).toBe('FQHC look-alike')
    expect(clinic.facts.get('operatories')?.kind).toBe('documented')
    expect(clinic.facts.has('dentist_role')).toBe(false)
    expect(clinic.signals.has('affiliation')).toBe(false)
    expect(rows[2].facts.get('independent')?.kind).toBe('lead')
    expect(rows[3].facts.has('independent')).toBe(false)
    expect(rows[3].facts.has('affiliated')).toBe(false)
    expect(rows[3].sharedBuilding).toBe(4)
    const idx=createIndex({visible:rows.map(o=>o.office),zips})
    expect(recommend(idx,must('community_group')).matches).toHaveLength(2)
    expect(recommend(idx,withRule(defaults,'independent',{mode:'avoid'})).matches).toHaveLength(3)
    expect(recommend(idx,withRule(defaults,'independent',{mode:'avoid',leads:true})).matches).toHaveLength(2)
    const map=mapData('payment',recommend(idx,defaults),defaults)
    expect(map.dots.features).toHaveLength(4)
    expect(map.dots.features.every(f => f.properties?.atPin === 4)).toBe(true)
    expect(map.legend.reduce((n,k)=>n+k.count,0)).toBe(4)
  })

  it('does not assign group rosters to an office, infer solo from one name, or promote unrelated ads',()=>{
    const roster = {count:2,scope:'office' as const,date:day,link}
    const rows=prospects([
      office('1',{roster:{...roster,count:1},notes:[note('team',['solo'],'One clinician handles all implants.')] }),
      office('2',{roster:{...roster,scope:'practice'},notes:[note('work',['recruitment'],'Seeking a hygienist.')] }),
      office('3',{roster,notes:[note('work',['dentist_role'],'A general dentist role was listed.')] }),
      office('4',{notes:[note('team',['solo'],'The practice describes a solo office.')] }),
    ])
    expect(rows[0].facts.get('solo')?.kind).toBe('lead')
    expect(rows[0].signals.has('solo')).toBe(false)
    expect(rows[1].facts.has('multi_dentist')).toBe(false)
    expect(rows[1].facts.has('dentist_role')).toBe(false)
    expect(rows[2].facts.get('owner_associate')?.kind).toBe('lead')
    expect(rows[2].facts.get('dentist_role')?.kind).toBe('documented')
    expect(rows[3].facts.get('solo')?.kind).toBe('documented')
    expect(evaluate(rows[2],must('multi_dentist')).eligible).toBe(false)
    expect(evaluate(rows[2],must('multi_dentist',true)).eligible).toBe(true)
  })
  it('distinguishes dentist ownership of practices from ownership of a support group',()=>{
    const rows = prospects([
      office('1',{notes:[note('team',['dentist_owned','group'],'Dentists own the practices and a company provides business and administrative support.','practice')]}),
      office('2',{notes:[note('team',['dentist_owned'],'This brand describes its network of offices as dentist owned.','practice')]}),
      office('3',{notes:[note('work',['operatories'],'A general dentist works here.')] }),
      office('4',{notes:[note('work',['operatories'],'Plans for expansion.'),note('work',['dentist_role'],'Posted an associate role.')] }),
    ])
    expect(rows[0].facts.get('dentist_group')?.kind).toBe('lead')
    expect(rows[0].facts.get('dso')?.kind).toBe('documented')
    expect(rows[1].facts.get('dentist_group')?.kind).toBe('documented')
    expect(rows[1].facts.get('multi_site')?.kind).toBe('documented')
    expect(rows[2].facts.has('dentist_role')).toBe(false)
    expect(rows[3].work?.tags).toContain('dentist_role')
  })
  it('separates associate, lead and staffing evidence and never borrows a schedule from a different source',()=>{
    const ad=(text:string)=>note('work',['dentist_role','recruitment'],text)
    const senior=ad('The site posted a full-time Chicago lead dentist role. It asks for 8+ years of experience.')
    const junior=ad('The office posted a full-time West Loop associate role. It asks for 1+ year of experience.')
    const stored=note('work',['careers'],'The practice describes associate dentist opportunities and keeping applications on file.')
    const offices=[
      office('senior',{notes:[senior]}),
      office('junior',{notes:[junior]}),
      office('cv',{notes:[stored]}),
      office('mixed',{notes:[ad('An associate dentist role is listed. A full-time hygienist is also wanted.')] }),
      office('past',{notes:[note('work',['careers'],'It does not list an associate dentist role.')] }),
      office('team',{notes:[note('team',['owner_associate'],'An owner and associate dentist work full time here.')] }),
      office('group',{notes:[{...junior,scope:'practice'}]}),
      office('multi',{notes:[ad('A part-time associate dentist role is advertised.'),senior]}),
      office('other',{notes:[note('work',['recruitment'],'Hiring an assistant for full-time hours.')] }),
    ]
    const idx=createIndex({visible:offices,zips})
    const jobs=(type:string)=>recommend(idx,must(type)).matches.map(f=>f.row.id).sort()
    expect(jobs('associate_role')).toEqual(['junior','mixed','multi'])
    expect(jobs('lead_role')).toEqual(['senior'])
    expect(jobs('part_time_role')).toEqual(['multi'])
    expect(jobs('full_time_role')).toEqual(['junior','senior'])
    expect(jobs('dentist_role')).toEqual(['junior','mixed','multi','senior'])
    expect(idx.byId.get('senior')?.roleInfo?.headline).toContain('8+ years requested')
    expect(idx.byId.get('junior')?.roleInfo?.headline).toBe('Full-time associate role · 1+ year requested')
    expect(idx.byId.get('cv')?.roleInfo).toBeUndefined()
    expect(idx.byId.get('cv')?.facts.get('dentist_role')?.kind).toBe('lead')
    expect(idx.byId.get('past')?.roleInfo).toBeUndefined()
    expect(idx.byId.get('multi')?.roleInfo?.experience).toBeUndefined()
    expect(idx.byId.get('mixed')?.roleInfo?.schedule).toBe('')
    expect(idx.byId.get('group')?.facts.get('dentist_role')?.kind).toBe('lead')
    expect(readPersonal(JSON.stringify({prefs:must('associate_role')})).prefs.rules).toEqual(must('associate_role').rules)
  })
  it('favors more distinct dentist roles over a larger contact list and discounts address conflicts',()=>{
    const ad=note('work',['dentist_role'],'The office posted an associate dentist role.')
    const other={zip:'60004',city:'Arlington Heights'}
    const addresses=Array.from({length:9},(_,i)=>({...office('backup'+i),...other}))
    const idx=createIndex({zips:[...zips,other],visible:[
      office('role1',{notes:[ad]}),office('role2',{notes:[ad]}),
      {...office('role3',{notes:[ad]}),...other},
      {...office('wrong',{notes:[{...ad,text:ad.text+' It gives a different unit.'}]}),...other},...addresses,
    ]})
    const q=recommend(idx,defaults)
    expect(q.picks[0].zip).toBe('60540')
    expect(q.picks[0].roleSites).toBe(2)
    expect(q.byZip.get('60004')?.roles).toBe(2)
    expect(q.byZip.get('60004')?.roleSites).toBe(1)
    const ranks=new Map([['backup4',0],['backup2',1],['not-in-directory',2]])
    const enriched=withAds(q,defaults,ranks)
    expect(enriched.picks[0].zip).toBe('60004')
    expect(enriched.picks[0].adOffices).toBe(2)
    expect(enriched.picks[0].matches[0].row.id).toBe('backup4')
    expect(enriched.matches.length).toBe(q.matches.length)
    expect(q.picks[0].zip).toBe('60540')
    expect(withAds(q,defaults,new Map())).toBe(q)
    const scout={...defaults,goal:'scout' as const}
    const ownership=recommend(idx,scout)
    expect(withAds(ownership,scout,ranks)).toBe(ownership)
    const roleOnly=must('dentist_role')
    const strict=withAds(recommend(idx,roleOnly),roleOnly,ranks)
    expect(strict.picks[0].zip).toBe('60540')
    expect(strict.matches.every(f=>f.role)).toBe(true)
    const prefer=withRule(defaults,'dentist_role',{mode:'prefer'})
    const preferred=withAds(recommend(idx,prefer),prefer,ranks)
    expect(preferred.picks[0].zip).toBe('60540')
    expect(preferred.byZip.get('60004')?.matches[0].role).toBe(true)
  })
  it('handles unknowns, no matches, duplicate IDs, mailing ZIPs and missing pins',()=>{
    const p=office('a')
    const idx=createIndex({visible:[p,p,{...office('b'),latitude:null},{...office('c'),zip:'60541'}],
      zips:[...zips,{zip:'60541',city:'Unique',postal:'unique'}]})
    expect(idx.rows.length).toBe(3)
    expect(recommend(idx,must('fqhc')).picks).toEqual([])
    expect(alternatives(idx,must('fqhc'))[0].amount).toBe(2)
    const search=recommend(idx,defaults)
    expect(search.picks.map(r=>r.zip)).toEqual(['60540'])
    expect(mapData('job',search,defaults).missing).toBe(1)
    expect(recommend(idx,{...defaults,goal:'scout'}).picks).toHaveLength(0)
  })
  it('applies each limit to its own leg, without rounding a near miss into reach',()=>{
    expect(fitsTime([1800,2400,95],defaults)).toBe(true)
    expect(minutesSpare([1500,2100,95],defaults)).toBe(5)
    expect(minutesSpare([1500,2101,95],defaults)).toBe(4)
    expect(minutesSpare([1500,null,95],defaults)).toBeUndefined()
    expect(fitsTime([1801,1200,95],defaults)).toBe(false)
    expect(fitsTime([1100,2401,95],defaults)).toBe(false)
    expect(fitsTime([null,500,95],defaults)).toBe(false)
    expect(fitsTime(null,defaults)).toBe(false)
    expect(fitsTime([1900,1100,95],{...defaults,evening:60})).toBe(false)
    expect(fitsTime([1900,1100,95],{...defaults,morning:35})).toBe(true)
  })
  it('previews map evidence without changing the search or dropping a hard limit',()=>{
    const idx=createIndex({visible:[
      office('one',{notes:[note('team',['independent'])]}),
      office('two',{notes:[note('team',['private'])]}),
      office('other'),
    ],zips})
    expect(recommend(idx,previewRules(defaults,'independent')).matches.map(f=>f.row.id)).toEqual(['one','two'])
    expect(defaults.rules).toEqual([])
    const strict=must('independent')
    expect(recommend(idx,previewRules(strict,'independent')).matches.map(f=>f.row.id)).toEqual(['one'])
    const blocked=withRule(defaults,'independent',{mode:'avoid',leads:true})
    expect(recommend(idx,previewRules(blocked,'independent')).matches).toHaveLength(0)
    expect(recommend(idx,previewRules(strict,'private')).matches).toHaveLength(0)
    expect(recommend(idx,defaults).matches).toHaveLength(3)
  })
  it('can skip contacted offices for job outreach without distorting the local market',()=>{
    const idx = createIndex({visible:[office('seen'),office('other')],zips})
    idx.handled.add('seen')
    const next = {...defaults,newOnly:true}
    expect(countMatches(idx,next)).toEqual({full:1,any:1})
    const results = recommend(idx,next)
    expect(results.matches.map(f=>f.row.id)).toEqual(['other'])
    expect(results.picks[0].market.offices).toEqual(2)
    expect(recommend(idx,{...next,goal:'scout'}).matches).toHaveLength(2)
    expect(recommend(idx,defaults).matches).toHaveLength(2)
  })
  it('restores bounded settings and never silently drops an expired plan requirement',()=>{
    const prefs:Preferences={...must('plan_old_carrier'),home:'60540',homes:['bad','60540','60540','60004','60611'],morning:30,evening:300}
    const restored=readPersonal(JSON.stringify({prefs,areas:['x','60004','60004'],recent:'bad /id'}))
    expect(restored.prefs).toMatchObject({home:'60540',homes:['60540','60004'],morning:30,evening:40})
    expect(restored.recent).toBe('')
    expect(restored.areas).toEqual(['60004'])
    expect(recommend(createIndex({visible:[office('1')],zips}),restored.prefs).matches.length).toBe(0)
  })
  it('separates tags on small screens even when their anchors coincide',()=>{
    const boxes:{left:number;top:number;width:number;height:number}[]=[]
    for (let i=0;i<3;i++)
      expect(placeTag({x:160,y:55},{width:110,height:24},{left:4,top:5,width:312,height:110},boxes)).toBeTruthy()
    for (const b of boxes) for (const c of boxes) if (b!==c)
      expect(b.top+b.height<c.top || b.left+b.width<c.left || c.top+c.height<b.top || c.left+c.width<b.left).toBe(true)
  })
})

const dir=process.env.OPPORTUNITY_FIXTURES || '../.work/next/fixtures/'
describe.skipIf(!existsSync(dir+'manifest.json'))('fixed public editions',()=>{
  for (const file of ['core.json','nearby.json']) it('reconciles '+file+' to the published scope',()=>{
    const manifest=JSON.parse(readFileSync(dir+'manifest.json','utf8'))
    const raw=readFileSync(dir+file)
    expect(createHash('sha256').update(raw).digest('hex')).toBe(manifest.files[file].sha256)
    const data=JSON.parse(raw.toString()) as DirectorySnapshot
    const idx=createIndex(data,file==='nearby.json')
    expect(idx.rows.length).toBe(manifest.files[file].offices)
    expect(idx.regions.length).toBe(manifest.files[file].zips)
    const q=recommend(idx,defaults)
    const scout=recommend(idx,{...defaults,goal:'scout'})
    expect(q.picks.length).toBe(3)
    expect(q.picks.every(r=>r.matches[0].role)).toBe(true)
    expect(q.picks[0].zip).not.toBe(scout.picks[0].zip)
    expect(scout.picks.every(r=>r.supplyFloor && r.radius && r.radius.coverage>=.95 && r.offices.length>=5)).toBe(true)
    for (const r of idx.regions) {
      expect(r.offices.length).toBe(r.market.offices)
      if (r.market.residents) expect(r.market.residents).toBe(Math.round(r.market.population!/r.offices.length))
    }
    if (file==='core.json') {
      const rural = recommend(idx,{...defaults,setting:'rural'})
      expect(rural.picks).toHaveLength(3)
      expect(rural.ranked.every(m=>m.ruralPct!>=20)).toBe(true)
      expect(rural.byZip.get('60045')?.passed).toBe(false)
      // Two historical records describe a CV file and application requirements only.
      expect(idx.counts.get('dentist_role')?.documented).toBe(5)
      expect(idx.counts.get('roster2')?.documented).toBe(485)
      expect(idx.counts.get('jobs')?.documented).toBe(238)
      expect(idx.rows.filter(r=>r.office.profile?.paymentConflict)).toHaveLength(88)
      expect(idx.rows.filter(r=>r.facts.has('fee_for_service') && r.facts.has('network'))).toHaveLength(26)
      const both=withRule(must('independent'),'out_of_network',{mode:'require'})
      const filtered=recommend(idx,both)
      expect(filtered.matches.length).toBe(1)
      expect(filtered.picks[0].matches[0].row.name).toBe('Inspire Dental Wellness')
      expect(filtered.picks[0].market.residents).toBe(q.byZip.get(filtered.picks[0].zip)?.market.residents)
      expect(filtered.picks[0].radius).toEqual(q.byZip.get(filtered.picks[0].zip)?.radius)
      expect(filtered.typical).toBe(q.typical)
      expect(q.typical).toBeGreaterThan(500)
      const leads=must('community_group',true)
      expect(countMatches(idx,leads).full).toBeGreaterThan(countMatches(idx,must('community_group')).full)
      const noFqhc=recommend(idx,must('fqhc'))
      expect(noFqhc.matches.length).toBe(0)
      expect(alternatives(idx,must('fqhc'))[0].label).toContain('Include leads')
      for (const theme of ['job','payment','drive','team','fit','fact_plan_bcbsil','supply'] as const) {
        const result=mapData(theme,q,defaults)
        expect(new Set(result.dots.features.map(f=>f.properties?.id)).size).toBe(q.matches.length)
        expect(result.legend.reduce((sum,k)=>sum+k.count,0)).toBe(idx.rows.length)
      }
    }
  })
})

describe('practice evidence shortcuts',()=>{
  const early = note('work',['dentist_role','recruitment','mentorship','training','new_grad','daily_minimum'],
    'Full-time associate dentist ad. Mentorship for new graduates and a daily minimum.')
  const index=createIndex({zips,visible:[
    office('new',{notes:[early,note('affiliation',['dso','local_brand']),note('payment',['fee_for_service','network'])]}),
    office('group',{notes:[note('work',['careers','training','mentorship','partnership_path'],'Group program','practice')]}),
    office('admin',{notes:[note('work',['careers','recruitment'],'Assistant training and dentist applications on file.')]}),
    office('expired',{notes:[note('history',['recruiting_history','grad_campaign'],'Expired associate dentist role.'),
      note('work',['careers','recruitment'],'Previously posted a general dentist role.'), note('affiliation',['dso'])]}),
    office('unresolved'),
  ]})
  it('keeps specific dentist ads, broader programs and history separate',()=>{
    const items=combinations(index,defaults)
    expect(items.slice(0,3).map(r=>r.count)).toEqual([1,2,1])
    expect(items.find(r=>r.require.includes('network'))?.count).toBe(1)
    expect(items.find(r=>r.require.includes('independent'))?.count).toBe(0)
    expect(index.counts.get('daily_minimum')?.documented).toBe(1)
    expect(index.counts.get('dentist_role')?.documented).toBe(1)
    expect(recommend(index,must('grad_campaign')).matches.map(f=>f.row.id)).toEqual(['expired'])
    expect(recommend(index,must('partnership_path')).matches).toHaveLength(0)
    expect(recommend(index,must('new_grad')).matches.map(f=>f.row.id)).toEqual(['new'])
  })
  it('counts pins after filtering and retains the full area denominator',()=>{
    const p=requireFacts(defaults,['mentorship'],['mentorship'])!
    const search=recommend(index,p)
    const visible=mapData('development',search,p)
    expect(visible.dots.features.map(f=>f.properties?.atPin)).toEqual([2,2])
    expect(visible.hidden).toBe(3)
    expect(visible.legend.map(k=>k.label)).toEqual(['Office evidence','Group lead'])
    expect(search.picks[0].market.offices).toBe(5)
    const all=recommend(index,defaults)
    expect(mapData('development',all,defaults).legend.map(k=>k.count)).toEqual([1,1,3])
    expect(mapData('support',all,defaults).legend.map(k=>k.count)).toEqual([1,1,3])
    expect(mapData('fact_mentorship',all,{...defaults,matchesOnly:true}).dots.features).toHaveLength(2)
    const strict=must('mentorship')
    expect(mapData('fact_mentorship',recommend(index,strict),{...strict,matchesOnly:true}).dots.features).toHaveLength(1)
  })
  it('persists scope, honors exclusions and drive limits and never loosens a required fact',()=>{
    const base=withRule(must('mentorship'),'independent',{mode:'avoid'})
    const p=requireFacts({...base,home:'60540',homes:['60540']},['mentorship'],['mentorship'])!
    expect(requireFacts(p,['independent'])).toBeUndefined()
    expect(p.rules.find(r=>r.id==='mentorship')?.leads).toBe(false)
    expect(combinations(index,p,new Map([['new',[1900,1000,10]],['group',[10,10,0]]]))[1].count).toBe(0)
    const saved=readPersonal(JSON.stringify({searches:[{name:'Interview',preferences:p}]}))
    expect(saved.searches[0].preferences).toEqual(p)
    expect(readPersonal('{"prefs":{"matchesOnly":"yes"}}').prefs.matchesOnly).toBe(false)
    expect(readPersonal('{}').prefs.matchesOnly).toBe(false)
  })
  it('treats program-wide products as leads and equipment separately from clinical use',()=>{
    const eq=note('technology',['equipment'],'CBCT in a registration.')
    const [r]=prospects([office('facility',{notes:[eq,note('payment',['delta_ppo','dmo','medicare_advantage'],'Named products','practice')]})])
    expect(r.facts.get('equipment')?.kind).toBe('documented')
    for(const key of ['operatories','workload','cbct','network']) expect(r.facts.has(key)).toBe(false)
    for(const key of ['delta_ppo','dmo','medicare_advantage']) expect(r.facts.get(key)?.kind).toBe('lead')
    expect(activeProfile({notes:[eq]},plans,'2027-04-19',link)?.notes).toHaveLength(1)
    expect(activeProfile({notes:[eq]},plans,'2027-04-20',link)?.notes).toBeUndefined()
  })
})
