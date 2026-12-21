import {number} from '../directory/markets'
import {distanceMiles} from '../opportunities/geography'
import type {Index,Times} from '../opportunities/recommend'
import {adDate,atOffice,mentorship,officeTag,paths,trainees} from './assessment'
import {spatialIndex,X,Y} from './footprint'
import {inRange} from './reach'
import {qty,shortName} from './insights'
import {officeSite,townChange,type Site} from './study'
import type {AdMap,Dot,Inventory,Reference,Shade} from './model'
import type {Neighborhoods,Pocket} from './pockets'

export const themes={
  affluent:{name:'Income & access',headline:'Higher income, lighter supply',shade:'localIncome',
    rule:'Three-mile circles at least 20% above typical income and 25% above typical residents per office after a stress test. Check real wait times.'},
  growth:{name:'Growth corridors',headline:'New housing meets town growth',shade:'localHomes',
    rule:'Population grew over 5% in the town from July 2020 to July 2025. At least 50 units were authorized in 2025. The three-mile area also shows newer homes and lighter supply.'},
  families:{name:'Young families',headline:'Where children are concentrated',shade:'localKids',
    rule:'Over 27% of residents are under 18, with above-typical residents per office after a stress test. Check pediatric competition separately.'},
  borders:{name:'Cross-ZIP rivals',headline:'An apparent gap narrows',shade:'localSupply',
    rule:'Above-typical ZIP ratios reverse around this point. Most offices within three miles use another mailing ZIP.'},
  contrast:{name:'Same ZIP',headline:'A few miles change the answer',shade:'localSupply',
    rule:'Two residential points in one ZIP, each with at least ten offices within three miles. Ratios differ by at least 50%. Compare overlap before treating them as separate markets.'},
  workplace:{name:'Employment centers',headline:'Busy by day, quiet at home',shade:'localWork',
    rule:'At least 25,000 primary jobs, twice the jobs held by residents within three miles, and a below-typical residential ratio. Workplaces can distort a residential comparison.'},
  outward:{name:'Commuter suburbs',headline:'Work and home pull apart',shade:'localWork',
    rule:'With at least 10,000 resident primary jobs, local workplaces support fewer than half that many jobs. The residential ratio looks favorable. Test access before and after work.'},
  sparse:{name:'Low density',headline:'An empty map can mislead',shade:'localDensity',
    rule:'At most eight offices and fewer than 18,000 residents in the full three-mile circle. Open land or water can explain a low count.'},
  teams:{name:'Large teams',headline:'Headcounts change the picture',shade:'localSupply',
    rule:'Local rosters cover at least 45% of offices. Test whether extra dentists could absorb an apparent gap. Confirm the clinical schedule behind each roster.'},
  independent:{name:'Independent',headline:'Independent practice clusters',shade:'none',
    rule:'Two or more offices explicitly describe independence. We count only office-level statements. Unknown ownership stays unknown.'},
  dso:{name:'DSO support',headline:'Concentrated support networks',shade:'none',
    rule:'At least five offices and 15% of mapped locations have office-specific DSO support evidence. This is a documented minimum. Ownership can differ.'},
  openings:{name:'DSO openings',headline:'Branch histories worth tracing',shade:'none',
    rule:'These offices have both DSO support and local opening evidence. The opening can predate the affiliation. Check the history before inferring expansion.'},
  equity:{name:'Equity paths',headline:'Ask about ownership terms',shade:'none',
    rule:'An office statement or verified branch ad mentions a path to equity. Group programs and past transitions alone do not qualify.'},
  hiring:{name:'Hiring clusters',headline:'Several offices within reach of one point',shade:'none',
    rule:'At least two offices have checked ads within three miles. A group can recruit for several sites. Confirm the posting dates and ask which roles are still open.'},
  training:{name:'Early career',headline:'Mentoring and graduate leads',shade:'none',
    rule:'Recently checked ads welcoming graduates or location-specific mentoring statements. A mentor may work different days. Check the ad and its date.'},
  handoff:{name:'Transitions',headline:'Practice transitions to research',shade:'none',
    rule:'A local transition record and an owner, independent or owner-associate statement at the same office. The transition may be complete. No sale or retirement is inferred.'},
  commute:{name:'Within reach',headline:'Opportunities that fit both drives',shade:'none',
    rule:'Reachable offices with ads, mentorship or equity evidence, screened against your two drive limits. Shorter round trips come first. No traffic forecast.'},
} satisfies Record<string,{name:string;headline:string;shade:Shade;rule:string}>
export type Theme=keyof typeof themes
export interface Stop {
  id:string;kind:Theme;name:string;site:Site;against?:Site;metric:string;reason:string;score:number
  evidence?:string[]
}
export type Stops=Record<Theme,Stop[]>
export type Journey={id:string;kind:Theme}
export type Travel={times:Times;out:number;back:number}

