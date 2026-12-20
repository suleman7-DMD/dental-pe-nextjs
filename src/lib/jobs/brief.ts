import {defaultSettings,newlyListed,within,type Match,type Results,type Settings,type Weights} from './board'
import {sourceLink,type Activity} from './public'

export type PickOfDay={match:Match;update?:Activity}
const repeats=(m:Match)=>{
  const source=m.ad.sources.find(s=>s.current)
  const link=source && sourceLink(source,m.office)
  return link?.label==='Careers page' && link.href?link.href:m.ad.employerGroup || m.fit.row.name.trim().toLowerCase()
}

// Begin with a real change when using Best match. Keep the user's explicit
// ordering otherwise. A shared careers URL helps diversify the shortlist,
// but is never used to infer employer identity or merge requisitions.
export function dailyPicks(results:Results,settings:Settings,now:number) {
  const {fresh,updates}=results
  const changes=updates.filter(({event})=>within(event.at,1,now))
  const pairs=new Map(changes.map(c=>[c.event.job,c.event]))
  const quality=Math.max(0,...fresh.map(m=>m.fit.quality))
  const changed=changes.filter(c=>c.match.fresh && c.match.fit.quality===quality && (newlyListed(c.event)||c.event.improved))
  const first=changed.find(c=>c.event.kind==='posted') || changed.at(0)
  const best=settings.sort==='match'
  const custom=(Object.keys(settings.weights) as (keyof Weights)[]).some(k=>settings.weights[k]!==defaultSettings.weights[k])
  const prefer=best && !custom && quality>0?[...fresh].sort((a,b)=>b.fit.quality-a.fit.quality):fresh
  const ranked=first && best && !custom?[first.match,...prefer]:prefer
  const chosen:PickOfDay[]=[]
  const locations=new Set<string>(),cities=new Set<string>(),sources=new Set<string>()
  for(const pass of best?[0,1,2]:[2]) {
    for(const m of ranked) {
      const key=repeats(m),city=m.office.city?.toLowerCase()||m.fit.row.zip||m.ad.office
      if(locations.has(m.ad.office) || (pass===0 && cities.has(city)) || (pass<2 && sources.has(key))) continue
      chosen.push({match:m,update:pairs.get(m.ad.id)})
      locations.add(m.ad.office)
      cities.add(city)
      sources.add(key)
      if(chosen.length===3) return chosen
    }
  }
  return chosen
}

export type LookedAt={day:string; ids:string[]}
export function readLookedAt(value?:Partial<LookedAt>|null):LookedAt|undefined {
  if(typeof value?.day!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.day) || !Array.isArray(value.ids)) return
  return {day:value.day,ids:[...new Set(value.ids.filter(id=>typeof id==='string' && /^job-[0-9a-f]{24}$/.test(id)))].slice(-100)}
}
export function markSeen(earlier:LookedAt|undefined,day:string,id:string) {
  const ids=earlier?.day===day?earlier.ids:[]
  if(ids.includes(id)) return earlier
  return readLookedAt({day,ids:[...ids,id]})
}
