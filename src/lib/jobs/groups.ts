import {sourceLink} from './public'
import {facts} from './facts'
import type {Match,Settings} from './board'

// Compress repeated rows only in the default order. Never merge IDs, infer a
// common owner, hide another requisition at the same office, or collapse a
// location with different terms or preference evidence.
export function groupLocations(ranked:Match[],sort:Settings['sort']) {
  const groups:Match[][]=[]
  const known=new Map<string,Match[]>()
  const locations=new Set<string>()
  const multiple=new Set<string>()
  for(const {ad} of ranked) {
    if(locations.has(ad.office)) multiple.add(ad.office)
    locations.add(ad.office)
  }
  for(const m of ranked) {
    const {ad,office}=m, source=ad.sources.find(s=>s.current)
    const link=source && sourceLink(source,office)
    if(sort!=='match' || multiple.has(ad.office) || !link?.href || link.label!=='Careers page' || !m.fresh ||
       m.info.note || m.listing.lastMaterialAt) {
      groups.push([m])
      continue
    }
    const key=JSON.stringify([link.href,facts(ad),m.points,m.listing.observedAt])
    const group=known.get(key)
    if(group) group.push(m)
    else {const rows=[m];known.set(key,rows);groups.push(rows)}
  }
  return groups
}