function separate(stops:Stop[],distance:number,limit:number) {
  const chosen:Stop[]=[]
  for(const t of stops.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))) {
    if(chosen.length>=limit)break
    if(chosen.some(s=>s.name===t.name || distanceMiles(s.site.point,t.site.point)<distance))continue
    chosen.push(t)
  }
  return chosen
}
const money=(v:number)=>'$'+number(Math.round(v/1000))+'k'+(v===200000?'+':'')
const ratio=(n:number)=>number(n)+' / office'
const percent=(x:number)=>x.toFixed(1)+'%'

/** Order leads within each question, never across unrelated units. A density
 * minimum keeps most suggestions on populated blocks. ZIPs only provide a
 * geographic label except in the two explicitly ZIP-sensitive investigations. */
export function geographicTours(n:Neighborhoods,index:Index,bench:Reference):Partial<Stops> {
  const byType:Partial<Stops>={}
  const byZip=new Map<string,Pocket[]>()
  const {mid,pay}=n
  function name(s:Pocket) {
    const r=index.byZip.get(s.zip)
    return s.town && s.town.name!=='Chicago'?s.town.name:r?shortName(r):s.zip
  }
  function site(s:Pocket):Site{return {point:s.point,zip:s.zip,label:name(s)}}
  for(const s of n.samples) {
    const {zip,offices,population,inner,ratio:r,adjusted,independent,dso,rosters,names,town}=s
    const region=index.byZip.get(zip)
    if(!region || inner<350)continue
    const add=(kind:Theme,metric:string,reason:string,score:number)=>{
      const t={kind,site:site(s),name:name(s),id:kind+'-'+s.id,metric,reason,score}
      ;(byType[kind]??=[]).push(t)
    }
    const density=population/(9*Math.PI)
    if(offices>0&&offices<=8&&population<18000)add('sparse',qty(offices,'office')+' · '+number(Math.round(density))+' residents / mi²',
      'Around '+number(population)+' residents. Check occupied housing and the nearest retail corridor before interpreting a gap.',inner/Math.sqrt(population))
    if(inner<850)continue
    if(independent>=2)add('independent',qty(independent,'independent statement'),
      number(independent)+' of '+offices+' mapped offices have direct statements. Look at teams and local career pages.',independent/Math.sqrt(offices))
    if(dso>=5 && dso/offices>=.15)add('dso',qty(dso,'supported office')+' of '+offices,
      'At least '+percent(100*dso/offices)+' have documented DSO support. Check who manages each location and whether employers overlap.',dso/Math.sqrt(offices))
    if(!r||!mid||!adjusted||s.strong<5)continue
    if(s.work>=25000&&s.resident>=1000&&s.work>=s.resident*2&&r<mid)
      add('workplace',number(s.work)+' primary jobs · '+(s.work/s.resident).toFixed(1)+'×',
        'The low '+ratio(r)+' misses a workplace concentration. Check employer networks, hybrid schedules and lunchtime access. Jobs span all industries.',s.work/Math.sqrt(s.resident))
    if(s.resident>=10000&&s.work>=1000&&s.work*2<s.resident&&adjusted>mid)
      add('outward',number(s.resident)+' jobs held by residents',
        'Only '+number(s.work)+' primary jobs are based here. Check whether patients travel for care or prefer weekend appointments. '+qty(s.extended,'office')+' with extended-hour evidence.',(s.resident-s.work)*Math.min(2,adjusted/mid))
    if(town && (townChange(town)??0)>5 && town.units!=null && town.units>=50 && s.built>=2 && adjusted>=mid)
      add('growth','+'+percent(townChange(town)!)+' town population',
        town.name+' reported '+qty(town.units,'unit')+' authorized in 2025. Within three miles, '+percent(s.built)+' of housing was built since 2020. Check occupancy.',
        Math.sqrt(town.units)*s.built*Math.min(adjusted/mid,2))
    if(inner<1200)continue
    if(pay && s.income>=pay*1.2 && adjusted>=mid*1.25)
      add('affluent',money(s.income)+' income · '+ratio(r),
        'After subtracting the survey margin and adding one office, '+number(adjusted)+' residents per office remain, versus '+number(mid)+' typically. Verify team sizes.',
        Math.min(adjusted/mid,3)*Math.min(s.income/pay,2)*Math.min(inner/2000,1))
    if(s.kids>27 && adjusted>mid)
      add('families',percent(s.kids)+' under 18 · '+ratio(r),
        'About '+number(Math.round(population*s.kids/100))+' children. '+qty(s.extended,'office')+' with weekend or evening evidence. Check school-day coverage and referral patterns.',
        (s.kids-20)*Math.sqrt(population)*Math.min(adjusted/mid,2))
    const local=region.market.residents
    if(local && !region.gap && bench.residents && local>bench.residents*1.1 && r<mid*.9 && s.outside/offices>.6)
      add('borders',number(local)+' → '+ratio(r),
        'The ZIP ratio falls in a three-mile study. '+s.outside+' of '+offices+' office addresses are outside '+zip+'. Look for road barriers.',local/r)
    const scenario=population/(offices+(names-rosters)*.5)
    if(r>mid && rosters>=offices*.45 && names>offices*1.2 && scenario<mid)
      add('teams',qty(names,'name')+' on '+qty(rosters,'roster'),
        'At half a unit per extra name, '+ratio(r)+' becomes '+number(Math.round(scenario))+' per assumed unit. Verify visiting dentists.',r/scenario)
    const group=byZip.get(zip)??[]
    group.push(s);byZip.set(zip,group)
  }
  for(const [zip,samples] of byZip) {
    if(samples.length<2)continue
    const ordered=samples.sort((a,b)=>a.ratio!-b.ratio!)
    const low=ordered[0],high=ordered.at(-1)!
    const difference=high.ratio!/low.ratio!
    const miles=distanceMiles(high.point,low.point)
    if(difference<1.5||miles<1)continue
    const region=index.byZip.get(zip)!
    const label=shortName(region)
    const t:Stop={kind:'contrast',name:label,id:'contrast-'+zip,score:difference,
      site:{...site(low),label:label+' · '+zip},against:{...site(high),label:label+' · '+zip},
      metric:number(high.ratio!)+' → '+ratio(low.ratio!),
      reason:miles.toFixed(1)+' miles apart. Pin A includes '+qty(high.offices,'office')+', B includes '+low.offices+'. Compare their shared patient base and the routes connecting them.'}
    ;(byType.contrast??=[]).push(t)
  }
  for(const kind of Object.keys(byType) as Theme[])byType[kind]=separate(byType[kind]!,4,8)
  return byType
}
/** An office can advertise several roles. Rank separate pockets by the
 * number of places to approach, not the raw count of ad records. */
export function hiringAreas(n:Neighborhoods,index:Index,ads:AdMap):Stop[] {
  if(ads.size<2)return []
  const rows=index.rows.flatMap(r=>r.point&&ads.get(r.id)?.length?[{point:r.point,r}]:[])
  const near=spatialIndex(rows,s=>s.point)
  const stops:Stop[]=[]
  for(const s of n.samples) {
    const [x,y]=s.point
    const region=index.byZip.get(s.zip)
    if(!region||s.inner<350)continue
    const ids:string[]=[]
    const zipSet=new Set<string>()
    let checked=0,undated=0,grad=0
    near([x-3/X,y-3/Y,x+3/X,y+3/Y],({point,r})=>{
      if(distanceMiles(point,s.point)>3)return
      ids.push(r.id)
      zipSet.add(r.zip)
      if(trainees(r,ads))grad++
      for(const {listing:{ad}} of ads.get(r.id)!) {
        checked++
        if(!ad.posted)undated++
      }
    })
    if(ids.length<2)continue
    const name=s.town&&s.town.name!=='Chicago'?s.town.name:shortName(region)
    stops.push({kind:'hiring',site:{point:s.point,zip:s.zip,label:name},name,id:'hiring-'+s.id,evidence:ids,
      metric:qty(ids.length,'office')+' · '+qty(zipSet.size,'ZIP'),
      reason:qty(checked,'checked ad')+'. '+(undated?'Posting date unknown for '+undated+'. ':'')+
        (grad?qty(grad,'office')+(grad===1?' welcomes':' welcome')+' new graduates. Verify mentoring for each role.':'Check experience requirements and whether the same employer is recruiting at several sites.'),
      score:ids.length+grad/Math.max(1,rows.length)*.5+zipSet.size/Math.max(1,rows.length)*.25})
  }
  return separate(stops,4,8)
}

export function officeTours(data:Inventory,ads:AdMap,geo:Partial<Stops>,travel?:Travel) {
  const all=Object.fromEntries(Object.keys(themes).map(k=>[k,[...(geo[k as Theme]??[])]])) as Stops
  for(const dot of data.dots) {
    const {row:r}=dot
    const add=(kind:Theme,metric:string,reason:string,score:number)=>{
      all[kind].push({kind,site:officeSite(dot),name:r.name,id:kind+'-'+r.id,metric,reason,score,evidence:[r.id]})
    }
    const list=ads.get(r.id)??[]
    const job=list.find(p=>p.listing.ad.newGrads==='yes')??list[0]
    const when=job?adDate(job.listing)+'. ':''
    const buy=paths(r,ads),mentor=mentorship(r,ads),grad=trainees(r,ads)
    if(buy)add('equity',job?'Equity mention + checked ad':'Office equity mention',
      when+'Ask who qualifies, the expected timing and whether this location participates.'+(job?' Confirm that the ad and pathway cover the same role.':''),10*Number(!!job)+Number(mentor))
    if(grad||mentor)add('training',grad&&mentor?'Graduate ad + mentoring':grad?'Welcomes new graduates':'Mentoring mentioned',
      when+(job?'Check clinical overlap, start date and mentor availability.':'Check for an active opening and who supervises on site.'),10*Number(!!job)+5*Number(grad)+6*Number(mentor))
    if(atOffice(r,'dso') && officeTag(r,'opened'))add('openings','DSO support + opening history',
      'Use the dated opening note and affiliation source to check the sequence. Verify the operator today.',Number(!!job))
    if(atOffice(r,'transition') && ['independent','dentist_owned','owner_associate','private'].some(k=>atOffice(r,k)))
      add('handoff','Local transition history','Review the documented change. Ask how the team evolved and whether associate or equity paths exist today.',Number(buy)+Number(mentor))
    const pair=travel?.times.get(r.id)
    if((job||mentor||buy)&&travel&&inRange(pair,travel))
      add('commute',Math.ceil(pair[0]/60)+' min out · '+Math.ceil(pair[1]/60)+' min back',
        [job?'Checked ad':'',mentor?'Mentoring':'',buy?'Equity mention':''].filter(Boolean).join(' · ')+'. '+when,-pair[0]-pair[1])
  }
  for(const k of ['equity','training','handoff','openings','commute'] as const) {
    all[k]=separate(all[k],k==='training'?1.5:0,12)
  }
  return all
}
export function targets(stop:Stop,dots:Dot[]) {
  if(stop.evidence)return dots.filter(d=>stop.evidence!.includes(d.row.id))
  switch(stop.kind) {
    case 'dso':return dots.filter(d=>atOffice(d.row,'dso'))
    case 'independent':return dots.filter(d=>atOffice(d.row,'independent'))
    case 'teams':return dots.filter(d=>d.row.names>0)
    case 'borders':return dots.filter(d=>d.row.zip!==stop.site.zip)
    default:return []
  }
}
